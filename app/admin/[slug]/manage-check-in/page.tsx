import React from "react";
import AdminCheckinClient from "./AdminCheckinClient";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";

interface Props {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export default async function AdminCheckinPage({ params }: Props) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) return <div>Company not found</div>;
  await requireAdminPage(company, "manage-check-in");

  // What is on now or next comes first. Finished events stay for a week, to settle questions afterwards.
  const events = await prisma.event.findMany({
    where: {
      companyId: company.id,
      eventStatus: { in: ["SCHEDULED", "POSTPONED", "COMPLETED"] },
      startDateTime: { gte: new Date(Date.now() - 7 * 86400_000) },
    },
    select: { id: true, title: true, startDateTime: true },
    orderBy: { startDateTime: "asc" },
    take: 200,
  });

  return <AdminCheckinClient adminSlug={company.id} initialEvents={JSON.parse(JSON.stringify(events))} />;
}
