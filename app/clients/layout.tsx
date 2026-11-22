import { ReactNode } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getAuthSession } from "@/lib/auth";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";

export default async function ClientsRootLayout({ children }: { children: ReactNode }) {
  const session = await getAuthSession();
  const user = session?.user as any;
  if (!user?.id) {
    redirect("/signin?callbackUrl=/clients");
  }

  let currentPathname = "/clients";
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
