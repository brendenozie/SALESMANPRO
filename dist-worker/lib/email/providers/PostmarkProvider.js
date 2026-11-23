"use strict";
/**
 * lib/email/providers/PostmarkProvider.ts
 *
 * Direct HTTPS REST client for Postmark Transactional Email API.
 * Zero external package dependencies; supports CC, BCC, headers, and attachments.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PostmarkProvider = void 0;
class PostmarkProvider {
    providerType = "POSTMARK";
    serverToken;
    constructor(serverToken) {
        if (!serverToken || serverToken.trim().length < 10) {
            throw new Error("Invalid Postmark Server API Token");
        }
        this.serverToken = serverToken.trim();
    }
    async send(payload) {
        try {
            const fromFormatted = `"${payload.sender.fromName.replace(/"/g, "")}" <${payload.sender.fromEmail}>`;
            const toAddresses = Array.isArray(payload.to) ? payload.to : [payload.to];
            const replyTo = payload.replyTo || payload.sender.replyTo || payload.sender.fromEmail;
            const body = {
                From: fromFormatted,
                To: toAddresses.join(", "),
                Subject: payload.subject,
                HtmlBody: payload.html,
                MessageStream: "outbound",
            };
            if (payload.text)
                body.TextBody = payload.text;
            if (replyTo)
                body.ReplyTo = replyTo;
            if (payload.cc) {
                body.Cc = Array.isArray(payload.cc) ? payload.cc.join(", ") : payload.cc;
            }
            if (payload.bcc) {
                body.Bcc = Array.isArray(payload.bcc) ? payload.bcc.join(", ") : payload.bcc;
            }
            if (payload.headers && Object.keys(payload.headers).length > 0) {
                body.Headers = Object.entries(payload.headers).map(([Name, Value]) => ({ Name, Value }));
            }
            if (payload.attachments && payload.attachments.length > 0) {
                body.Attachments = payload.attachments.map((att) => ({
                    Name: att.filename,
                    Content: Buffer.isBuffer(att.content)
                        ? att.content.toString("base64")
                        : Buffer.from(att.content, "utf8").toString("base64"),
                    ContentType: att.contentType || "application/octet-stream",
                    ...(att.cid ? { ContentID: `cid:${att.cid}` } : {}),
                }));
            }
            const res = await fetch("https://api.postmarkapp.com/email", {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                    "X-Postmark-Server-Token": this.serverToken,
                },
                body: JSON.stringify(body),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || (typeof data.ErrorCode === "number" && data.ErrorCode !== 0)) {
                return {
                    success: false,
                    provider: "POSTMARK",
                    error: data.Message || `Postmark error (HTTP ${res.status})`,
                };
            }
            return {
                success: true,
                messageId: data.MessageID || `pm_${Date.now()}`,
                provider: "POSTMARK",
                accepted: toAddresses,
            };
        }
        catch (err) {
            console.error("[PostmarkProvider] Send failed:", err.message);
            return {
                success: false,
                provider: "POSTMARK",
                error: err.message || "Network error connecting to Postmark API",
            };
        }
    }
    async verifyConnection() {
        try {
            const res = await fetch("https://api.postmarkapp.com/server", {
                headers: {
                    Accept: "application/json",
                    "X-Postmark-Server-Token": this.serverToken,
                },
            });
            if (!res.ok) {
                return {
                    success: false,
                    error: `Postmark authentication failed (HTTP ${res.status})`,
                };
            }
            return { success: true };
        }
        catch (err) {
            return {
                success: false,
                error: err.message || "Failed to reach Postmark API",
            };
        }
    }
}
exports.PostmarkProvider = PostmarkProvider;
