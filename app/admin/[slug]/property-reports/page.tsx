import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { startOfDay, subDays } from "date-fns";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import HostelReportsClient from "./HostelReportsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PropertyReportsPage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "property-reports");

  const companyId = company.id;
  const currency = company.currency || "KES";

  const [totalBeds, activeAllocations, resolvedTickets, visitorCount, fees, blocks, onDutyStaff] =
    await Promise.all([
      prisma.hostelRoom.aggregate({
        where: { block: { companyId } },
        _sum: { capacity: true },
      }),
      prisma.hostelAllocation.count({
        where: { status: "ACTIVE", room: { block: { companyId } } },
      }),
      prisma.hostelMaintenanceRequest.findMany({
        where: {
          room: { block: { companyId } },
          status: "COMPLETED",
          resolvedDate: { not: null },
        },
        select: { createdAt: true, resolvedDate: true },
        take: 1000,
      }),
      prisma.hostelVisitor.count({
        where: { companyId, checkIn: { gte: subDays(startOfDay(new Date()), 7) } },
      }),
      prisma.hostelFee.aggregate({
        where: { companyId },
        _sum: { totalAmount: true, amountPaid: true },
      }),
      prisma.hostelBlock.findMany({
        where: { companyId },
        include: {
          rooms: {
            include: { allocations: { where: { status: "ACTIVE" } } },
          },
        },
      }),
      prisma.hostelStaff.count({
        where: { companyId, isOnDuty: true },
      }),
    ]);

  const totalCapacity = totalBeds._sum.capacity || 0;
  const occupancyRate = totalCapacity > 0 ? ((activeAllocations / totalCapacity) * 100).toFixed(1) : "0";

  const totalRepairTime = resolvedTickets.reduce((acc, ticket) => {
    if (!ticket.resolvedDate) return acc;
    return acc + (ticket.resolvedDate.getTime() - ticket.createdAt.getTime());
  }, 0);
  const mttr =
    resolvedTickets.length > 0 ? (totalRepairTime / resolvedTickets.length / 3600000).toFixed(1) : "0";

  const collectedRevenue = fees._sum.amountPaid || 0;
  const invoicedRevenue = fees._sum.totalAmount || 0;
  const outstandingBalance = Math.max(invoicedRevenue - collectedRevenue, 0);

  const colors = ["bg-indigo-500", "bg-violet-500", "bg-fuchsia-500", "bg-slate-700"];
  const wingData = blocks.map((block, index) => {
    const blockCapacity = block.rooms.reduce((acc, r) => acc + r.capacity, 0);
    const blockOccupancy = block.rooms.reduce((acc, r) => acc + r.allocations.length, 0);
    const percentage = blockCapacity > 0 ? Math.round((blockOccupancy / blockCapacity) * 100) : 0;
    return {
      label: block.name,
      val: percentage,
      color: colors[index % colors.length],
    };
  });

  const initialData = {
    occupancy: `${occupancyRate}%`,
    revenue: `${currency} ${collectedRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
    invoicedRevenue,
    collectedRevenue,
    outstandingBalance,
    currency,
    mttr: `${mttr} hrs`,
    visitors: visitorCount,
    activeStaff: onDutyStaff,
    wingData,
  };

  return <HostelReportsClient schoolId={companyId} initialData={initialData} />;
}
