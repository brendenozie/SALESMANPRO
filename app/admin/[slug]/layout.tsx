import React, { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import AdminLayout from "@/components/AdminLayout";
import { StoreContextProvider } from "@/contexts/StoreContext";
import { transformCompanyToStoreForm } from "@/utils/transformPrismaToStoreForm";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { canAccessCompanyAdmin } from "@/lib/auth/authorization";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";
import { canAccessEducationRoute, canAccessRoute, resolveAuthorizationContext } from "@/lib/rbac";
import prisma from "@/server/db/prismadb";
import ImpersonationBanner from "@/components/admin/ImpersonationBanner";

export const dynamic = "force-dynamic";

const EDUCATION_ROLES = new Set([
  "STUDENT",
  "EDUCATOR",
  "TEACHER",
  "TUTOR",
  "LECTURER",
  "HEADTEACHER",
  "HEAD_TEACHER",
  "PRINCIPAL",
  "HEAD_OF_SCHOOL",
  "SCHOOL_HEAD",
  "PARENT",
  "JUNIOR",
  "SENIOR",
  "SOPHOMORE",
  "FRESHMAN",
  "SCHOOL_DRIVER",
]);

interface Props {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}

export default async function AdminStoreLayout({ params, children }: Props) {
  const { slug } = await params;
  const session = await getAuthSession();
  const user = session?.user as any;

  if (!user?.id) {
    redirect(
      "https://auth.salesmanpro.store/signin?callbackUrl=" +
        encodeURIComponent(`https://salesmanpro.store/admin/${slug}`),
    );
  }

  if (user.emailVerified === false) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email || "")}`);
  }

  const identifier = slug || user.id;
  const rawCompany = await findCompanyCached(identifier, "page");

  if (!rawCompany) {
    notFound();
  }

  // Normalize ObjectId URLs (e.g. /admin/69d15c062f1867c810687ab7) to canonical company slug
  if (rawCompany.slug && /^[0-9a-fA-F]{24}$/.test(slug) && slug !== rawCompany.slug) {
    redirect(`/admin/${rawCompany.slug}`);
  }

  const staff = await prisma.staffProfile
    .findFirst({
      where: { userId: user.id, employmentStatus: "ACTIVE" },
      select: { companyId: true },
    })
    .catch(() => null);

  const userRoleUpper = String(user.role || "").toUpperCase();
  const isEducationRole = EDUCATION_ROLES.has(userRoleUpper);

  let isEducationAuthorized = false;
  if (isEducationRole) {
    if (user.companyId === rawCompany.id) {
      isEducationAuthorized = true;
    } else {
      const [educator, headTeacher, student, parent] = await Promise.all([
        prisma.educator
          .findFirst({
            where: { userId: user.id, companyId: rawCompany.id },
            select: { id: true },
          })
          .catch(() => null),
        prisma.headTeacher
          .findFirst({
            where: { userId: user.id, companyId: rawCompany.id },
            select: { id: true },
          })
          .catch(() => null),
        prisma.student
          .findFirst({
            where: { userId: user.id, companyId: rawCompany.id },
            select: { id: true },
          })
          .catch(() => null),
        prisma.parent
          .findFirst({
            where: { userId: user.id, companyId: rawCompany.id },
            select: { id: true },
          })
          .catch(() => null),
      ]);
      if (educator || headTeacher || student || parent) {
        isEducationAuthorized = true;
      }
    }
  }

  const related =
    canAccessCompanyAdmin({
      user: {
        id: user.id,
        role: user.role,
        companyId: user.companyId,
        emailVerified: user.emailVerified,
        isActive: user.isActive,
      },
      company: { id: rawCompany.id, userId: rawCompany.userId },
      staffCompanyId: staff?.companyId,
    }) || isEducationAuthorized;

  if (!related) {
    redirect("/unauthorized?reason=forbidden");
  }

  let currentPathname = `/admin/${slug}`;
  try {
    const h = await headers();
    currentPathname = h.get("x-route-pathname") || currentPathname;
  } catch {}

  // Resolve live centralized RBAC context (verifies active user, status, authVersion & active staff)
  const authCtx = await resolveAuthorizationContext(user, rawCompany.id);
  if (!authCtx.authorized) {
    redirect("/unauthorized?reason=account_inactive");
  }

  // Server-side direct URL route protection for both Education and Non-Education roles
  if (isEducationRole) {
    const eduDecision = canAccessEducationRoute(userRoleUpper, currentPathname);
    if (!eduDecision.allowed) {
      redirect(`/unauthorized?reason=insufficient_permissions&from=${encodeURIComponent(currentPathname)}`);
    }
  } else {
    const routeDecision = canAccessRoute(authCtx, currentPathname);
    if (!routeDecision.allowed) {
      redirect(`/unauthorized?reason=insufficient_permissions&from=${encodeURIComponent(currentPathname)}`);
    }
  }

  await enforcePageRouteAccess({
    pathname: currentPathname,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
      emailVerified: user.emailVerified,
      isActive: user.isActive,
      hasTenantAccess: user.hasTenantAccess,
      permissions: authCtx.permissions,
    } as any,
    authoritativeCompanyId: rawCompany.id,
    authoritativeCompanySlug: rawCompany.slug,
    companyOwnerId: rawCompany.userId,
  });

  const storeFormData = transformCompanyToStoreForm(rawCompany);
  const serializedStoreForm = JSON.parse(JSON.stringify(storeFormData));
  const userRole = String(user.role || "USER").toUpperCase();

  return (
    <StoreContextProvider
      initialStore={serializedStoreForm}
      userRole={userRole}
      userId={user.id}
      rbac={{
        permissions: authCtx.permissions,
        isCompanyOwner: authCtx.isCompanyOwner,
        isSuperAdmin: authCtx.isSuperAdmin,
        isStaff: authCtx.isStaff,
        roleName: authCtx.roleName,
        accessScope: authCtx.accessScope,
        assignedLocationIds: authCtx.assignedLocationIds,
      }}
    >
      <ImpersonationBanner />
      <AdminLayout params={Promise.resolve({ slug })}>{children}</AdminLayout>
    </StoreContextProvider>
  );
}
