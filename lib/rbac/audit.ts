/**
 * lib/rbac/audit.ts
 *
 * Structured RBAC Audit Trail service backed by `prisma.rbacAuditLog`.
 * Records every role creation/edit, permission update, store assignment change,
 * suspension/reactivation, and session revocation.
 */

import prisma from "@/server/db/prismadb";

export type RbacAuditAction =
  | "ROLE_CREATED"
  | "ROLE_UPDATED"
  | "ROLE_CLONED"
  | "ROLE_DEACTIVATED"
  | "ROLE_REACTIVATED"
  | "ROLE_DELETED"
  | "STAFF_CREATED"
  | "STAFF_INVITED"
  | "STAFF_ASSIGNED_ROLE"
  | "STAFF_PERMISSIONS_UPDATED"
  | "STAFF_STORES_UPDATED"
  | "STAFF_SUSPENDED"
  | "STAFF_REACTIVATED"
  | "STAFF_TERMINATED"
  | "STAFF_SESSIONS_REVOKED";

export interface RecordRbacAuditInput {
  companyId: string;
  actorUserId: string;
  actorName?: string | null;
  actorEmail?: string | null;
  targetUserId?: string | null;
  targetStaffId?: string | null;
  targetRoleId?: string | null;
  action: RbacAuditAction;
  summary: string;
  beforeState?: Record<string, any> | null;
  afterState?: Record<string, any> | null;
  ipAddress?: string | null;
}

export async function recordRbacAuditLog(input: RecordRbacAuditInput): Promise<void> {
  try {
    await (prisma as any).rbacAuditLog.create({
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
  } catch (err) {
    console.error("[RBAC_AUDIT_LOG_ERROR]", err);
  }
}

export async function getRbacAuditLogs(
  companyId: string,
  options?: { targetStaffId?: string; targetRoleId?: string; limit?: number },
) {
  try {
    return await (prisma as any).rbacAuditLog.findMany({
      where: {
        companyId,
        ...(options?.targetStaffId ? { targetStaffId: options.targetStaffId } : {}),
        ...(options?.targetRoleId ? { targetRoleId: options.targetRoleId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: Math.min(options?.limit ?? 50, 200),
    });
  } catch (err) {
    console.error("[RBAC_AUDIT_QUERY_ERROR]", err);
    return [];
  }
}
