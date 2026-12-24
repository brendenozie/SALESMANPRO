import React from "react";
import DonationsClient from "./DonationsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export type Donation = {
  id: string;
  donorId: string;
  donor: {
    id: string;
    name: string | null;
    email: string;
  };
  amount: number;
  currency: string;
  donationDate: string;
  paymentMethod: string | null;
  notes: string | null;
  status: "SUCCESS" | "PENDING" | "FAILED" | "REFUNDED";
  donationType?: string;
  isAnonymous?: boolean;
  receiptNumber?: string | null;
  projectId: string | null;
  project: { id: string; name: string } | null;
  campaignId: string | null;
  campaign: { id: string; name: string } | null;
  transactionId: string | null;
  createdAt: string;
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function DonationsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-red-600">Company not found</div>;
  }
  await requireAdminPage(company, "donations");

  const companyId = company.id;

  const [donations, donors, projects, campaigns] = await Promise.all([
    prisma.donation.findMany({
      where: {
        OR: [{ companyId }, { project: { companyId } }, { donor: { companyId } }],
      },
      include: {
        donor: { include: { user: { select: { id: true, name: true, email: true } } } },
        project: { select: { id: true, name: true } },
        campaign: { select: { id: true, name: true } },
      },
      orderBy: { donationDate: "desc" },
      take: 100,
    }),
    prisma.donor.findMany({
      where: { companyId },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.project.findMany({
      where: { companyId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.campaign.findMany({
      where: { companyId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const donationsData: Donation[] = donations.map((d) => ({
    id: d.id,
    donorId: d.donorId,
    donor: {
      id: d.donor.id,
      name: d.isAnonymous ? "Anonymous Donor" : (d.donorName || d.donor.name || d.donor.user?.name || "Donor"),
      email: d.isAnonymous ? "hidden@anonymous" : (d.donorEmail || d.donor.email || d.donor.user?.email || ""),
    },
    amount: d.amount,
    currency: d.currency,
    donationDate: d.donationDate.toISOString(),
    paymentMethod: d.paymentMethod,
    notes: d.notes,
    status: d.status as Donation["status"],
    donationType: d.donationType,
    isAnonymous: d.isAnonymous,
    receiptNumber: d.receiptNumber,
    projectId: d.projectId,
    project: d.project,
    campaignId: d.campaignId,
    campaign: d.campaign,
    transactionId: d.transactionId,
    createdAt: d.createdAt.toISOString(),
  }));

  const donorsData = donors.map((d) => ({
    id: d.id,
    name: d.name || d.user?.name || "Unnamed Donor",
    email: d.email || d.user?.email || "",
  }));

  return (
    <DonationsClient
      donationsData={donationsData}
      donorsData={donorsData}
      projectsData={projects}
      campaignsData={campaigns}
    />
  );
}
