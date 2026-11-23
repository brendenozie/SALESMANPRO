/**
 * lib/email/mailbox/oauthProviders.ts
 *
 * Provider-independent OAuth2 connectors for:
 * - Google Workspace / Gmail API (https://gmail.googleapis.com)
 * - Microsoft 365 / Outlook Graph API (https://graph.microsoft.com)
 *
 * Zero external SDK bloat: uses native fetch + HMAC-SHA256 signed state tokens
 * bound to tenant `companyId` + `userId` to prevent CSRF and cross-tenant hijacking.
 */

import crypto from "crypto";
import { NormalizedIncomingEmail } from "./types";
import { buildRawMimeMessage } from "../providers/AwsSesProvider";
import { EmailPayload } from "../types";

export type OAuthMailProvider = "google" | "microsoft";

function getOAuthStateSecret(): string {
  return (
    process.env.ENCRYPTION_KEY ||
    process.env.NEXTAUTH_SECRET ||
    "salesmanpro-dev-oauth-state-secret"
  );
}

export function createSignedOAuthState(payload: {
  companyId: string;
  userId: string;
  slug?: string;
  provider: OAuthMailProvider;
}): string {
  const data = Buffer.from(
    JSON.stringify({ ...payload, ts: Date.now(), nonce: crypto.randomBytes(8).toString("hex") }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getOAuthStateSecret())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifySignedOAuthState(state: string): {
  valid: boolean;
  data?: { companyId: string; userId: string; slug?: string; provider: OAuthMailProvider; ts: number };
  error?: string;
} {
  if (!state || !state.includes(".")) {
    return { valid: false, error: "Malformed OAuth state" };
  }
  const [data, sig] = state.split(".");
  const expected = crypto
    .createHmac("sha256", getOAuthStateSecret())
    .update(data)
    .digest("base64url");

  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, error: "Invalid OAuth state signature" };
  }

  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (Date.now() - parsed.ts > 15 * 60 * 1000) {
      return { valid: false, error: "OAuth state expired (15-minute window)" };
    }
    return { valid: true, data: parsed };
  } catch {
    return { valid: false, error: "Corrupted OAuth state payload" };
  }
}

