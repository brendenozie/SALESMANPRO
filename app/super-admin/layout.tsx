import React from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getAuthSession } from "@/lib/auth";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";
import { evaluateGlobalStorageRole } from "@/lib/auth/cloudStorageAuth";
import prisma from "@/server/db/prismadb";
import { SuperAdminShell } from "./SuperAdminShell";

export const metadata = {
  title: "Super Admin Console | SalesmanPro",
  description: "Root administrative command center for SalesmanPro platform operations.",
};

const SUPER_ADMIN_ONLY_PREFIXES = [
  "/super-admin/system",
  "/super-admin/observability",
  "/super-admin/integrations",
  "/super-admin/etims",
  "/super-admin/ai",
  "/super-admin/ai-workforce",
  "/super-admin/email",
  "/super-admin/email-management",
  "/super-admin/mascot",
];

export default async function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAuthSession();

  if (!session || !(session.user as any)?.id) {
    redirect("/signin?callbackUrl=/super-admin");
  }

  const user = session.user as any;
  let role = (user.role || "").toUpperCase();

  let isAuthorizedRootOrGhuba = role === "SUPER_ADMIN" || role === "GHUBA_ADMIN";
  if (!isAuthorizedRootOrGhuba) {
    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, role: true, isActive: true },
    });
    if (dbUser) {
      const effectiveRole = await evaluateGlobalStorageRole(dbUser);
      if (effectiveRole === "SUPER_ADMIN" || effectiveRole === "GHUBA_ADMIN") {
        isAuthorizedRootOrGhuba = true;
        role = effectiveRole;
      }
    }
  }

  if (!isAuthorizedRootOrGhuba) {
    redirect("/unauthorized?reason=super_admin_required");
  }

  let currentPathname = "/super-admin";
  try {
    const h = await headers();
    currentPathname = h.get("x-route-pathname") || currentPathname;
  } catch {
    // Fallback to /super-admin when headers are unavailable
  }

  const isSuperAdminOnlyRoute = SUPER_ADMIN_ONLY_PREFIXES.some(
    (prefix) => currentPathname === prefix || currentPathname.startsWith(`${prefix}/`),
  );

  if (isSuperAdminOnlyRoute && role !== "SUPER_ADMIN") {
    redirect("/unauthorized?reason=super_admin_required");
  }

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

  return (
    <SuperAdminShell
      user={{
        name: user.name ?? null,
        email: user.email ?? null,
        role,
      }}
      restrictedPrefixes={SUPER_ADMIN_ONLY_PREFIXES}
    >
      {children}
    </SuperAdminShell>
  );
}
