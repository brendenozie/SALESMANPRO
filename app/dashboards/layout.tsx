import { getAuthSession } from "@/lib/auth";
import { canAccessDashboard } from "@/lib/auth/authorization";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export default async function DashboardsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAuthSession();
  if (!session || !(session.user as any)?.id) {
    redirect("https://auth.salesmanpro.store/signin?callbackUrl=" + encodeURIComponent("https://salesmanpro.store/dashboards"));
  }

  const user = session.user as any;
  if (user.emailVerified === false) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email || "")}`);
  }

  if (
    !canAccessDashboard({
      role: user.role,
      companyId: user.companyId,
      emailVerified: user.emailVerified,
      isActive: user.isActive,
      hasTenantAccess: user.hasTenantAccess,
    })
  ) {
    redirect("/unauthorized?reason=forbidden");
  }

  let currentPathname = "/dashboards";
  try {
    const h = await headers();
    currentPathname = h.get("x-route-pathname") || currentPathname;
  } catch { }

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
    },
    authoritativeCompanyId: user.companyId || null,
  });

  return <>{children}</>;
}
