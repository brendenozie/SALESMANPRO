import { cacheDel } from "@/lib/cache";

/** Clears every cached copy of a company's events, so the public site, admin and staff see the same thing. */
export async function clearEventCaches(companyId: string | null | undefined, eventId?: string) {
  if (!companyId) return;
  await Promise.all(
    [
      `tenant:${companyId}:events*`,
      `tenant:${companyId}:event*`,
      `tenant:${companyId}:related_events*`,
      `tenant:${companyId}:company-events*`,
      ...(eventId ? [`admin:event:tickets:${eventId}`] : []),
    ].map((key) => cacheDel(key).catch(() => undefined)),
  );
  try {
    // The home page lists events from the cached company record.
    const { revalidateCompanyCache } = await import("@/lib/company-fetcher");
    await revalidateCompanyCache(companyId);
  } catch {
    // Outside a web request (workers, tests) there is no page cache to clear.
  }
}
