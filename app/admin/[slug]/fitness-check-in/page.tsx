import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { memberWhere } from "@/lib/fitness/members";
import CheckInClient from "./CheckInClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function FitnessCheckInPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-zinc-400">Company not found</div>;
  }
  await requireAdminPage(company, "fitness-check-in");

  const [locations, members, recentCheckIns] = await Promise.all([
    prisma.location.findMany({
      where: { companyId: company.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.consumer.findMany({
      where: memberWhere(company.id),
      select: {
        id: true,
        loginCode: true,
        membershipType: true,
        membershipStatus: true,
        user: { select: { id: true, name: true, email: true, phone: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.gymCheckIn.findMany({
      where: { companyId: company.id },
      include: {
        consumer: {
          select: {
            id: true,
            loginCode: true,
            membershipType: true,
            membershipStatus: true,
            user: { select: { id: true, name: true, email: true, phone: true } },
          },
        },
        location: { select: { id: true, name: true } },
        membership: { include: { plan: { select: { name: true } } } },
      },
      orderBy: { checkInTime: "desc" },
      take: 50,
    }),
  ]);

  return (
    <CheckInClient
      companyId={company.id}
      slug={slug}
      locations={JSON.parse(JSON.stringify(locations))}
      members={JSON.parse(JSON.stringify(members))}
      initialCheckIns={JSON.parse(JSON.stringify(recentCheckIns))}
    />
  );
}
