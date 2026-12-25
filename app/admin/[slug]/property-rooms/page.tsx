import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";
import HostelRoomsClient from "./HostelRoomsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PropertyRoomsPage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "property-rooms");

  const companyId = company.id;

  const [blocksRaw, properties] = await Promise.all([
    prisma.hostelBlock
      .findMany({
        where: { companyId },
        take: 200,
        include: {
          _count: { select: { rooms: true } },
          rooms: {
            select: {
              capacity: true,
              allocations: { where: { status: "ACTIVE" } },
            },
          },
        },
      })
      .catch(() => []),
    prisma.marketplaceListings
      .findMany({
        where: { companyId },
        select: { id: true, name: true, type: true, sellingPrice: true },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
      .catch(() => []),
  ]);

  const blocks = blocksRaw.map((block) => ({
    ...block,
    roomCount: block._count.rooms,
    totalCapacity: block.rooms.reduce((acc, room) => acc + room.capacity, 0),
    totalOccupancy: block.rooms.reduce((acc, room) => acc + room.allocations.length, 0),
  }));

  return (
    <HostelRoomsClient
      initiablocks={JSON.parse(JSON.stringify(blocks))}
      initialProperties={JSON.parse(JSON.stringify(properties))}
      companyId={companyId}
      currency={(company as any).currency || "KES"}
      canManage={hasAnyPermission(await resolveAuthorizationContext(session?.user as any, companyId), ["property.manage"])}
    />
  );
}