export function getOAuthAuthorizeUrl(params: {
  provider: OAuthMailProvider;
  redirectUri: string;
  state: string;
}): { configured: boolean; url?: string; error?: string } {
  const { provider, redirectUri, state } = params;

  if (provider === "google") {
    const clientId = process.env.GOOGLE_MAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return {
        configured: false,
        error: "GOOGLE_MAIL_CLIENT_ID (or GOOGLE_CLIENT_ID) is not configured on the server.",
      };
    }
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    url.searchParams.set(
      "scope",
      [
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/gmail.send",
        "https://www.googleapis.com/auth/gmail.modify",
        "https://www.googleapis.com/auth/userinfo.email",
        "https://www.googleapis.com/auth/userinfo.profile",
      ].join(" ")
    );
    url.searchParams.set("state", state);
    return { configured: true, url: url.toString() };
  }

  const clientId = process.env.MICROSOFT_MAIL_CLIENT_ID || process.env.AZURE_AD_CLIENT_ID;
  const tenantId = process.env.MICROSOFT_MAIL_TENANT_ID || "common";
  if (!clientId) {
    return {
      configured: false,
      error: "MICROSOFT_MAIL_CLIENT_ID (or AZURE_AD_CLIENT_ID) is not configured on the server.",
    };
  }
  const url = new URL(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/authorize`);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set(
    "scope",
    "offline_access openid profile email Mail.Read Mail.ReadWrite Mail.Send User.Read"
  );
  url.searchParams.set("state", state);
  return { configured: true, url: url.toString() };
}

export async function exchangeOAuthCodeForTokens(params: {
  provider: OAuthMailProvider;
  code: string;
  redirectUri: string;
}): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresAt: Date;
  email: string;
  displayName: string;
}> {
  const { provider, code, redirectUri } = params;

  if (provider === "google") {
    const clientId = process.env.GOOGLE_MAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "";
    const clientSecret = process.env.GOOGLE_MAIL_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "";

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || tokenJson.error || "Google OAuth token exchange failed");
    }

    const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const userJson = await userRes.json();

    return {
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token,
      expiresAt: new Date(Date.now() + (tokenJson.expires_in || 3600) * 1000),
      email: (userJson.email || "").toLowerCase(),
      displayName: userJson.name || userJson.email || "Google Mailbox",
    };
  }

  const clientId = process.env.MICROSOFT_MAIL_CLIENT_ID || process.env.AZURE_AD_CLIENT_ID || "";
  const clientSecret = process.env.MICROSOFT_MAIL_CLIENT_SECRET || process.env.AZURE_AD_CLIENT_SECRET || "";
  const tenantId = process.env.MICROSOFT_MAIL_TENANT_ID || "common";

  const tokenRes = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(tokenJson.error_description || tokenJson.error || "Microsoft OAuth token exchange failed");
  }

  const meRes = await fetch("https://graph.microsoft.com/v1.0/me", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  const meJson = await meRes.json();
  const email = (meJson.mail || meJson.userPrincipalName || "").toLowerCase();

  return {
    accessToken: tokenJson.access_token,
    refreshToken: tokenJson.refresh_token,
    expiresAt: new Date(Date.now() + (tokenJson.expires_in || 3600) * 1000),
    email,
    displayName: meJson.displayName || email || "Microsoft 365 Mailbox",
  };
}

export async function refreshOAuthAccessToken(params: {
  provider: "GMAIL_OAUTH" | "MS365_OAUTH";
  refreshToken: string;
}): Promise<{ accessToken: string; refreshToken?: string; expiresAt: Date }> {
  if (params.provider === "GMAIL_OAUTH") {
    const clientId = process.env.GOOGLE_MAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "";
    const clientSecret = process.env.GOOGLE_MAIL_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "";
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: params.refreshToken,
        grant_type: "refresh_token",
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.access_token) {
      throw new Error(json.error_description || "Failed to refresh Google OAuth token");
    }
    return {
      accessToken: json.access_token,
      refreshToken: json.refresh_token,
      expiresAt: new Date(Date.now() + (json.expires_in || 3600) * 1000),
    };
  }

  const clientId = process.env.MICROSOFT_MAIL_CLIENT_ID || process.env.AZURE_AD_CLIENT_ID || "";
  const clientSecret = process.env.MICROSOFT_MAIL_CLIENT_SECRET || process.env.AZURE_AD_CLIENT_SECRET || "";
  const tenantId = process.env.MICROSOFT_MAIL_TENANT_ID || "common";
  const res = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: params.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) {
    throw new Error(json.error_description || "Failed to refresh Microsoft OAuth token");
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: new Date(Date.now() + (json.expires_in || 3600) * 1000),
  };
}

export async function fetchGmailMessages(
  accessToken: string,
  maxResults = 20
): Promise<{ messages: NormalizedIncomingEmail[]; nextCursor: string | null }> {
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const listJson = await listRes.json();
  if (!listRes.ok) {
    throw new Error(listJson.error?.message || `Gmail list failed (HTTP ${listRes.status})`);
  }

  const items: Array<{ id: string }> = listJson.messages || [];
  const results: NormalizedIncomingEmail[] = [];

  for (const item of items) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=full`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!msgRes.ok) continue;
    const msg = await msgRes.json();
    const hdrs: Array<{ name: string; value: string }> = msg.payload?.headers || [];
    const getHdr = (n: string) =>
      hdrs.find((h) => h.name.toLowerCase() === n.toLowerCase())?.value || "";

    const fromRaw = getHdr("From");
    const fromMatch = fromRaw.match(/^(.*?)\s*<([^>]+)>$/);
    const fromEmail = (fromMatch ? fromMatch[2] : fromRaw).trim().toLowerCase();
    const fromName = fromMatch ? fromMatch[1].replace(/^["']|["']$/g, "").trim() : undefined;

    const extractPart = (node: any, mime: string): string => {
      if (!node) return "";
      if (node.mimeType === mime && node.body?.data) {
        return Buffer.from(node.body.data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
      }
      if (Array.isArray(node.parts)) {
        for (const p of node.parts) {
          const found = extractPart(p, mime);
          if (found) return found;
        }
      }
      return "";
    };

    const labels: string[] = msg.labelIds || [];
    const isSent = labels.includes("SENT");

    results.push({
      providerMessageId: msg.id,
      rfcMessageId: getHdr("Message-ID") || undefined,
      inReplyTo: getHdr("In-Reply-To") || undefined,
      references: getHdr("References")
        .split(/\s+/)
        .filter((r) => r.startsWith("<")),
      direction: isSent ? "OUTBOUND" : "INBOUND",
      fromEmail: fromEmail || "unknown@gmail.com",
      fromName,
      to: getHdr("To")
        .split(",")
        .map((s) => (s.match(/<([^>]+)>/)?.[1] || s).trim().toLowerCase())
        .filter((e) => e.includes("@")),
      cc: getHdr("Cc")
        .split(",")
        .map((s) => (s.match(/<([^>]+)>/)?.[1] || s).trim().toLowerCase())
        .filter((e) => e.includes("@")),
      subject: getHdr("Subject") || "(No Subject)",
      htmlBody: extractPart(msg.payload, "text/html") || undefined,
      textBody: extractPart(msg.payload, "text/plain") || undefined,
      snippet: msg.snippet || undefined,
      receivedAt: msg.internalDate ? new Date(Number(msg.internalDate)) : new Date(),
      isRead: !labels.includes("UNREAD"),
      folder: isSent ? "SENT" : labels.includes("SPAM") ? "SPAM" : labels.includes("TRASH") ? "TRASH" : "INBOX",
    });
  }

  return { messages: results, nextCursor: listJson.nextPageToken || null };
}

export async function fetchMsGraphMessages(
  accessToken: string,
  top = 20
): Promise<{ messages: NormalizedIncomingEmail[]; nextCursor: string | null }> {
  const res = await fetch(
    `https://graph.microsoft.com/v1.0/me/messages?$top=${top}&$orderby=receivedDateTime desc`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error?.message || `Microsoft Graph list failed (HTTP ${res.status})`);
  }

  const messages: NormalizedIncomingEmail[] = (json.value || []).map((m: any) => ({
    providerMessageId: m.id,
    rfcMessageId: m.internetMessageId || undefined,
    direction: "INBOUND",
    fromEmail: (m.from?.emailAddress?.address || "unknown@outlook.com").toLowerCase(),
    fromName: m.from?.emailAddress?.name || undefined,
    to: (m.toRecipients || []).map((r: any) => (r.emailAddress?.address || "").toLowerCase()).filter(Boolean),
    cc: (m.ccRecipients || []).map((r: any) => (r.emailAddress?.address || "").toLowerCase()).filter(Boolean),
    subject: m.subject || "(No Subject)",
    htmlBody: m.body?.contentType === "html" ? m.body?.content : undefined,
    textBody: m.body?.contentType === "text" ? m.body?.content : undefined,
    snippet: m.bodyPreview || undefined,
    receivedAt: m.receivedDateTime ? new Date(m.receivedDateTime) : new Date(),
    isRead: Boolean(m.isRead),
    folder: "INBOX",
  }));

  return { messages, nextCursor: json["@odata.nextLink"] || null };
}

