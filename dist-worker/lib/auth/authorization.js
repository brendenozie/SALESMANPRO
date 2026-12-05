"use strict";
/**
 * Account role (User.role) is not interchangeable with consumer records
 * or tenant membership. Dashboard access requires an explicit operator role
 * or a tenant relationship — never "is logged in" or "has a consumer row".
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.NON_OPERATOR_PORTAL_ROLES = exports.CONSUMER_ACCOUNT_ROLES = exports.DASHBOARD_ROLES = void 0;
exports.normalizeRole = normalizeRole;
exports.hasDashboardRole = hasDashboardRole;
exports.isEmailVerifiedForAccess = isEmailVerifiedForAccess;
exports.isAccountActive = isAccountActive;
exports.canAccessDashboard = canAccessDashboard;
exports.canAccessCompanyAdmin = canAccessCompanyAdmin;
exports.isConsumerOnlyAccount = isConsumerOnlyAccount;
exports.DASHBOARD_ROLES = new Set([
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
exports.CONSUMER_ACCOUNT_ROLES = new Set(["USER", "CONSUMER"]);
/**
 * Portal-only / non-operator roles that must NEVER pass canAccessDashboard()
 * or /api/admin/* even if they have a companyId or hasTenantAccess flag.
 */
exports.NON_OPERATOR_PORTAL_ROLES = new Set([
    "STUDENT",
    "PARENT",
    "PATIENT",
    "JUNIOR",
    "SENIOR",
    "SOPHOMORE",
    "FRESHMAN",
]);
function normalizeRole(role) {
    return (role || "USER").toUpperCase();
}
function hasDashboardRole(role) {
    return exports.DASHBOARD_ROLES.has(normalizeRole(role));
}
/**
 * Legacy rows may have emailVerified = null. Those accounts keep access.
 * Only explicit `false` blocks protected operator surfaces.
 */
function isEmailVerifiedForAccess(emailVerified) {
    return emailVerified !== false;
}
function isAccountActive(isActive, status) {
    if (isActive === false)
        return false;
    if (status) {
        const normalized = String(status).toUpperCase();
        if (normalized === "SUSPENDED" || normalized === "INACTIVE") {
            return false;
        }
    }
    return true;
}
function canAccessDashboard(user) {
    if (!user)
        return false;
    if (!isAccountActive(user.isActive, user.status))
        return false;
    if (!isEmailVerifiedForAccess(user.emailVerified))
        return false;
    const role = normalizeRole(user.role);
    if (exports.NON_OPERATOR_PORTAL_ROLES.has(role))
        return false;
    if (hasDashboardRole(role))
        return true;
    if (user.companyId)
        return true;
    if (user.hasTenantAccess)
        return true;
    return false;
}
function canAccessCompanyAdmin(opts) {
    const { user, company, staffCompanyId } = opts;
    if (!isAccountActive(user.isActive, user.status))
        return false;
    if (!isEmailVerifiedForAccess(user.emailVerified))
        return false;
    if (normalizeRole(user.role) === "SUPER_ADMIN")
        return true;
    if (user.id && company.userId && user.id === company.userId)
        return true;
    if (user.companyId && user.companyId === company.id)
        return true;
    if (staffCompanyId && staffCompanyId === company.id)
        return true;
    return false;
}
function isConsumerOnlyAccount(user) {
    const role = normalizeRole(user.role);
    if (hasDashboardRole(role))
        return false;
    if (user.companyId || user.hasTenantAccess)
        return false;
    return exports.CONSUMER_ACCOUNT_ROLES.has(role) || role === "USER";
}
