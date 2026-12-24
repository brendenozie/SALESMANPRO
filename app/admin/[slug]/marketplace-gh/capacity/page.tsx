import React from "react";
import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { requirePlatformStaff } from "@/lib/auth/platformStaff";
import GhubaCapacityAdminClient from "./GhubaCapacityAdminClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function GhubaCapacityAdminPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  if (!session?.user?.id) {
    redirect(
      "https://auth.salesmanpro.store/signin?callbackUrl=" +
        encodeURIComponent(`https://salesmanpro.store/admin/${slug}/marketplace-gh/capacity`)
    );
  }

  await requirePlatformStaff(session.user as any);

  return <GhubaCapacityAdminClient slug={slug} />;
}

