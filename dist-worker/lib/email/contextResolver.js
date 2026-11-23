"use strict";
/**
 * lib/email/contextResolver.ts
 *
 * Resolves authoritative branding, sender identity, and email provider configurations
 * across SalesmanPro, Ghuba, and individual store tenants.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeEnvEmail = sanitizeEnvEmail;
exports.getActivePlatformGatewaySummary = getActivePlatformGatewaySummary;
exports.resolveBrandingContext = resolveBrandingContext;
exports.resolveEmailContext = resolveEmailContext;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const security_1 = require("./security");
/**
 * Defensively sanitizes an email address loaded from environment variables.
 * Strips accidental inline comments (e.g. "user@domain.com#comment") and quotes.
 */
function sanitizeEnvEmail(raw, fallback) {
    if (!raw || typeof raw !== "string")
        return fallback;
    const cleaned = raw
        .split("#")[0]
        .trim()
        .replace(/^["']|["']$/g, "")
        .trim();
    if (!cleaned || !cleaned.includes("@") || /\s/.test(cleaned)) {
        return fallback;
    }
    return cleaned;
}
/**
 * Returns safe, non-secret metadata about the active platform email gateway
 * for Super Admin dashboards (never exposes passwords or API keys).
 */
function getActivePlatformGatewaySummary() {
    const defaults = getPlatformDefaultCredentials();
    const fromEmail = sanitizeEnvEmail(process.env.DEFAULT_FROM_EMAIL || process.env.EMAIL_FROM, "no-reply@salesmanpro.store");
    const replyTo = sanitizeEnvEmail(process.env.DEFAULT_REPLY_TO, "support@salesmanpro.store");
    const ghubaFromEmail = sanitizeEnvEmail(process.env.GHUBA_FROM_EMAIL, "no-reply@ghuba.shop");
    const ghubaReplyTo = sanitizeEnvEmail(process.env.GHUBA_REPLY_TO, "support@ghuba.shop");
    const isFallbackSharedGmail = defaults.providerType === "SMTP" &&
        (defaults.credentials.host?.toLowerCase().includes("gmail.com") ||
            fromEmail.toLowerCase().endsWith("@gmail.com"));
    return {
        provider: defaults.providerType,
        fromName: (process.env.DEFAULT_FROM_NAME || "SalesmanPro").replace(/^["']|["']$/g, ""),
        fromEmail,
        replyTo,
        ghubaFromEmail,
        ghubaReplyTo,
        isFallbackSharedGmail,
    };
}
/**
 * Resolves the platform default SMTP/provider credentials from environment variables.
 */
function getPlatformDefaultCredentials() {
    const providerType = (process.env.DEFAULT_EMAIL_PROVIDER || "SMTP").toUpperCase();
    if (providerType === "RESEND") {
        return {
            providerType: "RESEND",
            credentials: { apiKey: process.env.RESEND_API_KEY },
        };
    }
    if (providerType === "SENDGRID") {
        return {
            providerType: "SENDGRID",
            credentials: { apiKey: process.env.SENDGRID_API_KEY },
        };
    }
    if (providerType === "AWS_SES") {
        return {
            providerType: "AWS_SES",
            credentials: {
                region: process.env.AWS_SES_REGION || process.env.AWS_REGION || "us-east-1",
                accessKeyId: process.env.AWS_SES_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID,
                secretAccessKey: process.env.AWS_SES_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY,
            },
        };
    }
    if (providerType === "POSTMARK") {
        return {
            providerType: "POSTMARK",
            credentials: {
                serverToken: process.env.POSTMARK_SERVER_TOKEN,
                apiKey: process.env.POSTMARK_SERVER_TOKEN,
            },
        };
    }
    // Default SMTP fallback (supporting legacy SMTP_* and EMAIL_* variables)
    const host = process.env.SMTP_HOST || process.env.EMAIL_HOST || "smtp.hostinger.com";
    const port = parseInt(process.env.SMTP_PORT || process.env.EMAIL_PORT || "587", 10);
    const secure = process.env.SMTP_SECURE === "true" || port === 465;
    const username = process.env.SMTP_USER || process.env.EMAIL_USER;
    const password = process.env.SMTP_PASS || process.env.EMAIL_PASS || process.env.EMAIL_PASSWORD;
    return {
        providerType: "SMTP",
        credentials: { host, port, secure, username, password },
    };
}
/**
 * Resolves the branding context for a given tenant type and company ID.
 */
async function resolveBrandingContext(tenantType, companyId) {
    if (tenantType === "PLATFORM") {
        return {
            brandName: "SalesmanPro",
            logoUrl: "https://salesmanpro.store/logo.png",
            primaryColor: "#ea580c",
            websiteUrl: process.env.NEXTAUTH_URL || "https://salesmanpro.store",
            supportEmail: sanitizeEnvEmail(process.env.DEFAULT_REPLY_TO, "support@salesmanpro.store"),
            supportPhone: "+254 732 771 353",
        };
    }
    if (tenantType === "GHUBA") {
        return {
            brandName: "Ghuba Marketplace",
            logoUrl: "https://salesmanpro.store/ghuba-logo.png",
            primaryColor: "#10b981",
            websiteUrl: "https://ghuba.shop",
            supportEmail: sanitizeEnvEmail(process.env.GHUBA_REPLY_TO, "support@ghuba.shop"),
        };
    }
    // STORE Branding: Load authoritative company data from DB
    if (!companyId) {
        throw new Error("companyId is required to resolve STORE email branding");
    }
    const company = await prismadb_1.default.company.findUnique({
        where: { id: companyId },
        select: {
            name: true,
            logoUrl: true,
            contactEmail: true,
            contactPhone: true,
            address: true,
            domain: true,
            slug: true,
            currency: true,
        },
    });
    if (!company) {
        throw new Error(`Store with ID ${companyId} not found`);
    }
    const websiteUrl = company.domain
        ? `https://${company.domain}`
        : `https://salesmanpro.store/site/${company.slug}`;
    return {
        brandName: company.name,
        logoUrl: company.logoUrl,
        primaryColor: "#4f46e5", // Indigo accent for stores
        websiteUrl,
        supportEmail: company.contactEmail,
        supportPhone: company.contactPhone,
        address: company.address,
        currency: company.currency || "KES",
    };
}
/**
 * Authoritatively resolves the full email context:
 * - Brand identity
 * - Sender From/Reply-To
 * - Provider credentials (custom store provider vs platform fallback)
 */
async function resolveEmailContext(tenantType, companyId, identityId) {
    const branding = await resolveBrandingContext(tenantType, companyId);
    const platformDefaults = getPlatformDefaultCredentials();
    // 1. PLATFORM Context (SalesmanPro)
    if (tenantType === "PLATFORM") {
        return {
            tenantType: "PLATFORM",
            branding,
            sender: {
                fromName: (process.env.DEFAULT_FROM_NAME || "SalesmanPro").replace(/^["']|["']$/g, ""),
                fromEmail: sanitizeEnvEmail(process.env.DEFAULT_FROM_EMAIL || process.env.EMAIL_FROM, "no-reply@salesmanpro.store"),
                replyTo: sanitizeEnvEmail(process.env.DEFAULT_REPLY_TO, "support@salesmanpro.store"),
            },
            providerType: platformDefaults.providerType,
            credentials: platformDefaults.credentials,
            isCustomStoreProvider: false,
        };
    }
    // 2. GHUBA Context (Marketplace)
    if (tenantType === "GHUBA") {
        return {
            tenantType: "GHUBA",
            branding,
            sender: {
                fromName: (process.env.GHUBA_FROM_NAME || "Ghuba").replace(/^["']|["']$/g, ""),
                fromEmail: sanitizeEnvEmail(process.env.GHUBA_FROM_EMAIL, "no-reply@ghuba.shop"),
                replyTo: sanitizeEnvEmail(process.env.GHUBA_REPLY_TO, "support@ghuba.shop"),
            },
            providerType: platformDefaults.providerType,
            credentials: platformDefaults.credentials,
            isCustomStoreProvider: false,
        };
    }
    // 3. STORE Context
    if (!companyId) {
        throw new Error("companyId is required for STORE email context resolution");
    }
    // Look for store-specific email configuration and optional multi-identity override in DB
    const [storeConfig, selectedIdentity] = await Promise.all([
        prismadb_1.default.emailConfiguration.findFirst({
            where: {
                companyId,
                scope: "STORE",
                enabled: true,
            },
        }),
        identityId
            ? prismadb_1.default.emailIdentity.findFirst({
                where: { id: identityId, companyId, isActive: true },
                include: { domain: true },
            })
            : prismadb_1.default.emailIdentity.findFirst({
                where: { companyId, isDefault: true, isActive: true },
                include: { domain: true },
            }),
    ]);
    if (storeConfig) {
        // Custom store provider is configured
        const providerType = storeConfig.provider;
        const decryptedUsername = (0, security_1.decryptEmailSecret)({
            value: storeConfig.usernameEncrypted,
            iv: storeConfig.usernameIv,
            tag: storeConfig.usernameTag,
        }) || undefined;
        const decryptedPassword = (0, security_1.decryptEmailSecret)({
            value: storeConfig.passwordEncrypted,
            iv: storeConfig.passwordIv,
            tag: storeConfig.passwordTag,
        }) || undefined;
        const decryptedApiKey = (0, security_1.decryptEmailSecret)({
            value: storeConfig.apiKeyEncrypted,
            iv: storeConfig.apiKeyIv,
            tag: storeConfig.apiKeyTag,
        }) || undefined;
        const decryptedCreds = {
            host: storeConfig.host || undefined,
            port: storeConfig.port || undefined,
            secure: storeConfig.secure ?? undefined,
            region: storeConfig.region || undefined,
            username: decryptedUsername,
            password: decryptedPassword,
            apiKey: decryptedApiKey,
            accessKeyId: decryptedUsername,
            secretAccessKey: decryptedApiKey || decryptedPassword,
            serverToken: decryptedApiKey,
        };
        return {
            tenantType: "STORE",
            companyId,
            branding,
            sender: {
                fromName: selectedIdentity?.displayName || storeConfig.fromName || branding.brandName,
                fromEmail: selectedIdentity?.email || storeConfig.fromEmail,
                replyTo: selectedIdentity?.replyTo ||
                    storeConfig.replyTo ||
                    branding.supportEmail ||
                    selectedIdentity?.email ||
                    storeConfig.fromEmail,
            },
            providerType,
            credentials: decryptedCreds,
            isCustomStoreProvider: true,
        };
    }
    // If store has a verified custom EmailDomain + active EmailIdentity, allow sending via Platform Managed Provider using their official domain!
    if (selectedIdentity &&
        selectedIdentity.domain &&
        selectedIdentity.domain.status === "VERIFIED" &&
        selectedIdentity.domain.sendingEnabled &&
        platformDefaults.providerType !== "SMTP") {
        return {
            tenantType: "STORE",
            companyId,
            branding,
            sender: {
                fromName: selectedIdentity.displayName || branding.brandName,
                fromEmail: selectedIdentity.email,
                replyTo: selectedIdentity.replyTo || selectedIdentity.email,
            },
            providerType: platformDefaults.providerType,
            credentials: platformDefaults.credentials,
            isCustomStoreProvider: true,
        };
    }
    // Fallback to Platform Provider Infrastructure while preserving Store Branding & Reply-To!
    const platformFromEmail = sanitizeEnvEmail(process.env.DEFAULT_FROM_EMAIL || process.env.EMAIL_FROM, "no-reply@salesmanpro.store");
    return {
        tenantType: "STORE",
        companyId,
        branding,
        sender: {
            fromName: branding.brandName,
            fromEmail: platformFromEmail, // Uses platform domain to avoid SPF/DKIM rejections
            replyTo: branding.supportEmail || platformFromEmail, // Directs replies to store
        },
        providerType: platformDefaults.providerType,
        credentials: platformDefaults.credentials,
        isCustomStoreProvider: false,
    };
}
