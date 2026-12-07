import prisma from "@/server/db/prismadb";

export type LicenseSyncMode = "RESTORE_ACTIVE" | "SUSPEND_EXPIRED";

/**
 * Synchronizes license keys stored in `SubscriptionCompany.meta.licenses`
 * when a subscription recovers (payment confirmed) or expires/cancels.
 * Manually REVOKED licenses are never auto-restored.
 */
export function applyLicenseStatusSync(
  metaRaw: unknown,
  mode: LicenseSyncMode,
): Record<string, any> {
  const meta = { ...((metaRaw as Record<string, any>) || {}) };
  const licenses = Array.isArray(meta.licenses) ? [...meta.licenses] : [];
  const nowIso = new Date().toISOString();

  const updatedLicenses = licenses.map((lic: any) => {
    if (!lic || typeof lic !== "object") return lic;
    if (mode === "RESTORE_ACTIVE") {
      if (lic.status === "SUSPENDED") {
        return { ...lic, status: "ACTIVE", restoredAt: nowIso };
      }
      return lic;
    }
    // SUSPEND_EXPIRED
    if (lic.status === "ACTIVE") {
      return { ...lic, status: "SUSPENDED", suspendedAt: nowIso };
    }
    return lic;
  });

  return {
    ...meta,
    licenses: updatedLicenses,
    lastLicenseSyncAt: nowIso,
    lastLicenseSyncMode: mode,
  };
}

export async function syncSubscriptionLicenses(
  subscriptionId: string,
  mode: LicenseSyncMode,
) {
  const sub = await prisma.subscriptionCompany.findUnique({
    where: { id: subscriptionId },
    select: { id: true, meta: true },
  });
  if (!sub) return null;

  const nextMeta = applyLicenseStatusSync(sub.meta, mode);
  return prisma.subscriptionCompany.update({
    where: { id: subscriptionId },
    data: {
      meta: nextMeta,
      ...(mode === "RESTORE_ACTIVE" ? { gracePeriodEndsAt: null } : {}),
    },
  });
}
