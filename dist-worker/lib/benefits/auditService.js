"use strict";
/**
 * lib/benefits/auditService.ts
 *
 * Immutable audit trail writer for all financial, governance, redemption,
 * and entitlement operations in the Unified Benefits Ecosystem.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordBenefitAudit = recordBenefitAudit;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const types_1 = require("./types");
async function recordBenefitAudit(input) {
    try {
        await prismadb_1.default.benefitAuditLog.create({
            data: {
                companyId: (0, types_1.isObjectId)(input.companyId) ? input.companyId : undefined,
                actorUserId: (0, types_1.isObjectId)(input.actorUserId) ? input.actorUserId : undefined,
                actorRole: input.actorRole || undefined,
                action: input.action,
                entityType: input.entityType,
                entityId: String(input.entityId),
                beforeState: input.beforeState ?? undefined,
                afterState: input.afterState ?? undefined,
                amountDelta: typeof input.amountDelta === "number" ? input.amountDelta : undefined,
                currency: input.currency || "KES",
                ipAddress: input.ipAddress || undefined,
                reason: input.reason || undefined,
                metadata: input.metadata ?? undefined,
            },
        });
    }
    catch (error) {
        // Never mask a committed financial error, but log loudly for observability.
        console.error("[BenefitAuditLog] Failed to persist audit entry:", error);
    }
}
