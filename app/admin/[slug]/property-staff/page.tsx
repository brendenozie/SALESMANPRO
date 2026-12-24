import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import HostelStaffClient from "./HostelStaffClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PropertyStaffPage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "property-staff");

  const companyId = company.id;

  const initialMembers = await prisma.hostelStaff
    .findMany({
      where: { companyId },
      include: { user: { select: { image: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    })
    .catch(() => []);

  return (
    <HostelStaffClient
      initialStaff={JSON.parse(JSON.stringify(initialMembers))}
      schoolId={companyId}
    />
  );
}
