import React from "react";
import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { MerchantBenefitsDashboard } from "@/components/benefits/MerchantBenefitsDashboard";

export default async function AdminBenefitsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getAuthSession();
  if (!session?.user) {
    redirect(`/signin?callbackUrl=/admin/${slug}/benefits`);
  }

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true, name: true },
  });
  if (!company) {
    redirect("/dashboards");
  }

  const scope = await resolveAuthorizedCompany(session.user as any, company.id);
  if (!scope.authorized) {
    redirect("/unauthorized");
  }

  return <MerchantBenefitsDashboard companyId={company.id} companyName={company.name} />;
}
