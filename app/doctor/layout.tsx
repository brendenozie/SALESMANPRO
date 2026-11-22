import { ReactNode } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getAuthSession } from "@/lib/auth";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";

const ALLOWED_DOCTOR_ROLES = new Set(["DOCTOR", "ADMIN", "SUPER_ADMIN"]);

export default async function DoctorLayout({ children }: { children: ReactNode }) {
  const session = await getAuthSession();
  const user = session?.user as any;
  if (!user?.id) {
    redirect("/signin?callbackUrl=/doctor");
  }
  const role = String(user.role || "USER").toUpperCase();
  if (!ALLOWED_DOCTOR_ROLES.has(role)) {
    redirect("/unauthorized?reason=forbidden");
  }

  let currentPathname = "/doctor";
  try {
    const h = await headers();
    currentPathname = h.get("x-route-pathname") || currentPathname;
  } catch {}

  await enforcePageRouteAccess({
    pathname: currentPathname,
    user: {
      id: user.id,
      email: user.email,
      role,
      companyId: user.companyId,
      emailVerified: user.emailVerified,
      isActive: user.isActive,
    },
    authoritativeCompanyId: user.companyId || null,
  });

  return <>{children}</>;
}
