"use strict";
/**
 * lib/email/security.ts
 *
 * Cryptographic security and SSRF protection for tenant email credentials.
 * Credentials are encrypted at rest using AES-256-GCM.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.encryptEmailSecret = encryptEmailSecret;
exports.decryptEmailSecret = decryptEmailSecret;
exports.isPrivateOrReservedIp = isPrivateOrReservedIp;
exports.validateSmtpHost = validateSmtpHost;
exports.validateSmtpHostWithDns = validateSmtpHostWithDns;
const crypto_1 = __importDefault(require("crypto"));
const dns_1 = __importDefault(require("dns"));
const net_1 = __importDefault(require("net"));
const ALGORITHM = "aes-256-gcm";
function getMasterKey() {
    const secret = process.env.ENCRYPTION_KEY ||
        process.env.BACKUP_ENCRYPTION_KEY ||
        process.env.NEXTAUTH_SECRET;
    if (!secret) {
        if (process.env.NODE_ENV === "production") {
            throw new Error("[EmailSecurity] FATAL: ENCRYPTION_KEY (or BACKUP_ENCRYPTION_KEY / NEXTAUTH_SECRET) must be configured in production.");
        }
        return crypto_1.default
            .createHash("sha256")
            .update("salesmanpro-dev-only-ephemeral-email-key")
            .digest();
    }
    // Creates a deterministic 32-byte (256-bit) key regardless of input secret format
    return crypto_1.default.createHash("sha256").update(secret).digest();
}
/**
 * Encrypts an email credential (password, API token, OAuth secret).
 * Returns hex strings for value, iv, and tag for safe database storage.
 */
