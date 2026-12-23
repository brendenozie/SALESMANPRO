/**
 * lib/subscriptions/approval.ts
 *
 * One table holds two kinds of subscription:
 *  - a store paying for its own platform plan, which activates the store
 *  - a software store's customer paying for one of that store's own plans
 * Only a SUPER_ADMIN decides the first kind. A store's admin runs the second.
 */
import { AUTHORITATIVE_PLANS } from "@/lib/subscriptions/subscription-plans";

export const PLATFORM_COMPANY_ID = process.env.NEXT_PUBLIC_DEFAULT_COMPANY_ID || "68a4420ea20efd318d51db70";

export const PLATFORM_APPROVAL_ONLY = "Only a super admin can approve or change a store's platform subscription";

type PlanRef = { name?: string | null; companyId?: string | null } | null | undefined;

export function isPlatformPlan(plan: PlanRef): boolean {
  if (!plan) return true;
  if (plan.companyId === PLATFORM_COMPANY_ID) return true;
  const name = String(plan.name || "").toLowerCase();
  return AUTHORITATIVE_PLANS.some((p) => name.includes(p.name.toLowerCase()) || name === p.displayName.toLowerCase());
}

/** Whether this person may approve, reject, activate or re-price a subscription on the given plan. */
export function mayDecideSubscription(
  who: { role?: string | null; companyId?: string | null },
  plan: PlanRef,
): boolean {
  if (String(who.role || "").toUpperCase() === "SUPER_ADMIN") return true;
  return Boolean(who.companyId) && !isPlatformPlan(plan) && plan!.companyId === who.companyId;
}
