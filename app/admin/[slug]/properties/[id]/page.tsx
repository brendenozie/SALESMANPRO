import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import PropertyWorkspaceClient from "./PropertyWorkspaceClient";

interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

export default async function PropertyWorkspacePage({ params }: PageProps) {
  const { slug, id } = await params;
  if (!slug || !isValidObjectId(id)) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "properties/[id]");

  const property = await prisma.marketplaceListings.findFirst({
    where: { id, companyId: company.id },
  });

  if (!property) {
    notFound();
  }

  const blocks = await prisma.hostelBlock.findMany({
    where: { companyId: company.id, propertyId: property.id },
    include: {
      rooms: {
        include: {
          allocations: { where: { status: "ACTIVE" } },
          maintenanceRequests: { orderBy: { createdAt: "desc" }, take: 20 },
        },
        orderBy: { roomNumber: "asc" },
      },
    },
  });

  const roomIds = blocks.flatMap((b) => b.rooms.map((r) => r.id));

  const [leases, fees, expenses, inspections] = roomIds.length
    ? await Promise.all([
        prisma.propertyLease.findMany({
          where: { companyId: company.id, roomId: { in: roomIds } },
          include: { owner: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
        }),
        prisma.hostelFee.findMany({
          where: { companyId: company.id, roomId: { in: roomIds } },
          include: { room: { select: { roomNumber: true } } },
          orderBy: { dueDate: "desc" },
          take: 100,
        }),
        prisma.propertyExpense.findMany({
          where: {
            companyId: company.id,
            OR: [{ blockId: { in: blocks.map((b) => b.id) } }, { roomId: { in: roomIds } }],
          },
          orderBy: { incurredAt: "desc" },
          take: 100,
        }),
        prisma.propertyInspection.findMany({
          where: { companyId: company.id, roomId: { in: roomIds } },
          orderBy: { scheduledDate: "desc" },
          take: 50,
        }),
      ])
    : [[], [], [], []];

  return (
    <PropertyWorkspaceClient
      slug={slug}
      currency={company.currency || "KES"}
      property={JSON.parse(JSON.stringify(property))}
      blocks={JSON.parse(JSON.stringify(blocks))}
      leases={JSON.parse(JSON.stringify(leases))}
      fees={JSON.parse(JSON.stringify(fees))}
      expenses={JSON.parse(JSON.stringify(expenses))}
      inspections={JSON.parse(JSON.stringify(inspections))}
    />
  );
}
