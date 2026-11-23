"use strict";
/**
 * lib/email/suppressionAndQuota.ts
 *
 * Phase 2 Deliverability Protection & Resource Governance:
 * - Global & tenant-scoped EmailSuppression enforcement (Hard Bounces, Complaints, Unsubscribes)
 * - Per-tenant daily/monthly quota & marketing gate checks
 * - Automated 24h rolling bounce/complaint reputation circuit breaker
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isEmailSuppressed = isEmailSuppressed;
exports.recordSuppression = recordSuppression;
exports.checkTenantSendEligibility = checkTenantSendEligibility;
exports.evaluateTenantReputationCircuitBreaker = evaluateTenantReputationCircuitBreaker;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
async function isEmailSuppressed(email, companyId) {
    const normalized = email.trim().toLowerCase();
    if (!normalized)
        return { suppressed: false };
    const match = await prismadb_1.default.emailSuppression.findFirst({
        where: {
            email: normalized,
            OR: companyId
                ? [{ companyId: null }, { companyId }]
                : [{ companyId: null }],
        },
        select: { reason: true },
    });
    if (match) {
        return { suppressed: true, reason: match.reason };
    }
    return { suppressed: false };
}
async function recordSuppression(params) {
    const normalized = params.email.trim().toLowerCase();
    if (!normalized || !normalized.includes("@"))
        return null;
    // Hard bounces and spam complaints apply globally (companyId: null) to protect all tenants;
    // Unsubscribes and manual tenant blocks apply to the specific tenant.
    const scopeCompanyId = params.reason === "HARD_BOUNCE" || params.reason === "COMPLAINT"
        ? null
        : params.companyId || null;
    const existing = await prismadb_1.default.emailSuppression.findFirst({
        where: { email: normalized, companyId: scopeCompanyId },
    });
    if (existing) {
        return existing;
    }
    return prismadb_1.default.emailSuppression.create({
        data: {
            companyId: scopeCompanyId,
            email: normalized,
            reason: params.reason,
            source: params.source || "SYSTEM",
            providerEventId: params.providerEventId || null,
            notes: params.notes || null,
        },
    });
}
async function checkTenantSendEligibility(params) {
    const { companyId, category } = params;
    const quota = await prismadb_1.default.emailTenantQuota.findUnique({
        where: { companyId },
    });
    if (!quota) {
        return { allowed: true };
    }
    if (quota.sendingPaused) {
        return {
            allowed: false,
            code: "SENDING_PAUSED",
            reason: quota.pauseReason ||
                "Outbound email sending is currently paused by platform governance.",
        };
    }
    if (category === "MARKETING" && !quota.marketingEnabled) {
        return {
            allowed: false,
            code: "MARKETING_DISABLED",
            reason: "Marketing email campaigns are disabled for this workspace plan.",
        };
    }
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [dailyCount, monthlyCount] = await Promise.all([
        prismadb_1.default.emailDeliveryLog.count({
            where: {
                companyId,
                createdAt: { gte: startOfDay },
                status: { notIn: ["FAILED"] },
            },
        }),
        prismadb_1.default.emailDeliveryLog.count({
            where: {
                companyId,
                createdAt: { gte: startOfMonth },
                status: { notIn: ["FAILED"] },
            },
        }),
    ]);
    if (dailyCount >= quota.dailySendLimit) {
        return {
            allowed: false,
            code: "DAILY_QUOTA_EXCEEDED",
            reason: `Daily email limit (${quota.dailySendLimit}) reached for this workspace.`,
        };
    }
    if (monthlyCount >= quota.monthlySendLimit) {
        return {
            allowed: false,
            code: "MONTHLY_QUOTA_EXCEEDED",
            reason: `Monthly email limit (${quota.monthlySendLimit}) reached for this workspace.`,
        };
    }
    return { allowed: true };
}
/**
 * Automated Reputation Circuit Breaker:
 * Evaluates a tenant's rolling 24h hard-bounce and complaint rates.
 * Auto-pauses outbound sending if thresholds are breached (>= 20 sends sample size).
 */
async function evaluateTenantReputationCircuitBreaker(companyId) {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [totalSent, hardBounces, complaints, quota] = await Promise.all([
        prismadb_1.default.emailDeliveryLog.count({
            where: {
                companyId,
                createdAt: { gte: since },
                status: { in: ["SENT", "DELIVERED", "BOUNCED", "COMPLAINED"] },
            },
        }),
        prismadb_1.default.emailDeliveryLog.count({
            where: {
                companyId,
                createdAt: { gte: since },
                status: "BOUNCED",
                bounceType: "HARD",
            },
        }),
        prismadb_1.default.emailDeliveryLog.count({
            where: {
                companyId,
                createdAt: { gte: since },
                status: "COMPLAINED",
            },
        }),
        prismadb_1.default.emailTenantQuota.findUnique({ where: { companyId } }),
    ]);
    if (totalSent < 20) {
        return { triggered: false, bounceRate: 0, complaintRate: 0 };
    }
    const bounceRate = hardBounces / totalSent;
    const complaintRate = complaints / totalSent;
    const maxBounce = quota?.bounceRateThreshold ?? 0.05;
    const maxComplaint = quota?.complaintRateThreshold ?? 0.001;
    let pauseReason;
    if (bounceRate > maxBounce) {
        pauseReason = `Auto-paused: 24h hard-bounce rate (${(bounceRate * 100).toFixed(1)}%) exceeded ${(maxBounce * 100).toFixed(1)}% threshold.`;
    }
    else if (complaintRate > maxComplaint) {
        pauseReason = `Auto-paused: 24h spam complaint rate (${(complaintRate * 100).toFixed(2)}%) exceeded ${(maxComplaint * 100).toFixed(2)}% threshold.`;
    }
    if (pauseReason) {
        await prismadb_1.default.emailTenantQuota.upsert({
            where: { companyId },
            create: {
                companyId,
                sendingPaused: true,
                pauseReason,
                pausedAt: new Date(),
            },
            update: {
                sendingPaused: true,
                pauseReason,
                pausedAt: new Date(),
            },
        });
        return { triggered: true, bounceRate, complaintRate, reason: pauseReason };
    }
    return { triggered: false, bounceRate, complaintRate };
}
