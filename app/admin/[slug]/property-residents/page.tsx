import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import ResidentsPageClient from "./ResidentsPageClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function ResidentsPage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "property-residents");

  const companyId = company.id;

  const residents = await prisma.hostelAllocation
    .findMany({
      where: {
        status: "ACTIVE",
        hostelMember: { companyId },
        room: { block: { companyId } },
      },
      take: 200,
      include: {
        hostelMember: {
          include: {
            student: { include: { user: { select: { name: true } } } },
            educator: { include: { user: { select: { name: true } } } },
            consumer: { include: { user: { select: { name: true, email: true, phone: true } } } },
          },
        },
        room: { include: { block: { select: { name: true } } } },
      },
    })
    .catch(() => []);

  const initialResidents = residents
    .map((res) => {
      const member = res.hostelMember;
      if (!member) return null;
      return {
        id: member.id,
        allocationId: res.id,
        displayId: member.memberId || member.id.slice(-7).toUpperCase(),
        name: member.student
          ? `${member.student.firstName} ${member.student.lastName}`
          : member.educator?.user?.name || member.consumer?.user?.name || member.consumer?.name || "N/A",
        room: res.room.roomNumber,
        block: res.room.block?.name || null,
        since: res.startDate,
        phone: member.student?.phone || member.educator?.phone || member.consumer?.user?.phone || "No Contact",
        status: "In-House",
      };
    })
    .filter(Boolean);

  return (
    <ResidentsPageClient
      initialResidents={JSON.parse(JSON.stringify(initialResidents))}
      schoolId={companyId}
    />
  );
}
