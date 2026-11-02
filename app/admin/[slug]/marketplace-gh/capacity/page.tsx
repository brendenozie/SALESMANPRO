import React from "react";
import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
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

  const user = session.user as any;
  const role = (user.role || "").toUpperCase();

  if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
    redirect("/unauthorized?reason=forbidden");
  }

  return <GhubaCapacityAdminClient slug={slug} />;
}

