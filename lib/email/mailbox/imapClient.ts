/**
 * lib/email/mailbox/imapClient.ts
 *
 * Lightweight, zero-dependency IMAP4rev1 client over Node `tls` / `net`
 * with DNS-safe SSRF protection and RFC-5322 message parsing.
 * Enables connecting any business mailbox (Hostinger, cPanel, Zoho, Namecheap,
 * Fastmail, Gmail App Password) without native compilation dependencies.
 */

import net from "net";
import tls from "tls";
import { validateSmtpHostWithDns } from "../security";
import { NormalizedIncomingEmail } from "./types";

export interface ImapConfig {
  host: string;
  port: number;
  secure?: boolean;
  username: string;
  password: string;
}

function escapeImapString(val: string): string {
  return `"${val.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function parseAddressHeader(raw: string): { email: string; name?: string }[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => {
      const trimmed = part.trim();
      const angle = trimmed.match(/^(.*?)\s*<([^>]+)>$/);
      if (angle) {
        return {
          name: angle[1].replace(/^["']|["']$/g, "").trim() || undefined,
          email: angle[2].trim().toLowerCase(),
        };
      }
      const simple = trimmed.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      return simple ? { email: simple[0].toLowerCase() } : null;
    })
    .filter((x): x is { email: string; name?: string } => Boolean(x));
}

/**
 * Parses a raw RFC-5322 email string into headers, plain text, and HTML body.
 */
export function parseRawRfc822Message(raw: string, providerMessageId?: string): NormalizedIncomingEmail {
  const normalized = raw.replace(/\r\n/g, "\n");
  const splitIdx = normalized.indexOf("\n\n");
  const headerBlock = splitIdx >= 0 ? normalized.slice(0, splitIdx) : normalized;
  const bodyBlock = splitIdx >= 0 ? normalized.slice(splitIdx + 2) : "";

  // Unfold multi-line headers
  const unfolded = headerBlock.replace(/\n[ \t]+/g, " ");
  const headers: Record<string, string> = {};
  for (const line of unfolded.split("\n")) {
    const colon = line.indexOf(":");
    if (colon > 0) {
      const key = line.slice(0, colon).trim().toLowerCase();
      const val = line.slice(colon + 1).trim();
      headers[key] = headers[key] ? `${headers[key]}, ${val}` : val;
    }
  }

  const fromParsed = parseAddressHeader(headers["from"] || "")[0] || {
    email: "unknown@sender.local",
  };
  const toParsed = parseAddressHeader(headers["to"] || "").map((a) => a.email);
  const ccParsed = parseAddressHeader(headers["cc"] || "").map((a) => a.email);
  const replyToParsed = parseAddressHeader(headers["reply-to"] || "")[0]?.email;

  const contentType = headers["content-type"] || "text/plain";
  const boundaryMatch = contentType.match(/boundary="?([^";\s]+)"?/i);

  let textBody = "";
  let htmlBody = "";

  if (boundaryMatch) {
    const boundary = boundaryMatch[1];
    const parts = bodyBlock.split(`--${boundary}`);
    for (const part of parts) {
      const pSplit = part.indexOf("\n\n");
      if (pSplit < 0) continue;
      const pHeaders = part.slice(0, pSplit).toLowerCase();
      let pBody = part.slice(pSplit + 2).trim();
      if (pBody.endsWith("--")) pBody = pBody.slice(0, -2).trim();
      if (pHeaders.includes("content-transfer-encoding: base64")) {
        try {
          pBody = Buffer.from(pBody.replace(/\s+/g, ""), "base64").toString("utf8");
        } catch {
          // keep raw
        }
      }
      if (pHeaders.includes("text/html") && !htmlBody) {
        htmlBody = pBody;
      } else if (pHeaders.includes("text/plain") && !textBody) {
        textBody = pBody;
      }
    }
  } else if (contentType.toLowerCase().includes("text/html")) {
    htmlBody = bodyBlock.trim();
  } else {
    textBody = bodyBlock.trim();
  }

  const references = (headers["references"] || "")
    .split(/\s+/)
    .map((r) => r.trim())
    .filter((r) => r.startsWith("<") && r.endsWith(">"));

  const dateVal = headers["date"] ? new Date(headers["date"]) : new Date();

  return {
    providerMessageId: providerMessageId || headers["message-id"] || undefined,
    rfcMessageId: headers["message-id"] || undefined,
    inReplyTo: headers["in-reply-to"] || undefined,
    references,
    direction: "INBOUND",
    fromEmail: fromParsed.email,
    fromName: fromParsed.name,
    to: toParsed.length > 0 ? toParsed : [],
    cc: ccParsed,
    replyTo: replyToParsed,
    subject: headers["subject"] || "(No Subject)",
    htmlBody: htmlBody || undefined,
    textBody: textBody || undefined,
    receivedAt: Number.isNaN(dateVal.getTime()) ? new Date() : dateVal,
    isRead: false,
    folder: "INBOX",
  };
}

class SimpleImapSession {
  private socket: net.Socket | tls.TLSSocket;
  private buffer = "";
  private tagCounter = 1;

  constructor(socket: net.Socket | tls.TLSSocket) {
    this.socket = socket;
  }

  static async connect(config: ImapConfig): Promise<SimpleImapSession> {
    const dnsCheck = await validateSmtpHostWithDns(config.host);
    if (!dnsCheck.valid) {
      throw new Error(`IMAP Host rejected for security: ${dnsCheck.reason}`);
    }

    const port = config.port || 993;
    const useTls = config.secure ?? port === 993;

    const socket = await new Promise<net.Socket | tls.TLSSocket>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("IMAP connection timed out")), 12000);
      const sock = useTls
        ? tls.connect({
            host: config.host,
            port,
            servername: config.host,
            rejectUnauthorized: process.env.NODE_ENV === "production",
          })
        : net.connect({ host: config.host, port });

      sock.once("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      sock.once(useTls ? "secureConnect" : "connect", () => {
        clearTimeout(timer);
        resolve(sock);
      });
    });

    const session = new SimpleImapSession(socket);
    await session.readGreeting();
    return session;
  }

  private readGreeting(): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("IMAP greeting timeout")), 8000);
      const onData = (chunk: Buffer) => {
        this.buffer += chunk.toString("utf8");
        const idx = this.buffer.indexOf("\r\n");
        if (idx >= 0) {
          clearTimeout(timer);
          this.socket.off("data", onData);
          const line = this.buffer.slice(0, idx);
          this.buffer = this.buffer.slice(idx + 2);
          resolve(line);
        }
      };
      this.socket.on("data", onData);
    });
  }

  async command(cmd: string): Promise<string> {
    const tag = `A${String(this.tagCounter++).padStart(4, "0")}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.socket.off("data", onData);
        reject(new Error(`IMAP command timeout: ${cmd.split(" ")[0]}`));
      }, 15000);

      let response = "";
      const onData = (chunk: Buffer) => {
        response += chunk.toString("utf8");
        const okRegex = new RegExp(`(^|\\r\\n)${tag} (OK|NO|BAD)[^\\r\\n]*\\r\\n`);
        const match = response.match(okRegex);
        if (match) {
          clearTimeout(timer);
          this.socket.off("data", onData);
          if (match[2] !== "OK") {
            reject(new Error(`IMAP ${match[2]}: ${match[0].trim()}`));
          } else {
            resolve(response);
          }
        }
      };

      this.socket.on("data", onData);
      this.socket.write(`${tag} ${cmd}\r\n`);
    });
  }

  async close(): Promise<void> {
    try {
      await this.command("LOGOUT");
    } catch {
      // ignore
    } finally {
      this.socket.destroy();
    }
  }
}

