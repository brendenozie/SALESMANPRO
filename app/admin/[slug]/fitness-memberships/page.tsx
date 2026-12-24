import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { resolveAuthorizationContext } from "@/lib/rbac";
import { fitnessAbilities } from "@/lib/fitness/access";
import { membershipMoney } from "@/lib/fitness/payments";
import { membershipLabel } from "@/lib/fitness/rules";
import MembershipsClient from "./MembershipsClient";
import ComplimentaryAccessPanel from "@/components/admin/ComplimentaryAccessPanel";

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
  await requireAdminPage(company, "fitness-memberships");

  const [auth, plans, memberships, locations] = await Promise.all([
    resolveAuthorizationContext(session?.user as any, company.id),
    prisma.membershipPlan.findMany({ where: { companyId: company.id }, orderBy: { price: "asc" }, take: 200 }),
    prisma.fitnessMembership.findMany({
      where: { companyId: company.id },
      include: { plan: true, consumer: { select: { id: true, loginCode: true, user: { select: { id: true, name: true, email: true, phone: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.location.findMany({ where: { companyId: company.id }, select: { id: true, name: true }, orderBy: { name: "asc" }, take: 200 }),
  ]);
  const can = fitnessAbilities(auth);
  const rows = memberships.map(({ customerUpdates, payments, ...m }) => ({ ...m, status: membershipLabel(m) === "EXPIRED" ? "EXPIRED" : m.status, money: membershipMoney(m) }));

  return (
    <div className="space-y-6">
      <MembershipsClient
        companyId={company.id}
        slug={slug}
        currency={company.currency || "KES"}
        can={can}
        initialPlans={JSON.parse(JSON.stringify(plans))}
        initialMemberships={JSON.parse(JSON.stringify(rows))}
        locations={JSON.parse(JSON.stringify(locations))}
      />
      {can.manage && (
        <div className="px-4 lg:px-8 pb-8">
          <ComplimentaryAccessPanel companyId={company.id} />
        </div>
      )}
    </div>
  );
}
