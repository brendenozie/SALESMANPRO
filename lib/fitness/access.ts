/**
 * lib/fitness/access.ts
 *
 * Who does what in a gym. Permissions come from lib/rbac; `services.manage` covers everything here. Two narrower ones
 * open one job each (ADR-037): `fitness.desk` for reception and `fitness.coach` for trainers. Staff limited to their
 * own records work with the classes and sessions they lead, and the members in them.
 */
import { hasAnyPermission, type AuthorizationContext, type PermissionId } from "@/lib/rbac";
import { isOwnRecordsOnly as hasOwnScope } from "@/lib/services/serviceAccess";

export const FITNESS_MANAGE: PermissionId[] = ["services.manage"];
export const FITNESS_DESK: PermissionId[] = ["services.manage", "fitness.desk"];
export const FITNESS_COACH: PermissionId[] = ["services.manage", "fitness.coach"];
/** Changing a booking: reception and trainers both do it. */
export const FITNESS_WORK: PermissionId[] = ["services.manage", "fitness.desk", "fitness.coach"];
export const FITNESS_VIEW: PermissionId[] = ["services.view", ...FITNESS_WORK];
/** Finance staff open memberships and bookings to record and reconcile payments. */
export const FITNESS_MONEY_VIEW: PermissionId[] = [...FITNESS_VIEW, "finance.transactions", "finance.view"];
export const TAKE_PAYMENT: PermissionId[] = ["finance.transactions", "pos.create_sale", "fitness.desk"];
export const GIVE_REFUND: PermissionId[] = ["orders.refund", "finance.transactions"];

type Access = AuthorizationContext | null | undefined;
/** A trainer sees their own work even when nobody set the scope on their staff record. */
const isOwnRecordsOnly = (auth: Access) =>
  hasOwnScope(auth) || Boolean(auth && !auth.isSuperAdmin && !auth.isCompanyOwner && hasAnyPermission(auth, ["fitness.coach"]) && !hasAnyPermission(auth, ["services.view", "services.manage", "fitness.desk", "finance.transactions", "finance.view"]));
export const seesOwnOnly = isOwnRecordsOnly;
const NOBODY = "000000000000000000000000";
const mine = (auth: Access) => ({ educator: { is: { userId: auth?.userId || NOBODY } } });

/** Added to every booking query. Empty for people who may see the whole gym. */
export const bookingScope = (auth: Access): Record<string, any> => (isOwnRecordsOnly(auth) ? { AND: [mine(auth)] } : {});
export const classScope = (auth: Access): Record<string, any> => (isOwnRecordsOnly(auth) ? mine(auth) : {});
export const planScope = (auth: Access): Record<string, any> => (isOwnRecordsOnly(auth) ? { trainer: { is: { userId: auth?.userId || NOBODY } } } : {});

/** A trainer's members: those booked with them, or on one of their training plans. Merge under AND. */
export function memberScope(auth: Access, companyId: string): Record<string, any> {
  if (!isOwnRecordsOnly(auth)) return {};
  return { OR: [{ Booking: { some: { companyId, ...mine(auth) } } }, { fitnessTrainingPlans: { some: { companyId, ...planScope(auth) } } }] };
}

/** What the caller may do, sent with lists so the screen offers nothing the server would refuse. */
export function fitnessAbilities(auth: Access) {
  const may = (permissions: PermissionId[]) => Boolean(auth && hasAnyPermission(auth, permissions));
  const own = isOwnRecordsOnly(auth);
  return {
    /** Plans, classes, trainers and prices. */
    manage: may(FITNESS_MANAGE) && !own,
    /** Register members, sell memberships, book people in. */
    desk: may(FITNESS_DESK) && !own,
    /** Run sessions: attendance, assessments, training plans. */
    coach: may(FITNESS_COACH),
    takePayment: may(TAKE_PAYMENT),
    refund: may(GIVE_REFUND),
  };
}
export type FitnessAbilities = ReturnType<typeof fitnessAbilities>;
