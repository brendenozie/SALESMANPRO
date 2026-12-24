/**
 * lib/automotive/refresh.ts
 *
 * After a vehicle changes, the dealership's website and Ghuba show it at once instead of when their caches run out.
 */
import { refreshPropertyPages } from "@/lib/properties/leads";

export async function refreshVehiclePages(company: { id: string; slug?: string | null }, vehicleId?: string) {
  await refreshPropertyPages(company);
  try {
    const { invalidatePublicCaches } = await import("@/lib/marketplace/publicationService");
    await invalidatePublicCaches(company.id, null, vehicleId);
  } catch (error: any) {
    console.warn("[VEHICLE_CACHE]", error?.message || error);
  }
}
