import React from "react";
import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import RouteAccessControlCenter from "./components/RouteAccessControlCenter";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Route & Feature Access Management | Super Admin | SalesmanPro",
  description:
    "Centralized control center for application routes, capability feature flags, tenant testing whitelists, and server-side policy auditing.",
};

export default async function RouteAccessManagementPage() {
  const session = await getAuthSession();
  const sessionUser = session?.user as any;

  if (!sessionUser?.id) {
    redirect("/signin?callbackUrl=/super-admin/system/route-access");
  }

  const dbUser = await prisma.user
    .findUnique({
      where: { id: sessionUser.id },
      select: { id: true, role: true, isActive: true, deletedAt: true },
    })
    .catch(() => null);

  if (!dbUser || dbUser.deletedAt || dbUser.isActive === false || dbUser.role !== "SUPER_ADMIN") {
    redirect("/unauthorized?reason=super_admin_required");
  }

  return <RouteAccessControlCenter />;
}
