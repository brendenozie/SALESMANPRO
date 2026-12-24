import React from "react";
import SubscriptionPaymentsClient from "./SubscriptionPaymentsClient";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { mayDecideSubscription } from "@/lib/subscriptions/approval";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export default async function SubscriptionPaymentsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500 font-semibold">Store not found</div>;
  }
  await requireAdminPage(company, "subscriptionpayments");

  let paymentsData: any[] = [];
  try {
    const isSuperAdmin = String((session?.user as any)?.role || "").toUpperCase() === "SUPER_ADMIN";
    const where: any = isSuperAdmin
      ? {}
      : {
          OR: [
            { companyId: company.id },
            { plan: { is: { companyId: company.id } } },
          ],
        };

    const rawSubs = await prisma.subscriptionCompany.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
        company: { select: { id: true, name: true, slug: true } },
        plan: {
          select: {
            id: true,
            name: true,
            companyId: true,
            priceMonthly: true,
            currency: true,
          },
        },
        payments: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { createdAt: "desc" },
    });
    const who = { role: (session?.user as any)?.role, companyId: company.id };
    paymentsData = JSON.parse(
      JSON.stringify(rawSubs.map((s) => ({ ...s, canDecide: mayDecideSubscription(who, s.plan) }))),
    );
  } catch (err: any) {
    console.error("[SubscriptionPaymentsPage] Error:", err.message);
  }

  return <SubscriptionPaymentsClient paymentsData={paymentsData} />;
}
