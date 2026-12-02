"use strict";
/**
 * lib/email/providers/AwsSesProvider.ts
 *
 * Zero-dependency AWS SES v2 REST client using native Node crypto (AWS SigV4) + fetch.
 * Recommended primary managed sending provider for high-scale multi-tenant SaaS:
 * - ~$0.10 per 1,000 emails
 * - Full raw RFC-5322 MIME support (HTML + Plain Text + CC + BCC + Custom Headers + Attachments)
 * - Native custom domain DKIM/SPF/DMARC & SNS bounce/complaint webhooks
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AwsSesProvider = void 0;
exports.buildRawMimeMessage = buildRawMimeMessage;
const crypto_1 = __importDefault(require("crypto"));
function hmacSha256(key, data) {
    return crypto_1.default.createHmac("sha256", key).update(data, "utf8").digest();
}
function sha256Hex(data) {
    return crypto_1.default.createHash("sha256").update(data, "utf8").digest("hex");
}
function signAwsRequest(params) {
    const now = params.date || new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256Hex(params.body);
    const canonicalHeaders = `content-type:application/json\n` +
        `host:${params.host}\n` +
        `x-amz-date:${amzDate}\n`;
    const signedHeaders = "content-type;host;x-amz-date";
    const canonicalRequest = [
        params.method,
        params.path,
        "",
        canonicalHeaders,
        signedHeaders,
        payloadHash,
    ].join("\n");
    const credentialScope = `${dateStamp}/${params.region}/${params.service}/aws4_request`;
    const stringToSign = [
        "AWS4-HMAC-SHA256",
        amzDate,
        credentialScope,
        sha256Hex(canonicalRequest),
    ].join("\n");
    const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, params.region);
    const kService = hmacSha256(kRegion, params.service);
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = crypto_1.default
        .createHmac("sha256", kSigning)
        .update(stringToSign, "utf8")
        .digest("hex");
    return {
        "Content-Type": "application/json",
        Host: params.host,
        "X-Amz-Date": amzDate,
        Authorization: `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    };
}
function wrapBase64(b64) {
    return b64.replace(/.{1,76}/g, "$&\r\n").trimEnd();
}
function formatMimeSubject(subject) {
    const clean = (subject || "(No Subject)").replace(/[\r\n]+/g, " ").trim();
    // Only RFC-2047 encode if non-ASCII characters exist (avoids spam-filter Base64-ASCII penalties)
    if (/^[\x20-\x7E]*$/.test(clean)) {
        return clean;
    }
    return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}
/**
 * Builds a standards-compliant RFC-5322 MIME message supporting HTML, plain text,
 * proper Date & Message-ID headers, 76-char RFC-2045 wrapped Base64, custom headers, and attachments.
 */
