import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import VisitorsPageClient from "./VisitorsPageClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function VisitorsPage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "property-visitors");

  const companyId = company.id;

  const initialLogs = await prisma.hostelVisitor
    .findMany({
      where: { companyId },
      include: {
        student: { select: { firstName: true, lastName: true } },
        educator: { select: { user: { select: { name: true } } } },
        hostelMember: { select: { consumer: { select: { user: { select: { name: true } } } } } },
      },
      orderBy: { checkIn: "desc" },
      take: 200,
    })
    .catch(() => []);

  return (
    <VisitorsPageClient
      initialLogs={JSON.parse(JSON.stringify(initialLogs))}
      schoolId={companyId}
    />
  );
}
