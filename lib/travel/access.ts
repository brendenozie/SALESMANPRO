/**
 * lib/travel/access.ts
 *
 * Who may see and change travel bookings and departures. Permissions come from lib/rbac. This file only adds
 * the rule that staff limited to their own records work with the bookings given to them and the trips they lead.
 */
import { hasAnyPermission, type AuthorizationContext, type PermissionId } from "@/lib/rbac";
import { isOwnRecordsOnly, SERVICE_MANAGE, SERVICE_VIEW } from "@/lib/services/serviceAccess";

/** Finance staff open bookings to record payments and refunds. */
export const TRAVEL_VIEW: PermissionId[] = [...SERVICE_VIEW, "finance.transactions"];
export const TAKE_PAYMENT: PermissionId[] = ["finance.transactions", "pos.create_sale"];
export const GIVE_REFUND: PermissionId[] = ["orders.refund", "finance.transactions"];

type Access = AuthorizationContext | null | undefined;

const userOf = (auth: Access) => auth?.userId || "000000000000000000000000";

/** Added to every booking query. Empty for people who may see the whole business. */
export function travelBookingScope(auth: Access): Record<string, any> {
  if (!isOwnRecordsOnly(auth)) return {};
  return { AND: [{ OR: [{ assignedToId: userOf(auth) }, { departure: { is: { guideId: userOf(auth) } } }] }] };
}

export const departureScope = (auth: Access): Record<string, any> => (isOwnRecordsOnly(auth) ? { guideId: userOf(auth) } : {});

/** What the caller may do, sent with the list so the screen offers nothing the server would refuse. */
export function travelAbilities(auth: Access) {
  const may = (permissions: PermissionId[]) => Boolean(auth && hasAnyPermission(auth, permissions));
  const own = isOwnRecordsOnly(auth);
  return {
    /** Confirm, cancel, price, assign, create and delete. */
    manage: may(SERVICE_MANAGE) && !own,
    /** Report progress, write to the customer and raise problems. */
    operate: may(SERVICE_MANAGE),
    takePayment: may(TAKE_PAYMENT),
    refund: may(GIVE_REFUND),
  };
}
export type TravelAbilities = ReturnType<typeof travelAbilities>;