function encryptEmailSecret(plainText) {
    if (!plainText) {
        throw new Error("Cannot encrypt empty secret");
    }
    const iv = crypto_1.default.randomBytes(12); // Standard 96-bit IV for AES-GCM
    const cipher = crypto_1.default.createCipheriv(ALGORITHM, getMasterKey(), iv);
    const encrypted = Buffer.concat([
        cipher.update(plainText, "utf8"),
        cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return {
        value: encrypted.toString("hex"),
        iv: iv.toString("hex"),
        tag: tag.toString("hex"),
    };
}
/**
 * Decrypts an encrypted email credential from database storage.
 */
function decryptEmailSecret(params) {
    const { value, iv, tag } = params;
    if (!value || !iv || !tag) {
        return null;
    }
    try {
        const decipher = crypto_1.default.createDecipheriv(ALGORITHM, getMasterKey(), Buffer.from(iv, "hex"));
        decipher.setAuthTag(Buffer.from(tag, "hex"));
        const decrypted = Buffer.concat([
            decipher.update(Buffer.from(value, "hex")),
            decipher.final(),
        ]);
        return decrypted.toString("utf8");
    }
    catch (err) {
        console.error("[EmailSecurity] Decryption failed:", err.message);
        throw new Error("Decryption failed. Email credential may be corrupted or key changed.");
    }
}
/**
 * Checks whether an IPv4 or IPv6 address belongs to a private, loopback,
 * link-local, cloud-metadata, or otherwise non-routable range.
 */
function isPrivateOrReservedIp(ip) {
    const normalized = ip.trim().toLowerCase();
    // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
    if (normalized.startsWith("::ffff:")) {
        return isPrivateOrReservedIp(normalized.slice(7));
    }
    const version = net_1.default.isIP(normalized);
    if (version === 4) {
        const parts = normalized.split(".").map((n) => parseInt(n, 10));
        const [b0, b1] = parts;
        if (b0 === 0)
            return { blocked: true, reason: "Zero network (0.0.0.0/8) is prohibited" };
        if (b0 === 10)
            return { blocked: true, reason: "Private 10.0.0.0/8 network is prohibited" };
        if (b0 === 100 && b1 >= 64 && b1 <= 127) {
            return { blocked: true, reason: "CGNAT 100.64.0.0/10 network is prohibited" };
        }
        if (b0 === 127)
            return { blocked: true, reason: "Loopback IP range (127.0.0.0/8) is prohibited" };
        if (b0 === 169 && b1 === 254) {
            return { blocked: true, reason: "Link-local / cloud metadata IP (169.254.0.0/16) is prohibited" };
        }
        if (b0 === 172 && b1 >= 16 && b1 <= 31) {
            return { blocked: true, reason: "Private 172.16.0.0/12 network is prohibited" };
        }
        if (b0 === 192 && b1 === 168) {
            return { blocked: true, reason: "Private 192.168.0.0/16 network is prohibited" };
        }
        if (b0 >= 224) {
            return { blocked: true, reason: "Multicast/reserved IP range is prohibited" };
        }
        return { blocked: false };
    }
    if (version === 6) {
        if (normalized === "::" || normalized === "::1") {
            return { blocked: true, reason: "IPv6 loopback/unspecified address is prohibited" };
        }
        if (normalized.startsWith("fe80:") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) {
            return { blocked: true, reason: "IPv6 link-local range (fe80::/10) is prohibited" };
        }
        if (normalized.startsWith("fc") || normalized.startsWith("fd")) {
            return { blocked: true, reason: "IPv6 unique-local range (fc00::/7) is prohibited" };
        }
        if (normalized.startsWith("ff")) {
            return { blocked: true, reason: "IPv6 multicast range is prohibited" };
        }
        return { blocked: false };
    }
    return { blocked: false };
}
/**
 * SSRF Protection (Synchronous): Validates an SMTP hostname or IP literal.
 * Prevents tenants or attackers from configuring internal infrastructure,
 * cloud metadata endpoints (e.g. AWS 169.254.169.254), or loopback interfaces.
 */
function validateSmtpHost(host) {
    if (!host || typeof host !== "string") {
        return { valid: false, reason: "Host is required" };
    }
    const cleanHost = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
    // Prohibited hostnames
    const forbiddenNames = [
        "localhost",
        "localhost.localdomain",
        "127.0.0.1",
        "0.0.0.0",
        "::1",
        "metadata.google.internal",
        "metadata",
        "instance-data",
    ];
    if (forbiddenNames.includes(cleanHost) || cleanHost.endsWith(".local") || cleanHost.endsWith(".internal")) {
        return { valid: false, reason: "Local, loopback, and internal hostnames are not permitted" };
    }
    if (net_1.default.isIP(cleanHost)) {
        const ipCheck = isPrivateOrReservedIp(cleanHost);
        if (ipCheck.blocked) {
            return { valid: false, reason: ipCheck.reason };
        }
        return { valid: true };
    }
    // Basic domain or hostname format verification
    const domainRegex = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;
    if (!domainRegex.test(cleanHost)) {
        return { valid: false, reason: "Invalid domain or hostname format" };
    }
    return { valid: true };
}
/**
 * SSRF Protection (DNS-Rebinding Safe): Validates hostname format AND resolves
 * all A/AAAA DNS records to guarantee none point to internal/private/metadata IPs.
 */
async function validateSmtpHostWithDns(host) {
    const syntaxCheck = validateSmtpHost(host);
    if (!syntaxCheck.valid) {
        return syntaxCheck;
    }
    const cleanHost = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
    if (net_1.default.isIP(cleanHost)) {
        return { valid: true, resolvedIps: [cleanHost] };
    }
    try {
        const records = await dns_1.default.promises.lookup(cleanHost, { all: true, verbatim: true });
        if (!records || records.length === 0) {
            return { valid: false, reason: `DNS lookup returned no addresses for ${cleanHost}` };
        }
        const resolvedIps = [];
        for (const rec of records) {
            const ipCheck = isPrivateOrReservedIp(rec.address);
            if (ipCheck.blocked) {
                return {
                    valid: false,
                    reason: `DNS rebinding / SSRF blocked: ${cleanHost} resolves to prohibited address (${ipCheck.reason})`,
                };
            }
            resolvedIps.push(rec.address);
        }
        return { valid: true, resolvedIps };
    }
    catch (err) {
        return {
            valid: false,
            reason: `Unable to resolve SMTP host "${cleanHost}": ${err?.code || err?.message || "DNS error"}`,
        };
    }
}
