/**
 * lib/stores/store-change-audit.ts
 *
 * Lightweight store change audit trail & onboarding funnel telemetry helpers.
 * - Never persists raw secret keys or sensitive credentials.
 * - Always non-fatal so telemetry/audit logging never blocks store mutations.
 */

export type ChangeOrigin = "MANUAL" | "AI_ASSISTED" | "SYSTEM";

export type OnboardingTelemetryEvent =
  | "draft_started"
  | "step_completed"
  | "ai_proposal_accepted"
  | "ai_proposal_rejected"
  | "ai_fallback_triggered"
  | "business_imported"
  | "preview_opened"
  | "store_created"
  | "store_updated";

const REDACTED_KEYS = new Set([
  "stripeSecretKey",
  "paypalClientSecret",
  "paystackSecretKey",
  "ghubaApiKey",
  "mpesaConsumerSecret",
  "password",
]);

export interface StoreFieldDiff {
  field: string;
  previousValue: unknown;
  newValue: unknown;
}

/**
 * Computes concise diffs for tracked store fields while redacting any sensitive keys.
 */
export function computeTrackedStoreDiffs(
  before: Record<string, any> | null | undefined,
  after: Record<string, any> | null | undefined,
  trackedFields: string[] = [
    "name",
    "slug",
    "domain",
    "category",
    "variant",
    "tagline",
    "logoUrl",
    "contactEmail",
    "contactPhone",
    "address",
    "currency",
    "hasWebsite",
  ]
): StoreFieldDiff[] {
  if (!before || !after) return [];
  const diffs: StoreFieldDiff[] = [];
  for (const field of trackedFields) {
    if (REDACTED_KEYS.has(field)) continue;
    const prevVal = before[field] ?? null;
    const nextVal = after[field] ?? null;
    if (JSON.stringify(prevVal) !== JSON.stringify(nextVal)) {
      diffs.push({
        field,
        previousValue: prevVal,
        newValue: nextVal,
      });
    }
  }
  return diffs;
}

/**
 * Emits a structured, non-fatal audit log entry for store profile edits.
 */
export function recordStoreChangeAudit(params: {
  companyId: string;
  actorUserId: string;
  origin: ChangeOrigin;
  source: string;
  diffs: StoreFieldDiff[];
}) {
  if (!params.diffs.length) return;
  try {
    console.info(
      JSON.stringify({
        event: "STORE_CHANGE_AUDIT",
        companyId: params.companyId,
        actorUserId: params.actorUserId,
        origin: params.origin,
        source: params.source,
        changedFields: params.diffs.map((d) => d.field),
        diffCount: params.diffs.length,
        timestamp: new Date().toISOString(),
      })
    );
  } catch {
    // Non-fatal
  }
}

/**
 * Client-side fire-and-forget onboarding funnel telemetry dispatcher.
 */
export function emitOnboardingTelemetry(
  event: OnboardingTelemetryEvent,
  meta?: Record<string, string | number | boolean | null | undefined>
) {
  if (typeof window === "undefined") return;
  try {
    const payload = JSON.stringify({
      event,
      meta: meta || {},
      device: window.innerWidth < 768 ? "MOBILE" : "DESKTOP",
      ts: new Date().toISOString(),
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(
        "/api/stores/telemetry",
        new Blob([payload], { type: "application/json" })
      );
    } else {
      fetch("/api/stores/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Never disrupt UX
  }
}
