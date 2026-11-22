import { getAuthSession } from "@/lib/auth";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export default async function StoresLayout({ children }: { children: React.ReactNode }) {
  const session = await getAuthSession();
  if (!session || !(session.user as any)?.id) {
    redirect(
      "https://auth.salesmanpro.store/signin?callbackUrl=" +
      encodeURIComponent("https://salesmanpro.store/stores"),
    );
  }

  const user = session.user as any;

  if (user.emailVerified === false) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email || "")}`);
  }

  if (user.isActive === false) {
    redirect("/unauthorized?reason=forbidden");
  }

  let currentPathname = "/stores";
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

  return (
    <div className="min-h-screen bg-gray-50 bg-gradient-to-b from-gray-100 to-gray-50 dark:bg-gray-900 dark:bg-gradient-to-b dark:from-gray-800 dark:to-gray-900">
      {children}
    </div>
  );
}
