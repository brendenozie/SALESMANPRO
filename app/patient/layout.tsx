import { ReactNode } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getAuthSession } from "@/lib/auth";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";

const ALLOWED_PATIENT_ROLES = new Set(["PATIENT", "DOCTOR", "ADMIN", "SUPER_ADMIN", "USER"]);

export default async function PatientLayout({ children }: { children: ReactNode }) {
  const session = await getAuthSession();
  const user = session?.user as any;
  if (!user?.id) {
    redirect("/signin?callbackUrl=/patient");
  }
  const role = String(user.role || "USER").toUpperCase();
  if (!ALLOWED_PATIENT_ROLES.has(role)) {
    redirect("/unauthorized?reason=forbidden");
  }

  let currentPathname = "/patient";
  try {
    const h = await headers();
    currentPathname = h.get("x-route-pathname") || currentPathname;
  } catch { }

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
