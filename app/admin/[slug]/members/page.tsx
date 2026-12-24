import React from "react";
import MembersClient from "./MembersClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export type NonprofitMemberRow = {
  id: string;
  membershipNumber: string | null;
  fullName: string;
  email: string;
  phone: string | null;
  category: string;
  region: string | null;
  interests: string[];
  status: string;
  feeAmount: number;
  feePaid: boolean;
  joinedAt: string | null;
  createdAt: string;
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function MembersPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-red-600">Company not found</div>;
  }
  await requireAdminPage(company, "members");

  const members = await prisma.nonprofitMember.findMany({
    where: { companyId: company.id },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const initialMembers: NonprofitMemberRow[] = members.map((m) => ({
    id: m.id,
    membershipNumber: m.membershipNumber,
    fullName: m.fullName,
    email: m.email,
    phone: m.phone,
    category: m.category,
    region: m.region,
    interests: m.interests,
    status: m.status,
    feeAmount: m.feeAmount,
    feePaid: m.feePaid,
    joinedAt: m.joinedAt ? m.joinedAt.toISOString() : null,
    createdAt: m.createdAt.toISOString(),
  }));

  return <MembersClient initialMembers={initialMembers} currency={company.currency || "KES"} />;
}
