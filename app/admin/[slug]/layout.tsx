import React, { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import AdminLayout from "@/components/AdminLayout";
import { StoreContextProvider } from "@/contexts/StoreContext";
import { transformCompanyToStoreForm } from "@/utils/transformPrismaToStoreForm";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { enforceAdminAccess } from "@/lib/rbac/adminPageGuard";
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

  let currentPathname = `/admin/${slug}`;
  try {
    const h = await headers();
    currentPathname = h.get("x-route-pathname") || currentPathname;
  } catch {}

  // Pages that load data make the same check themselves, because Next.js renders them beside this layout.
  const authCtx = await enforceAdminAccess(user, rawCompany, currentPathname, currentPathname);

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
