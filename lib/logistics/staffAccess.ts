/**
 * lib/logistics/staffAccess.ts
 *
 * What a staff member may see of a company's deliveries. Riders are set up with the OWN_RECORDS scope:
 * they work with the deliveries assigned to them and no others.
 */
import type { AuthorizationContext } from "@/lib/rbac";
import { hasPermission, holdsEverything } from "@/lib/rbac";

type Context = { authContext?: AuthorizationContext; user?: { id?: string } };

/** Add under `AND` to a delivery query that already filters by company. */
export function visibleDeliveries(context: Context): Record<string, unknown> {
  const access = context.authContext;
  if (!access || holdsEverything(access) || access.accessScope !== "OWN_RECORDS") return {};
  return { OR: [{ riderId: access.userId }, { driverProfile: { is: { userId: access.userId } } }] };
}

/**
 * The PIN proves that the customer received the parcel, so whoever hands it over must ask for it.
 * Only people who manage deliveries see it, or can complete a delivery without it.
 */
export const mayBypassHandoverPin = (context: Context): boolean => hasPermission(context.authContext, "logistics.manage");
