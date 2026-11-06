import React from "react";
import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { evaluateGlobalStorageRole } from "@/lib/auth/cloudStorageAuth";
import CloudAssetManagerConsole from "@/components/admin/cloud-storage/CloudAssetManagerConsole";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Cloud Asset Manager (AWS S3) | SalesmanPro & Ghuba Admin",
  description:
    "Centralized AWS S3 File, Media, Reference & Storage Health Management Console for SUPER_ADMIN and GHUBA_ADMIN.",
};

export default async function SuperAdminCloudStoragePage() {
  const session = await getAuthSession();
  const user = session?.user as any;

  if (!user?.id) {
    redirect("/signin?callbackUrl=/super-admin/cloud-storage");
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, email: true, role: true, isActive: true },
  });

  if (!dbUser || dbUser.isActive === false) {
    redirect("/unauthorized?reason=account_inactive");
  }

  const effectiveRole = await evaluateGlobalStorageRole(dbUser);

  if (!effectiveRole) {
    redirect("/unauthorized?reason=cloud_storage_admin_required");
  }

  return <CloudAssetManagerConsole initialRole={effectiveRole} />;
}

