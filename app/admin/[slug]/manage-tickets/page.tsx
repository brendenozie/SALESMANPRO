import React from "react";
import AdminTicketsClient from "./AdminTicketsClient";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";

interface Props {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export default async function AdminTicketsPage({ params }: Props) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) return <div>Company not found</div>;
  await requireAdminPage(company, "manage-tickets");

  // Newest first, so the event being set up is the one that opens.
  const events = await prisma.event.findMany({
    where: { companyId: company.id },
    select: { id: true, title: true, startDateTime: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return <AdminTicketsClient slug={company.id} events={JSON.parse(JSON.stringify(events))} />;
}
