import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { findCompanyCached } from "@/lib/company-fetcher";
import { notFound } from "next/navigation";
import React from "react";
import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { evaluateGlobalStorageRole } from "@/lib/auth/cloudStorageAuth";
import CloudAssetManagerConsole from "@/components/admin/cloud-storage/CloudAssetManagerConsole";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function GhubaAdminCloudStoragePage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const user = session?.user as any;

  if (!user?.id) {
    redirect(`/signin?callbackUrl=/admin/${slug}/marketplace-gh/cloud-storage`);
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "marketplace-gh/cloud-storage");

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

  return (
    <div className="p-4 sm:p-6 md:p-8">
      <CloudAssetManagerConsole initialRole={effectiveRole} />
    </div>
  );
}

