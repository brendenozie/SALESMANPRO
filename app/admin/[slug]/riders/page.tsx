import React from "react";
import RidersClient, { RiderProfile } from "./RidersClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

export type Agent = {
  id: string;
  name: string;
  email: string;
  phoneNumber: string;
  loginCode?: string;
  totalSales: number;
  totalCommissions: number;
  recentTransaction: {
    amount: number;
    date: string | null;
  };
  recentCommission: {
    amount: number;
    date: string | null;
    status: string;
  };
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function RidersPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-slate-600 dark:text-slate-300">Company not found</div>;
  }
  await requireAdminPage(company, "riders");

  const companyId = company.id;
  let ridersData: RiderProfile[] = [];

  try {
    const salesAgents = await prisma.salesAgent.findMany({
      where: {
        companyId,
        user: { role: "RIDER" },
      },
      take: 200,
      include: {
        user: { select: { id: true, name: true, email: true, image: true } },
        transactions: { orderBy: { date: "desc" }, take: 20 },
        commissions: { orderBy: { createdAt: "desc" }, take: 20 },
      },
    });

    ridersData = salesAgents.map((agent) => ({
      id: agent.id,
      name: agent.user?.name ?? "N/A",
      email: agent.user?.email ?? "N/A",
      phone: agent.phoneNumber ?? "",
      bio: "",
      profileImageUrl: agent.user?.image ?? undefined,
      isActive: agent.isActive,
      vehicleType: [],
      serviceArea: (agent as any).regions ?? [],
      totalDeliveries: agent.transactions.length,
      successfulDeliveries: agent.transactions.length,
      joinedAt: agent.createdAt?.toISOString() ?? new Date().toISOString(),
    }));
  } catch (err: any) {
    console.error("[RidersPage] Error fetching riders:", err?.message);
  }

  return (
    <RidersClient
      params={{
        companyId,
        ridersData,
      }}
    />
  );
}
