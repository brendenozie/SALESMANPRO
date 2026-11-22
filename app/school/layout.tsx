import { ReactNode } from "react";
import { headers } from "next/headers";
import { getAuthSession } from "@/lib/auth";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";

export const dynamic = "force-dynamic";

export default async function SchoolPortalRootLayout({ children }: { children: ReactNode }) {
  const session = await getAuthSession().catch(() => null);
  const user = session?.user as any;

  let currentPathname = "/school";
  try {
    const h = await headers();
    currentPathname = h.get("x-route-pathname") || currentPathname;
  } catch {}

  await enforcePageRouteAccess({
    pathname: currentPathname,
    user: user?.id
      ? {
          id: user.id,
          email: user.email,
          role: user.role,
          companyId: user.companyId,
          emailVerified: user.emailVerified,
          isActive: user.isActive,
        }
      : null,
    authoritativeCompanyId: user?.companyId || null,
  });

  return <>{children}</>;
}
