import React from "react";
import CampaignsClient from "./CampaignsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export type Campaign = {
  id: string;
  name: string;
  description: string | null;
  cause?: string | null;
  currency?: string;
  startDate: string | null;
  endDate: string | null;
  goalAmount: number | null;
  currentAmount: number;
  status: "PLANNED" | "ACTIVE" | "COMPLETED" | "PAUSED" | "CANCELLED";
  createdAt: string;
  updatedAt: string;
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function CampaignsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-red-600">Company not found</div>;
  }
  await requireAdminPage(company, "campaigns");

  const campaigns = await prisma.campaign.findMany({
    where: { companyId: company.id },
    orderBy: { createdAt: "desc" },
  });

  const campaignsData: Campaign[] = campaigns.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    cause: c.cause,
    currency: c.currency,
    startDate: c.startDate ? c.startDate.toISOString() : null,
    endDate: c.endDate ? c.endDate.toISOString() : null,
    goalAmount: c.goalAmount,
    currentAmount: c.currentAmount ?? 0,
    status: c.status as Campaign["status"],
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }));

  return <CampaignsClient campaignsData={campaignsData} />;
}
