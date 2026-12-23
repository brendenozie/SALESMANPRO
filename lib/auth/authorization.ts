/**
 * Account role (User.role) is not interchangeable with consumer records
 * or tenant membership. Dashboard access requires an explicit operator role
 * or a tenant relationship — never "is logged in" or "has a consumer row".
 */

export const DASHBOARD_ROLES = new Set([
  "ADMIN",
  "SUPER_ADMIN",
  "GHUBA_ADMIN",
  "STAFF",
  "STAFF_MEMBER",
  "CASHIER",
  "MANAGER",
  "AGENT",
  "MODERATOR",
  "EDITORIAL_MANAGER",
  "EDITOR",
  "WRITER",
  "CONTRIBUTOR",
  "SOCIAL_MANAGER",
  "ANALYST",
  "EDUCATOR",
  "TEACHER",
  "TUTOR",
  "LECTURER",
  "HEADTEACHER",
  "PRINCIPAL",
  "HEAD_OF_SCHOOL",
  "SCHOOL_HEAD",
  "SERVICE_PROVIDER",
  "RIDER",
  "FINANCE",
  "FINANCE_OFFICER",
  "CASE_WORKER",
  "VOLUNTEER_COORDINATOR",
  "PROJECT_MANAGER",
  "PROGRAM_MANAGER",
  "GROUP_LEADER",
]);

export const CONSUMER_ACCOUNT_ROLES = new Set(["USER", "CONSUMER"]);

/**
 * Portal-only / non-operator roles that must NEVER pass canAccessDashboard()
 * or /api/admin/* even if they have a companyId or hasTenantAccess flag.
 */
export const NON_OPERATOR_PORTAL_ROLES = new Set([
  "STUDENT",
  "PARENT",
  "PATIENT",
  "JUNIOR",
  "SENIOR",
  "SOPHOMORE",
  "FRESHMAN",
]);

/**
 * Account roles a store's customers, students and patients have. They may be linked to a company
 * without working there, so they get no staff rights unless a staff profile or role says otherwise.
 */
export const CUSTOMER_ROLES = new Set(["USER", "CONSUMER", "CLIENT", ...NON_OPERATOR_PORTAL_ROLES]);

export type AccessUser = {
  id?: string | null;
  role?: string | null;
  companyId?: string | null;
  emailVerified?: boolean | null;
  isActive?: boolean | null;
  status?: string | null;
  hasTenantAccess?: boolean | null;
};

export function normalizeRole(role?: string | null): string {
  return (role || "USER").toUpperCase();
}

export function hasDashboardRole(role?: string | null): boolean {
  return DASHBOARD_ROLES.has(normalizeRole(role));
}

/**
 * Legacy rows may have emailVerified = null. Those accounts keep access.
 * Only explicit `false` blocks protected operator surfaces.
 */
export function isEmailVerifiedForAccess(emailVerified?: boolean | null): boolean {
  return emailVerified !== false;
}

export function isAccountActive(isActive?: boolean | null, status?: string | null): boolean {
  if (isActive === false) return false;
  if (status) {
    const normalized = String(status).toUpperCase();
    if (normalized === "SUSPENDED" || normalized === "INACTIVE") {
      return false;
    }
  }
  return true;
}

export function canAccessDashboard(user: AccessUser | null | undefined): boolean {
  if (!user) return false;
  if (!isAccountActive(user.isActive, user.status)) return false;
  if (!isEmailVerifiedForAccess(user.emailVerified)) return false;
  const role = normalizeRole(user.role);
  if (NON_OPERATOR_PORTAL_ROLES.has(role)) return false;
  if (hasDashboardRole(role)) return true;
  if (user.companyId) return true;
  if (user.hasTenantAccess) return true;
  return false;
}

export function canAccessCompanyAdmin(opts: {
  user: AccessUser;
  company: { id: string; userId?: string | null };
  staffCompanyId?: string | null;
}): boolean {
  const { user, company, staffCompanyId } = opts;
  if (!isAccountActive(user.isActive, user.status)) return false;
  if (!isEmailVerifiedForAccess(user.emailVerified)) return false;
  if (normalizeRole(user.role) === "SUPER_ADMIN") return true;
  if (user.id && company.userId && user.id === company.userId) return true;
  if (user.companyId && user.companyId === company.id) return true;
  if (staffCompanyId && staffCompanyId === company.id) return true;
  return false;
}

export function isConsumerOnlyAccount(user: AccessUser): boolean {
  const role = normalizeRole(user.role);
  if (hasDashboardRole(role)) return false;
  if (user.companyId || user.hasTenantAccess) return false;
  return CONSUMER_ACCOUNT_ROLES.has(role) || role === "USER";
}
