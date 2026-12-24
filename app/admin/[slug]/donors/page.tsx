import React from "react";
import DonorManagementPage from "./DonorManagementPage";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function DonorsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-red-600">Company not found</div>;
  }
  await requireAdminPage(company, "donors");

  const companyId = company.id;

  const donors = await prisma.donor.findMany({
    where: { companyId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      company: { select: { id: true, name: true } },
      Donation: {
        where: { companyId, status: "SUCCESS" },
        select: { id: true, amount: true, currency: true, donationDate: true },
        orderBy: { donationDate: "desc" },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const donorsData = donors.map((d) => ({
    id: d.id,
    userId: d.userId,
    name: d.name || d.user?.name || null,
    email: d.email || d.user?.email || "",
    phoneNumber: d.phoneNumber,
    donorType: d.donorType,
    isAnonymousPreferred: d.isAnonymousPreferred,
    notes: d.notes,
    companyId: d.companyId,
    totalGiven: d.Donation.reduce((sum, item) => sum + item.amount, 0),
    donationsCount: d.Donation.length,
    createdAt: d.createdAt?.toISOString() || new Date().toISOString(),
  }));

  return <DonorManagementPage initialDonors={donorsData} companyId={companyId} currency={company.currency || "KES"} />;
}
