import React from "react";
import { getAuthSession } from "@/lib/auth";
import CustomerTravelPortalClient from "./CustomerTravelPortalClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function CustomerTravelPortalPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession().catch(() => null);

  return (
    <CustomerTravelPortalClient
      slug={slug}
      isAuthenticated={Boolean(session?.user)}
      userName={(session?.user as any)?.name || null}
    />
  );
}
