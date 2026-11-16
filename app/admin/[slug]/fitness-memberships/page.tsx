import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import MembershipsClient from "./MembershipsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function FitnessMembershipsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-zinc-400">Company not found</div>;
  }

  const [plans, memberships, members, locations] = await Promise.all([
    prisma.membershipPlan.findMany({
      where: { companyId: company.id },
      orderBy: { price: "asc" },
    }),
    prisma.fitnessMembership.findMany({
      where: { companyId: company.id },
      include: {
        plan: true,
        consumer: {
          select: {
            id: true,
            loginCode: true,
            user: { select: { id: true, name: true, email: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.consumer.findMany({
      where: { companyId: company.id },
      select: {
        id: true,
        loginCode: true,
        user: { select: { id: true, name: true, email: true, phone: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.location.findMany({
      where: { companyId: company.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <MembershipsClient
      companyId={company.id}
      slug={slug}
      initialPlans={JSON.parse(JSON.stringify(plans))}
      initialMemberships={JSON.parse(JSON.stringify(memberships))}
      members={JSON.parse(JSON.stringify(members))}
      locations={JSON.parse(JSON.stringify(locations))}
    />
  );
}
