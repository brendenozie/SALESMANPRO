import React, { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import AdminLayout from "@/components/AdminLayout";
import { StoreContextProvider } from "@/contexts/StoreContext";
import { transformCompanyToStoreForm } from "@/utils/transformPrismaToStoreForm";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { belongsToCompany, EDUCATION_ROLES } from "@/lib/rbac/adminPageGuard";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";
import { canAccessEducationRoute, canAccessRoute, resolveAuthorizationContext } from "@/lib/rbac";
import ImpersonationBanner from "@/components/admin/ImpersonationBanner";

export const dynamic = "force-dynamic";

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

  const isEducationRole = EDUCATION_ROLES.has(String(user.role || "").toUpperCase());
  const related = await belongsToCompany(user, rawCompany);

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
  // A gym's trainers have a teacher's role, but a gym's pages follow the permissions of their job.
  const isGymStaff = authCtx.permissionSet.has("fitness.coach") || /^\/admin\/[^/]+\/fitness-/i.test(currentPathname);
  if (isEducationRole && !isGymStaff) {
    const eduDecision = canAccessEducationRoute(String(user.role || ""), currentPathname);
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
