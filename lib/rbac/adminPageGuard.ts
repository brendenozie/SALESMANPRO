import { redirect } from "next/navigation";
import { headers } from "next/headers";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { canAccessCompanyAdmin } from "@/lib/auth/authorization";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";
import { canAccessEducationRoute, canAccessRoute, resolveAuthorizationContext, type AuthorizationContext } from "@/lib/rbac";

/** Roles held by people of a school. A gym's trainers have the teacher's one. */
const EDUCATION_ROLES = new Set([
  "STUDENT", "EDUCATOR", "TEACHER", "TUTOR", "LECTURER", "HEADTEACHER", "HEAD_TEACHER", "PRINCIPAL", "HEAD_OF_SCHOOL",
  "SCHOOL_HEAD", "PARENT", "JUNIOR", "SENIOR", "SOPHOMORE", "FRESHMAN", "SCHOOL_DRIVER",
]);

/** `userId` is the owner. It is not optional, because an owner may have no other tie to the business. */
interface GuardedCompany {
  id: string;
  slug?: string | null;
  userId: string | null;
}

const isEducationRole = (user: any) => EDUCATION_ROLES.has(String(user?.role || "").toUpperCase());

/** Whether the person belongs to this business: its owner, administrators and active staff, or the people of its school. */
async function belongsToCompany(user: any, company: GuardedCompany): Promise<boolean> {
  if (!user?.id) return false;
  const staff = await prisma.staffProfile.findFirst({ where: { userId: user.id, employmentStatus: "ACTIVE" }, select: { companyId: true } }).catch(() => null);
  const related = canAccessCompanyAdmin({
    user: { id: user.id, role: user.role, companyId: user.companyId, emailVerified: user.emailVerified, isActive: user.isActive },
    company: { id: company.id, userId: company.userId },
    staffCompanyId: staff?.companyId,
  } as any);
  if (related) return true;
  if (!isEducationRole(user)) return false;
  if (user.companyId === company.id) return true;
  const mine = { where: { userId: user.id, companyId: company.id }, select: { id: true } };
  const records = await Promise.all([
    prisma.educator.findFirst(mine).catch(() => null),
    prisma.headTeacher.findFirst(mine).catch(() => null),
    prisma.student.findFirst(mine).catch(() => null),
    prisma.parent.findFirst(mine).catch(() => null),
  ]);
  return records.some(Boolean);
}

/**
 * The one rule for who may open an address under /admin/[slug]. The admin layout and every page that loads data use it.
 * Sends anyone else to /unauthorized.
 */
export async function enforceAdminAccess(user: any, company: GuardedCompany, pathname: string, from?: string): Promise<AuthorizationContext> {
  const [related, auth] = await Promise.all([belongsToCompany(user, company), resolveAuthorizationContext(user, company.id)]);
  if (!related) redirect("/unauthorized?reason=forbidden");
  if (!auth.authorized) redirect("/unauthorized?reason=account_inactive");

  // People of a school follow the school's rule. A gym's trainers have a teacher's role, but follow the permissions of their job.
  const isGymStaff = auth.permissionSet.has("fitness.coach") || /^\/admin\/[^/]+\/fitness-/i.test(pathname);
  const decision = isEducationRole(user) && !isGymStaff ? canAccessEducationRoute(String(user.role || ""), pathname) : canAccessRoute(auth, pathname);
  if (!decision.allowed) redirect(`/unauthorized?reason=insufficient_permissions${from ? `&from=${encodeURIComponent(from)}` : ""}`);

  await enforcePageRouteAccess({
    pathname,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
      emailVerified: user.emailVerified,
      isActive: user.isActive,
      hasTenantAccess: user.hasTenantAccess,
      permissions: auth.permissions,
    } as any,
    authoritativeCompanyId: company.id,
    authoritativeCompanySlug: company.slug || undefined,
    companyOwnerId: company.userId,
  });
  return auth;
}

/**
 * Call in an admin page before it loads anything; the layout's own check runs beside the page, not before it.
 * `page` is the page's folder under /admin/[slug]/, such as "orders/[orderId]". `shownAt` lists the other pages that show
 * this one, so that each keeps its own permissions. `node scripts/architecture/admin-page-guard.js` checks every page.
 */
export async function requireAdminPage(company: GuardedCompany, page = "", shownAt: string[] = []): Promise<AuthorizationContext> {
  const user = (await getAuthSession())?.user as any;
  if (shownAt.length) {
    const address = await headers().then((h) => h.get("x-route-pathname") || "", () => "");
    const current = address.replace(/^\/admin\/[^/]+\//, "").replace(/\/+$/, "").toLowerCase();
    page = shownAt.find((p) => p.toLowerCase() === current) || page;
  }
  return enforceAdminAccess(user, company, `/admin/${company.slug || company.id}${page && `/${page}`}`);
}