export async function sendViaGmailOAuth(
  accessToken: string,
  payload: EmailPayload
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const rawMime = buildRawMimeMessage(payload);
  const encoded = Buffer.from(rawMime, "utf8").toString("base64url");
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw: encoded }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { success: false, error: data.error?.message || `Gmail send failed (HTTP ${res.status})` };
  }
  return { success: true, messageId: data.id };
}

export async function sendViaMsGraphOAuth(
  accessToken: string,
  payload: EmailPayload
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const toList = Array.isArray(payload.to) ? payload.to : [payload.to];
  const ccList = payload.cc ? (Array.isArray(payload.cc) ? payload.cc : [payload.cc]) : [];
  const bccList = payload.bcc ? (Array.isArray(payload.bcc) ? payload.bcc : [payload.bcc]) : [];

  const message: Record<string, any> = {
    subject: payload.subject,
    body: { contentType: "HTML", content: payload.html },
    toRecipients: toList.map((address) => ({ emailAddress: { address } })),
    ...(ccList.length > 0 ? { ccRecipients: ccList.map((address) => ({ emailAddress: { address } })) } : {}),
    ...(bccList.length > 0 ? { bccRecipients: bccList.map((address) => ({ emailAddress: { address } })) } : {}),
  };

  if (payload.attachments && payload.attachments.length > 0) {
    message.attachments = payload.attachments.map((att) => ({
      "@odata.type": "#microsoft.graph.fileAttachment",
      name: att.filename,
      contentType: att.contentType || "application/octet-stream",
      contentBytes: Buffer.isBuffer(att.content)
        ? att.content.toString("base64")
        : Buffer.from(att.content, "utf8").toString("base64"),
    }));
  }

  const res = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message, saveToSentItems: true }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return { success: false, error: err.error?.message || `MS Graph send failed (HTTP ${res.status})` };
  }
  return { success: true, messageId: `msgraph_${Date.now()}` };
}
