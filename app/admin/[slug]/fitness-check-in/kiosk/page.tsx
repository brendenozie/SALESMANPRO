import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import KioskClient from "./KioskClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function FitnessKioskPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || session?.user?.id || "", "page");
  if (!company) return <div className="p-8 text-center text-zinc-400">Company not found</div>;
  await requireAdminPage(company, "fitness-check-in/kiosk");
  const locations = await prisma.location.findMany({ where: { companyId: company.id }, select: { id: true, name: true }, orderBy: { name: "asc" }, take: 200 });
  return <KioskClient companyId={company.id} companyName={company.name} slug={slug} locations={locations} />;
}
