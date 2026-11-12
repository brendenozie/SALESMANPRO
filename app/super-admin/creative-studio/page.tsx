import React from "react";
import { getAuthSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { evaluateGlobalStorageRole } from "@/lib/auth/cloudStorageAuth";
import SuperAdminCreativeStudioClient from "./SuperAdminCreativeStudioClient";

export const metadata = {
  title: "AI Creative Studio & Marketing Review | Super Admin",
  description: "Executive portal to review, approve, benchmark, and audit all promotional videos, reels, and creative campaigns for SalesmanPro, Ghuba, and Tulivu Apps.",
};

export default async function SuperAdminCreativeStudioPage() {
  const session = await getAuthSession();

  if (!session?.user?.id) {
    redirect("/signin?callbackUrl=/super-admin/creative-studio");
  }

  const user = session.user as any;
  const role = (user.role || "").toUpperCase();

  let isAuthorized = role === "SUPER_ADMIN" || role === "GHUBA_ADMIN";
  if (!isAuthorized) {
    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, role: true, isActive: true },
    });
    if (dbUser) {
      const effectiveRole = await evaluateGlobalStorageRole(dbUser);
      if (effectiveRole === "SUPER_ADMIN" || effectiveRole === "GHUBA_ADMIN") {
        isAuthorized = true;
      }
    }
  }

  if (!isAuthorized) {
    redirect("/unauthorized?reason=super_admin_required");
  }

  return (
    <div className="space-y-6">
      <SuperAdminCreativeStudioClient currentUser={user} />
    </div>
  );
}

