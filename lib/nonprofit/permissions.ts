import type { PermissionId } from "@/lib/rbac/permissions";
import { normalizeRole } from "@/lib/auth/authorization";

export type NonprofitCapability =
  | "ORG_SETTINGS"
  | "MEMBERSHIP_ADMIN"
  | "DONOR_READ"
  | "DONATION_FINANCE"
  | "CAMPAIGN_MANAGE"
  | "PROJECT_MANAGE"
  | "VOLUNTEER_MANAGE"
  | "BENEFICIARY_PII"
  | "COMMUNITY_MODERATE"
  | "GRANT_MANAGE"
  | "GOVERNANCE_MANAGE"
  | "IMPACT_VERIFY"
  | "REPORTS_EXPORT";

const CAPABILITY_ROLES: Record<NonprofitCapability, Set<string>> = {
  ORG_SETTINGS: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN"]),
  MEMBERSHIP_ADMIN: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN", "MANAGER", "STAFF", "MODERATOR"]),
  DONOR_READ: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN", "MANAGER", "FINANCE", "FINANCE_OFFICER", "ANALYST"]),
  DONATION_FINANCE: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN", "FINANCE", "FINANCE_OFFICER", "CASHIER"]),
  CAMPAIGN_MANAGE: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN", "MANAGER", "EDITOR", "SOCIAL_MANAGER"]),
  PROJECT_MANAGE: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN", "MANAGER", "PROJECT_MANAGER", "PROGRAM_MANAGER", "STAFF"]),
  VOLUNTEER_MANAGE: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN", "MANAGER", "VOLUNTEER_COORDINATOR", "STAFF"]),
  BENEFICIARY_PII: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN", "CASE_WORKER", "MANAGER"]),
  COMMUNITY_MODERATE: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN", "MODERATOR", "GROUP_LEADER", "MANAGER"]),
  GRANT_MANAGE: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN", "MANAGER", "FINANCE", "FINANCE_OFFICER"]),
  GOVERNANCE_MANAGE: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN"]),
  IMPACT_VERIFY: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN", "MANAGER", "PROGRAM_MANAGER", "ANALYST"]),
  REPORTS_EXPORT: new Set(["ADMIN", "SUPER_ADMIN", "GHUBA_ADMIN", "MANAGER", "FINANCE", "FINANCE_OFFICER", "ANALYST"]),
};

/** Staff permissions that give a capability, whatever the account role. */
const CAPABILITY_PERMISSIONS: Partial<Record<NonprofitCapability, PermissionId[]>> = {
  DONOR_READ: ["finance.view", "finance.transactions", "customers.view"],
  DONATION_FINANCE: ["finance.transactions"],
  GRANT_MANAGE: ["finance.transactions"],
  GOVERNANCE_MANAGE: ["settings.company"],
  BENEFICIARY_PII: ["customers.edit"],
  MEMBERSHIP_ADMIN: ["customers.view", "customers.edit"],
  CAMPAIGN_MANAGE: ["marketing.manage"],
  COMMUNITY_MODERATE: ["services.view", "services.manage"],
  ORG_SETTINGS: ["settings.company"],
  PROJECT_MANAGE: ["services.manage"],
  VOLUNTEER_MANAGE: ["staff.view", "staff.edit", "services.view", "services.manage"],
  IMPACT_VERIFY: ["services.manage"],
  REPORTS_EXPORT: ["finance.view", "reports.finance", "reports.sales"],
};

/**
 * Checks whether an authenticated operator holds a role permitted for the given nonprofit capability.
 */
export function hasNonprofitCapability(
  user: { role?: string | null } | undefined,
  capability: NonprofitCapability,
  /** From the handler context, so staff are judged by their permissions. */
  permissions?: string[],
): boolean {
  if (!user) return false;
  if (permissions && CAPABILITY_PERMISSIONS[capability]?.some((id) => permissions.includes(id))) return true;
  const role = normalizeRole(user.role);
  return CAPABILITY_ROLES[capability].has(role);
}