function buildRawMimeMessage(payload) {
    const mixedBoundary = `----=_SP_MIXED_${crypto_1.default.randomBytes(12).toString("hex")}`;
    const altBoundary = `----=_SP_ALT_${crypto_1.default.randomBytes(12).toString("hex")}`;
    const toList = Array.isArray(payload.to) ? payload.to : [payload.to];
    const ccList = payload.cc ? (Array.isArray(payload.cc) ? payload.cc : [payload.cc]) : [];
    const replyTo = payload.replyTo || payload.sender.replyTo || payload.sender.fromEmail;
    const fromFormatted = `"${payload.sender.fromName.replace(/"/g, "")}" <${payload.sender.fromEmail}>`;
    const senderDomain = (payload.sender.fromEmail.split("@")[1] || "salesmanpro.store").trim();
    const headerKeysLower = new Set(Object.keys(payload.headers || {}).map((k) => k.toLowerCase()));
    const lines = [
        `From: ${fromFormatted}`,
        `To: ${toList.join(", ")}`,
    ];
    if (ccList.length > 0)
        lines.push(`Cc: ${ccList.join(", ")}`);
    if (replyTo)
        lines.push(`Reply-To: ${replyTo}`);
    lines.push(`Subject: ${formatMimeSubject(payload.subject)}`);
    if (!headerKeysLower.has("date")) {
        lines.push(`Date: ${new Date().toUTCString()}`);
    }
    if (!headerKeysLower.has("message-id")) {
        lines.push(`Message-ID: <${crypto_1.default.randomUUID()}@${senderDomain}>`);
    }
    lines.push(`MIME-Version: 1.0`);
    if (payload.headers) {
        for (const [k, v] of Object.entries(payload.headers)) {
            if (k && v && !/[\r\n]/.test(k) && !/[\r\n]/.test(v)) {
                lines.push(`${k}: ${v}`);
            }
        }
    }
    const hasAttachments = Boolean(payload.attachments && payload.attachments.length > 0);
    if (hasAttachments) {
        lines.push(`Content-Type: multipart/mixed; boundary="${mixedBoundary}"`);
        lines.push("");
        lines.push(`--${mixedBoundary}`);
    }
    lines.push(`Content-Type: multipart/alternative; boundary="${altBoundary}"`);
    lines.push("");
    // Plain text part
    const textBody = payload.text || payload.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    lines.push(`--${altBoundary}`);
    lines.push(`Content-Type: text/plain; charset="UTF-8"`);
    lines.push(`Content-Transfer-Encoding: base64`);
    lines.push("");
    lines.push(wrapBase64(Buffer.from(textBody, "utf8").toString("base64")));
    // HTML part
    lines.push(`--${altBoundary}`);
    lines.push(`Content-Type: text/html; charset="UTF-8"`);
    lines.push(`Content-Transfer-Encoding: base64`);
    lines.push("");
    lines.push(wrapBase64(Buffer.from(payload.html, "utf8").toString("base64")));
    lines.push(`--${altBoundary}--`);
    if (hasAttachments && payload.attachments) {
        for (const att of payload.attachments) {
            const safeName = att.filename.replace(/["\r\n]/g, "_");
            const b64 = Buffer.isBuffer(att.content)
                ? att.content.toString("base64")
                : Buffer.from(att.content, "utf8").toString("base64");
            lines.push(`--${mixedBoundary}`);
            lines.push(`Content-Type: ${att.contentType || "application/octet-stream"}; name="${safeName}"`);
            lines.push(`Content-Disposition: ${att.cid ? "inline" : "attachment"}; filename="${safeName}"`);
            if (att.cid)
                lines.push(`Content-ID: <${att.cid}>`);
            lines.push(`Content-Transfer-Encoding: base64`);
            lines.push("");
            lines.push(wrapBase64(b64));
        }
        lines.push(`--${mixedBoundary}--`);
    }
    return lines.join("\r\n");
}
class AwsSesProvider {
    providerType = "AWS_SES";
    region;
    accessKeyId;
    secretAccessKey;
    constructor(config) {
        if (!config.accessKeyId || !config.secretAccessKey) {
            throw new Error("AWS SES provider requires accessKeyId and secretAccessKey");
        }
        this.region = (config.region || "us-east-1").trim();
        this.accessKeyId = config.accessKeyId.trim();
        this.secretAccessKey = config.secretAccessKey.trim();
    }
    async send(payload) {
        try {
            const host = `email.${this.region}.amazonaws.com`;
            const reqPath = "/v2/email/outbound-emails";
            const toAddresses = Array.isArray(payload.to) ? payload.to : [payload.to];
            const ccAddresses = payload.cc ? (Array.isArray(payload.cc) ? payload.cc : [payload.cc]) : [];
            const bccAddresses = payload.bcc ? (Array.isArray(payload.bcc) ? payload.bcc : [payload.bcc]) : [];
            const rawMime = buildRawMimeMessage(payload);
            const bodyObj = {
                FromEmailAddress: payload.sender.fromEmail,
                Destination: {
                    ToAddresses: toAddresses,
                    ...(ccAddresses.length > 0 ? { CcAddresses: ccAddresses } : {}),
                    ...(bccAddresses.length > 0 ? { BccAddresses: bccAddresses } : {}),
                },
                Content: {
                    Raw: {
                        Data: Buffer.from(rawMime, "utf8").toString("base64"),
                    },
                },
            };
            const bodyStr = JSON.stringify(bodyObj);
            const headers = signAwsRequest({
                method: "POST",
                host,
                path: reqPath,
                body: bodyStr,
                region: this.region,
                service: "ses",
                accessKeyId: this.accessKeyId,
                secretAccessKey: this.secretAccessKey,
            });
            const res = await fetch(`https://${host}${reqPath}`, {
                method: "POST",
                headers,
                body: bodyStr,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                return {
                    success: false,
                    provider: "AWS_SES",
                    error: data.message || data.Message || `AWS SES error (HTTP ${res.status})`,
                };
            }
            return {
                success: true,
                messageId: data.MessageId || `ses_${Date.now()}`,
                provider: "AWS_SES",
                accepted: toAddresses,
            };
        }
        catch (err) {
            console.error("[AwsSesProvider] Send failed:", err.message);
            return {
                success: false,
                provider: "AWS_SES",
                error: err.message || "Network error connecting to AWS SES",
            };
        }
    }
    async verifyConnection() {
        try {
            const host = `email.${this.region}.amazonaws.com`;
            const reqPath = "/v2/email/account";
            const headers = signAwsRequest({
                method: "GET",
                host,
                path: reqPath,
                body: "",
                region: this.region,
                service: "ses",
                accessKeyId: this.accessKeyId,
                secretAccessKey: this.secretAccessKey,
            });
            const res = await fetch(`https://${host}${reqPath}`, {
                method: "GET",
                headers,
            });
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                return {
                    success: false,
                    error: errData.message || `AWS SES authentication failed (HTTP ${res.status})`,
                };
            }
            return { success: true };
        }
        catch (err) {
            return {
                success: false,
                error: err.message || "Failed to reach AWS SES endpoint",
            };
        }
    }
}
exports.AwsSesProvider = AwsSesProvider;
