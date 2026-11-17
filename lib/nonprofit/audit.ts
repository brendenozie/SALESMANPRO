import prisma from "@/server/db/prismadb";
import crypto from "crypto";

export interface NonprofitAuditEntry {
  action: string;
  userId: string;
  companyId: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Persists an immutable audit trail entry for nonprofit operations.
 * Uses the existing Prisma AuditLog model with structured JSON details.
 */
export async function recordNonprofitAudit(entry: NonprofitAuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action: entry.action,
        userId: entry.userId,
        details: JSON.stringify({
          companyId: entry.companyId,
          entityType: entry.entityType,
          entityId: entry.entityId,
          timestamp: new Date().toISOString(),
          ...(entry.metadata || {}),
        }),
      },
    });
  } catch (err) {
    console.error("[NonprofitAudit] Failed to record audit log:", err);
  }
}

/**
 * Generates a unique, human-readable reference code (e.g., RCP-2026-A1B2C3).
 */
export function generateReferenceCode(prefix: string): string {
  const year = new Date().getFullYear();
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${year}-${rand}`;
}
