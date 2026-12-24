/**
 * lib/healthcare/audit.ts
 *
 * Who opened or changed a patient's clinical record. Holds ids only, never clinical content.
 */
import prisma from "@/server/db/prismadb";

export async function recordClinicalAccess(
  context: { companyId?: string; user?: { id?: string } },
  action: string,
  ids: Record<string, string | null | undefined>,
): Promise<void> {
  if (!context.user?.id) return;
  await prisma.auditLog
    .create({ data: { action: `CLINIC_${action}`, userId: context.user.id, details: JSON.stringify({ companyId: context.companyId, ...ids }) } })
    .catch((err) => console.error("[CLINICAL_AUDIT]", err));
}
