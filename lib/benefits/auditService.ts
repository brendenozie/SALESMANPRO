/**
 * lib/benefits/auditService.ts
 *
 * Immutable audit trail writer for all financial, governance, redemption,
 * and entitlement operations in the Unified Benefits Ecosystem.
 */

import prisma from "@/server/db/prismadb";
import { isObjectId } from "./types";

export type BenefitAuditEntityType =
  | "SPONSOR"
  | "FUNDING"
  | "PROGRAMME"
  | "COUPON"
  | "APPLICATION"
  | "AWARD"
  | "RESERVATION"
  | "ENTITLEMENT";

export interface RecordBenefitAuditInput {
  companyId?: string | null;
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: BenefitAuditEntityType;
  entityId: string;
  beforeState?: Record<string, any> | null;
  afterState?: Record<string, any> | null;
  amountDelta?: number | null;
  currency?: string;
  ipAddress?: string | null;
  reason?: string | null;
  metadata?: Record<string, any> | null;
}

export async function recordBenefitAudit(input: RecordBenefitAuditInput): Promise<void> {
  try {
    await prisma.benefitAuditLog.create({
      data: {
        companyId: isObjectId(input.companyId) ? input.companyId : undefined,
        actorUserId: isObjectId(input.actorUserId) ? input.actorUserId : undefined,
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
  } catch (error) {
    // Never mask a committed financial error, but log loudly for observability.
    console.error("[BenefitAuditLog] Failed to persist audit entry:", error);
  }
}
