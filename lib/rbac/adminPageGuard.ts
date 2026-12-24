import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { canAccessCompanyAdmin } from "@/lib/auth/authorization";
import { canAccessRoute, resolveAuthorizationContext, type AuthorizationContext } from "@/lib/rbac";

/** Roles held by people of a school. A gym's trainers have the teacher's one. */
export const EDUCATION_ROLES = new Set([
  "STUDENT", "EDUCATOR", "TEACHER", "TUTOR", "LECTURER", "HEADTEACHER", "HEAD_TEACHER", "PRINCIPAL", "HEAD_OF_SCHOOL",
  "SCHOOL_HEAD", "PARENT", "JUNIOR", "SENIOR", "SOPHOMORE", "FRESHMAN", "SCHOOL_DRIVER",
]);

/** Whether the person belongs to this business: its owner, administrators and active staff, or the people of its school. */
export async function belongsToCompany(user: any, company: { id: string; userId?: string | null }): Promise<boolean> {
  if (!user?.id) return false;
  const staff = await prisma.staffProfile.findFirst({ where: { userId: user.id, employmentStatus: "ACTIVE" }, select: { companyId: true } }).catch(() => null);
  const related = canAccessCompanyAdmin({
    user: { id: user.id, role: user.role, companyId: user.companyId, emailVerified: user.emailVerified, isActive: user.isActive },
    company: { id: company.id, userId: company.userId },
    staffCompanyId: staff?.companyId,
  } as any);
  if (related) return true;
  if (!EDUCATION_ROLES.has(String(user.role || "").toUpperCase())) return false;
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
 * Call in an admin page before it loads anything; the layout's own check runs beside the page, not before it.
 * `page` is the path after /admin/[slug]/. Without it, only belonging to the business is checked.
 */
export async function requireAdminPage(company: { id: string; userId?: string | null }, page = ""): Promise<AuthorizationContext> {
  const user = (await getAuthSession())?.user as any;
  const [related, auth] = await Promise.all([belongsToCompany(user, company), resolveAuthorizationContext(user, company.id)]);
  if (!related || !auth.authorized) redirect("/unauthorized?reason=forbidden");
  if (page && !canAccessRoute(auth, `/admin/${company.id}/${page}`).allowed) redirect("/unauthorized?reason=insufficient_permissions");
  return auth;
}
