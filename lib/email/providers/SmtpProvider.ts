/**
 * lib/email/providers/SmtpProvider.ts
 *
 * High-performance, pooled SMTP provider implementation using Nodemailer.
 * Server-only execution with TLS validation, timeouts, and connection pooling.
 */

import crypto from "crypto";
import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { IEmailProvider } from "./IEmailProvider";
import { EmailPayload, EmailProviderType, EmailSendResult } from "../types";
import { validateSmtpHost, validateSmtpHostWithDns } from "../security";

export interface SmtpConfig {
  host: string;
  port: number;
  secure?: boolean;
  username?: string;
  password?: string;
}

interface CachedTransporterEntry {
  transporter: Transporter;
  lastUsedAt: number;
}

const MAX_CACHED_TRANSPORTERS = 32;
const TRANSPORTER_IDLE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const transporterPoolCache = new Map<string, CachedTransporterEntry>();

function buildCacheKey(config: SmtpConfig, port: number, isSecure: boolean): string {
  const passHash = config.password
    ? crypto.createHash("sha256").update(config.password).digest("hex").slice(0, 16)
    : "";
  return `${config.host.trim().toLowerCase()}:${port}:${isSecure ? "tls" : "plain"}:${config.username || ""}:${passHash}`;
}

function evictStaleTransporters(): void {
  const now = Date.now();
  for (const [key, entry] of transporterPoolCache.entries()) {
    if (now - entry.lastUsedAt > TRANSPORTER_IDLE_TTL_MS) {
      try {
        entry.transporter.close();
      } catch {
        // ignore close errors
      }
      transporterPoolCache.delete(key);
    }
  }
  while (transporterPoolCache.size >= MAX_CACHED_TRANSPORTERS) {
    const oldestKey = transporterPoolCache.keys().next().value;
    if (!oldestKey) break;
    const entry = transporterPoolCache.get(oldestKey);
    try {
      entry?.transporter.close();
    } catch {
      // ignore
    }
    transporterPoolCache.delete(oldestKey);
  }
}

export function closeAllSmtpPools(): void {
  for (const [, entry] of transporterPoolCache.entries()) {
    try {
      entry.transporter.close();
    } catch {
      // ignore
    }
  }
  transporterPoolCache.clear();
}

export function getSmtpPoolCacheSize(): number {
  return transporterPoolCache.size;
}

export class SmtpProvider implements IEmailProvider {
  readonly providerType: EmailProviderType = "SMTP";
  private transporter: Transporter;
  private host: string;

  constructor(config: SmtpConfig) {
    const hostValidation = validateSmtpHost(config.host);
    if (!hostValidation.valid) {
      throw new Error(`SMTP Host rejected for security: ${hostValidation.reason}`);
    }

    this.host = config.host.trim().toLowerCase();
    const port = config.port || 587;
    const isSecure = config.secure ?? (port === 465);
    const cacheKey = buildCacheKey(config, port, isSecure);

    const cached = transporterPoolCache.get(cacheKey);
    if (cached) {
      cached.lastUsedAt = Date.now();
      this.transporter = cached.transporter;
      return;
    }

    evictStaleTransporters();

    const transporter = nodemailer.createTransport({
      host: this.host,
      port,
      secure: isSecure,
      auth: config.username && config.password ? {
        user: config.username,
        pass: config.password,
      } : undefined,
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
      connectionTimeout: 10000,
      greetingTimeout: 5000,
      socketTimeout: 15000,
      tls: {
        rejectUnauthorized: process.env.NODE_ENV === "production",
      },
    });

    transporterPoolCache.set(cacheKey, {
      transporter,
      lastUsedAt: Date.now(),
    });
    this.transporter = transporter;
  }

  async send(payload: EmailPayload): Promise<EmailSendResult> {
    try {
      const dnsCheck = await validateSmtpHostWithDns(this.host);
      if (!dnsCheck.valid) {
        return {
          success: false,
          provider: "SMTP",
          error: `SMTP Host rejected by DNS SSRF check: ${dnsCheck.reason}`,
        };
      }

      const fromFormatted = `"${payload.sender.fromName.replace(/"/g, "")}" <${payload.sender.fromEmail}>`;
      const replyToFormatted = payload.replyTo || payload.sender.replyTo || payload.sender.fromEmail;

      const info = await this.transporter.sendMail({
        from: fromFormatted,
        to: Array.isArray(payload.to) ? payload.to.join(", ") : payload.to,
        cc: payload.cc ? (Array.isArray(payload.cc) ? payload.cc.join(", ") : payload.cc) : undefined,
        bcc: payload.bcc ? (Array.isArray(payload.bcc) ? payload.bcc.join(", ") : payload.bcc) : undefined,
        replyTo: replyToFormatted,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        headers: payload.headers,
        attachments: payload.attachments,
      });

      return {
        success: true,
        messageId: info.messageId,
        provider: "SMTP",
        accepted: Array.isArray(info.accepted) ? info.accepted.map(String) : [],
        rejected: Array.isArray(info.rejected) ? info.rejected.map(String) : [],
      };
    } catch (err: any) {
      console.error("[SmtpProvider] Send failed:", err.message);
      return {
        success: false,
        provider: "SMTP",
        error: err.message || "Failed to deliver email through SMTP",
      };
    }
  }

  async verifyConnection(): Promise<{ success: boolean; error?: string }> {
    try {
      const dnsCheck = await validateSmtpHostWithDns(this.host);
      if (!dnsCheck.valid) {
        return { success: false, error: `SMTP Host rejected by DNS SSRF check: ${dnsCheck.reason}` };
      }
      await this.transporter.verify();
      return { success: true };
    } catch (err: any) {
      const safeMessage = err.message
        ? err.message.replace(/pass=[^& ]+/gi, "pass=***")
        : "SMTP authentication or connection failed";
      return { success: false, error: safeMessage };
    }
  }
}
