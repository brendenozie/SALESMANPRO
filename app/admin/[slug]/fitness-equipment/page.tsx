import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { listEquipment } from "@/server/services/fitnessService";
import EquipmentClient from "./EquipmentClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function FitnessEquipmentPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-zinc-400">Company not found</div>;
  }
  await requireAdminPage(company, "fitness-equipment");

  const [equipment, locations] = await Promise.all([
    listEquipment(company.id),
    prisma.location.findMany({
      where: { companyId: company.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <EquipmentClient
      companyId={company.id}
      initialEquipment={JSON.parse(JSON.stringify(equipment))}
      locations={JSON.parse(JSON.stringify(locations))}
    />
  );
}
