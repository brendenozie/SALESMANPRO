"use strict";
/**
 * lib/rbac/audit.ts
 *
 * Structured RBAC Audit Trail service backed by `prisma.rbacAuditLog`.
 * Records every role creation/edit, permission update, store assignment change,
 * suspension/reactivation, and session revocation.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordRbacAuditLog = recordRbacAuditLog;
exports.getRbacAuditLogs = getRbacAuditLogs;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
async function recordRbacAuditLog(input) {
    try {
        await prismadb_1.default.rbacAuditLog.create({
            data: {
                companyId: input.companyId,
                actorUserId: input.actorUserId,
                actorName: input.actorName ?? undefined,
                actorEmail: input.actorEmail ?? undefined,
                targetUserId: input.targetUserId ?? undefined,
                targetStaffId: input.targetStaffId ?? undefined,
                targetRoleId: input.targetRoleId ?? undefined,
                action: input.action,
                summary: input.summary,
                beforeState: input.beforeState ?? undefined,
                afterState: input.afterState ?? undefined,
                ipAddress: input.ipAddress ?? undefined,
            },
        });
    }
    catch (err) {
        console.error("[RBAC_AUDIT_LOG_ERROR]", err);
    }
}
async function getRbacAuditLogs(companyId, options) {
    try {
        return await prismadb_1.default.rbacAuditLog.findMany({
            where: {
                companyId,
                ...(options?.targetStaffId ? { targetStaffId: options.targetStaffId } : {}),
                ...(options?.targetRoleId ? { targetRoleId: options.targetRoleId } : {}),
            },
            orderBy: { createdAt: "desc" },
            take: Math.min(options?.limit ?? 50, 200),
        });
    }
    catch (err) {
        console.error("[RBAC_AUDIT_QUERY_ERROR]", err);
        return [];
    }
}
