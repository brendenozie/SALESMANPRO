"use strict";
/**
 * lib/email/emailService.ts
 *
 * Central Unified Server-Side Email Service for SalesmanPro, Ghuba, and Stores.
 * Handles validation, context resolution, template rendering, provider execution,
 * queuing, and durable delivery logging.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailService = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const redis_1 = __importStar(require("@/lib/redis"));
const contextResolver_1 = require("./contextResolver");
const renderer_1 = require("./templates/renderer");
const providerFactory_1 = require("./providers/providerFactory");
const emailQueue_1 = require("./queue/emailQueue");
const security_1 = require("./security");
const suppressionAndQuota_1 = require("./suppressionAndQuota");
const emailUsageEngine_1 = require("./usage/emailUsageEngine");
const crypto_1 = __importDefault(require("crypto"));
const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60; // 24 hours
const localIdempotencyCache = new Map();
async function claimEmailIdempotencyKey(key) {
    const redisKey = `email:idemp:${key}`;
    if ((0, redis_1.isRedisAvailable)()) {
        try {
            const res = await redis_1.default.set(redisKey, "1", "EX", IDEMPOTENCY_TTL_SECONDS, "NX");
            return res === "OK";
        }
        catch {
            // Fall through to local in-process cache if Redis command fails
        }
    }
    const now = Date.now();
    for (const [k, exp] of localIdempotencyCache.entries()) {
        if (exp <= now)
            localIdempotencyCache.delete(k);
    }
    if (localIdempotencyCache.has(key)) {
        return false;
    }
    localIdempotencyCache.set(key, now + IDEMPOTENCY_TTL_SECONDS * 1000);
    return true;
}
async function releaseEmailIdempotencyKey(key) {
    localIdempotencyCache.delete(key);
    if ((0, redis_1.isRedisAvailable)()) {
        try {
            await redis_1.default.del(`email:idemp:${key}`);
        }
        catch {
            // ignore
        }
    }
}
class EmailService {
    /**
     * Main entry point for sending emails in SalesmanPro.
     */
    static async sendEmail(options) {
        const { tenantType, companyId, locationId, identityId, category = "TRANSACTIONAL", billingCategory, template, recipient, cc, bcc, data, replyTo, headers, attachments, idempotencyKey, } = options;
        if (!recipient || !recipient.includes("@")) {
            throw new Error(`Invalid email recipient: ${recipient}`);
        }
        // 0a. Global & Tenant Suppression List Check (Hard Bounces, Complaints, Unsubscribes)
        const suppression = await (0, suppressionAndQuota_1.isEmailSuppressed)(recipient, companyId);
        if (suppression.suppressed) {
            return {
                success: false,
                provider: "SMTP",
                error: `Recipient is suppressed (${suppression.reason}). Delivery blocked to protect sender reputation.`,
            };
        }
        // 0b. Tenant Quota & Circuit Breaker Check (for STORE traffic)
        if (tenantType === "STORE" && companyId) {
            const eligibility = await (0, suppressionAndQuota_1.checkTenantSendEligibility)({ companyId, category });
            if (!eligibility.allowed) {
                return {
                    success: false,
                    provider: "SMTP",
                    error: eligibility.reason || "Tenant email sending is currently restricted.",
                };
            }
        }
        // 0c. Idempotency guard (protects BOTH async and sync/broadcast retry paths)
        if (idempotencyKey) {
            const claimed = await claimEmailIdempotencyKey(idempotencyKey);
            if (!claimed) {
                return {
                    success: true,
                    provider: "SMTP",
                    messageId: `dedup_${idempotencyKey}`,
                    deduplicated: true,
                };
            }
        }
        // 1. Authoritatively resolve email context & credentials
        const context = await (0, contextResolver_1.resolveEmailContext)(tenantType, companyId, identityId);
        // 1b. Centralized Email Usage & Credit Reservation (for STORE traffic)
        let reservationId;
        let billingTreatment;
        if (tenantType === "STORE" && companyId) {
            const usageIdempKey = idempotencyKey ||
                `email_${companyId}_${Date.now()}_${crypto_1.default.randomBytes(6).toString("hex")}`;
            const reservation = await emailUsageEngine_1.EmailUsageEngine.reserveEmailCredit({
                companyId,
                locationId,
                recipient,
                template,
                category,
                billingCategory,
                idempotencyKey: usageIdempKey,
                provider: context.providerType,
            });
            if (!reservation.allowed) {
                if (idempotencyKey) {
                    await releaseEmailIdempotencyKey(idempotencyKey);
                }
                let heldJobId;
                if (reservation.code === "INSUFFICIENT_EMAIL_CREDITS") {
                    const held = await emailUsageEngine_1.EmailUsageEngine.holdExhaustedEmailJob({
                        companyId,
                        recipient,
                        category: reservation.billingCategory,
                        template,
                        payload: {
                            tenantType,
                            companyId,
                            locationId,
                            identityId,
                            category,
                            billingCategory: reservation.billingCategory,
                            template,
                            recipient,
                            cc,
                            bcc,
                            data,
                            replyTo,
                            headers,
                        },
                        idempotencyKey: `held_${usageIdempKey}`,
                        reason: reservation.code,
                    }).catch(() => null);
                    heldJobId = held?.id;
                }
                return {
                    success: false,
                    provider: context.providerType,
                    error: reservation.error ||
                        "Email credits exhausted. Purchase a top-up package to continue sending.",
                    billingCode: reservation.code,
                    heldJobId,
                };
            }
            if (reservation.deduplicated) {
                return {
                    success: true,
                    provider: context.providerType,
                    messageId: `dedup_${usageIdempKey}`,
                    deduplicated: true,
                    billingTreatment: reservation.billingTreatment,
                };
            }
            reservationId = reservation.reservationId;
            billingTreatment = reservation.billingTreatment;
        }
        // 2. Render localized, brand-aware HTML and plain text
        const rendered = (0, renderer_1.renderEmailTemplate)(template, data, context.branding);
        // 3. Create durable delivery log entry in database
        const deliveryLog = await prismadb_1.default.emailDeliveryLog.create({
            data: {
                scope: tenantType,
                companyId: companyId || null,
                identityId: identityId || null,
                category,
                recipient,
                template,
                provider: context.providerType,
                fromAddress: context.sender.fromEmail,
                status: options.async === false ? "PROCESSING" : "QUEUED",
                attempts: 0,
                metadata: {
                    brandName: context.branding.brandName,
                    isCustomStoreProvider: context.isCustomStoreProvider,
                    subject: rendered.subject,
                    ...(reservationId ? { reservationId } : {}),
                    ...(billingTreatment ? { billingTreatment } : {}),
                    ...(idempotencyKey ? { idempotencyKey } : {}),
                },
            },
        });
        const jobData = {
            logId: deliveryLog.id,
            tenantType,
            companyId,
            locationId,
            identityId,
            category,
            billingCategory,
            reservationId,
            template,
            recipient,
            cc,
            bcc,
            data,
            replyTo,
            headers,
            attachments,
            idempotencyKey,
        };
        // 4. If asynchronous (default), attempt to enqueue via BullMQ
        if (options.async !== false) {
            const enqueued = await (0, emailQueue_1.enqueueEmailJob)(jobData, idempotencyKey);
            if (enqueued) {
                return {
                    success: true,
                    provider: context.providerType,
                    messageId: `queued_${deliveryLog.id}`,
                    billingTreatment,
                };
            }
            // If queueing failed (e.g. Redis unavailable), seamlessly process inline as fallback
            console.warn("[EmailService] Enqueue fallback: processing email inline.");
        }
        // 5. Synchronous / Immediate execution path
        const result = await this.executeSend(jobData, deliveryLog.id);
        if (!result.success && idempotencyKey) {
            // Release lock on hard failure so explicit retries can succeed
            await releaseEmailIdempotencyKey(idempotencyKey);
        }
        return {
            ...result,
            billingTreatment,
        };
    }
    /**
     * Internal execution handler used both by synchronous sends and BullMQ worker jobs.
     */
    static async executeSend(jobData, existingLogId) {
        const { tenantType, companyId, identityId, reservationId, template, recipient, cc, bcc, data, replyTo, headers, attachments, logId, } = jobData;
        const targetLogId = existingLogId || logId;
        try {
            // Resolve context & provider (now properly honoring identityId)
            const context = await (0, contextResolver_1.resolveEmailContext)(tenantType, companyId, identityId);
            const rendered = (0, renderer_1.renderEmailTemplate)(template, data, context.branding);
            const provider = providerFactory_1.ProviderFactory.createProvider(context.providerType, context.credentials);
            // Execute provider dispatch
            const result = await provider.send({
                to: recipient,
                cc,
                bcc,
                subject: rendered.subject,
                html: rendered.html,
                text: rendered.text,
                sender: context.sender,
                replyTo: replyTo || context.sender.replyTo,
                headers,
                attachments,
            });
            // Reconcile credit reservation against provider acceptance/rejection
            if (reservationId) {
                await emailUsageEngine_1.EmailUsageEngine.reconcileEmailSend(reservationId, {
                    success: result.success,
                    provider: context.providerType,
                    providerMessageId: result.messageId || null,
                    deliveryLogId: targetLogId || null,
                    error: result.error || null,
                }).catch((err) => {
                    console.error("[EmailService] Failed to reconcile email reservation:", err);
                });
            }
            // Update delivery log
            if (targetLogId) {
                await prismadb_1.default.emailDeliveryLog.update({
                    where: { id: targetLogId },
                    data: {
                        status: result.success ? "SENT" : "FAILED",
                        providerMessageId: result.messageId || null,
                        error: result.error || null,
                        attempts: { increment: 1 },
                        sentAt: result.success ? new Date() : null,
                    },
                }).catch((err) => {
                    console.error("[EmailService] Failed to update delivery log:", err);
                });
            }
            return result;
        }
        catch (err) {
            console.error("[EmailService] Unexpected send failure:", err.message);
            // Release reserved credit so user is never charged on unexpected failure
            if (reservationId) {
                await emailUsageEngine_1.EmailUsageEngine.reconcileEmailSend(reservationId, {
                    success: false,
                    deliveryLogId: targetLogId || null,
                    error: err.message || "Unknown error during email dispatch",
                }).catch(() => { });
            }
            if (targetLogId) {
                await prismadb_1.default.emailDeliveryLog.update({
                    where: { id: targetLogId },
                    data: {
                        status: "FAILED",
                        error: err.message || "Unknown error during email dispatch",
                        attempts: { increment: 1 },
                    },
                }).catch(() => { });
            }
            return {
                success: false,
                provider: "SMTP",
                error: err.message,
            };
        }
    }
    /**
     * Verifies a stored EmailConfiguration's provider connectivity/credentials
     * and persists its verification status in MongoDB.
     */
    static async verifyConfiguration(configId) {
        const config = await prismadb_1.default.emailConfiguration.findUnique({
            where: { id: configId },
        });
        if (!config) {
            return { success: false, error: "Email configuration not found" };
        }
        try {
            const providerType = config.provider;
            if (providerType === "SMTP") {
                if (!config.host) {
                    throw new Error("SMTP host is missing");
                }
                const dnsCheck = await (0, security_1.validateSmtpHostWithDns)(config.host);
                if (!dnsCheck.valid) {
                    throw new Error(dnsCheck.reason || "SMTP host failed security validation");
                }
            }
            const credentials = {
                host: config.host || undefined,
                port: config.port || undefined,
                secure: config.secure ?? undefined,
                username: (0, security_1.decryptEmailSecret)({
                    value: config.usernameEncrypted,
                    iv: config.usernameIv,
                    tag: config.usernameTag,
                }) || undefined,
                password: (0, security_1.decryptEmailSecret)({
                    value: config.passwordEncrypted,
                    iv: config.passwordIv,
                    tag: config.passwordTag,
                }) || undefined,
                apiKey: (0, security_1.decryptEmailSecret)({
                    value: config.apiKeyEncrypted,
                    iv: config.apiKeyIv,
                    tag: config.apiKeyTag,
                }) || undefined,
            };
            const provider = providerFactory_1.ProviderFactory.createProvider(providerType, credentials);
            const verification = await provider.verifyConnection();
            await prismadb_1.default.emailConfiguration.update({
                where: { id: config.id },
                data: {
                    verified: verification.success,
                    verificationStatus: verification.success ? "VERIFIED" : "FAILED",
                    lastVerifiedAt: verification.success ? new Date() : config.lastVerifiedAt,
                    lastError: verification.success ? null : verification.error || "Verification failed",
                },
            });
            return verification;
        }
        catch (err) {
            const errorMsg = err?.message || "Failed to verify email configuration";
            await prismadb_1.default.emailConfiguration
                .update({
                where: { id: config.id },
                data: {
                    verified: false,
                    verificationStatus: "FAILED",
                    lastError: errorMsg,
                },
            })
                .catch(() => { });
            return { success: false, error: errorMsg };
        }
    }
    /**
     * Sends a test email to verify a store or platform configuration.
     */
    static async sendTestEmail(params) {
        return this.sendEmail({
            tenantType: params.tenantType,
            companyId: params.companyId,
            template: "TEST_EMAIL",
            recipient: params.toEmail,
            data: {
                provider: "ACTIVE_PROVIDER",
                timestamp: new Date().toISOString(),
            },
            async: false, // Must be synchronous for instant test feedback
        });
    }
}
exports.EmailService = EmailService;