export async function verifyImapConnection(
  config: ImapConfig
): Promise<{ success: boolean; error?: string }> {
  let session: SimpleImapSession | null = null;
  try {
    session = await SimpleImapSession.connect(config);
    await session.command(`LOGIN ${escapeImapString(config.username)} ${escapeImapString(config.password)}`);
    await session.command("SELECT INBOX");
    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "IMAP connection or authentication failed",
    };
  } finally {
    if (session) await session.close();
  }
}

export async function fetchRecentImapMessages(
  config: ImapConfig,
  limit = 20,
  lastUidCursor?: string | null
): Promise<{ messages: NormalizedIncomingEmail[]; nextCursor: string | null }> {
  const session = await SimpleImapSession.connect(config);
  try {
    await session.command(`LOGIN ${escapeImapString(config.username)} ${escapeImapString(config.password)}`);
    await session.command("SELECT INBOX");

    const minUid = lastUidCursor && /^\d+$/.test(lastUidCursor) ? parseInt(lastUidCursor, 10) + 1 : 1;
    const searchResp = await session.command(minUid > 1 ? `UID SEARCH UID ${minUid}:*` : "UID SEARCH ALL");
    const searchLine = searchResp.split("\r\n").find((l) => l.startsWith("* SEARCH"));
    const allUids = searchLine
      ? searchLine
          .replace("* SEARCH", "")
          .trim()
          .split(/\s+/)
          .filter((u) => /^\d+$/.test(u))
      : [];

    const targetUids = allUids.slice(-limit);
    const messages: NormalizedIncomingEmail[] = [];
    let highestUid = lastUidCursor || null;

    for (const uid of targetUids) {
      try {
        const fetched = await session.command(`UID FETCH ${uid} (BODY.PEEK[])`);
        const literalStart = fetched.indexOf("}\r\n");
        if (literalStart >= 0) {
          const rawStart = literalStart + 3;
          const rawEnd = fetched.lastIndexOf("\r\n)");
          const rawMsg = rawEnd > rawStart ? fetched.slice(rawStart, rawEnd) : fetched.slice(rawStart);
          const parsed = parseRawRfc822Message(rawMsg, `imap_uid_${uid}`);
          messages.push(parsed);
          highestUid = uid;
        }
      } catch {
        // skip malformed individual message
      }
    }

    return { messages, nextCursor: highestUid };
  } finally {
    await session.close();
  }
}
