import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { findCompanyCached } from "@/lib/company-fetcher";
import { notFound } from "next/navigation";
import React from "react";
import { getAuthSession } from "@/lib/auth";
import { requirePlatformStaff } from "@/lib/auth/platformStaff";
import CompaniesClient from "./CompaniesClient";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

export default async function CompanyManagementPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "companies-full-site");
  // Every company on the platform. Its APIs are for the same people.
  await requirePlatformStaff((await getAuthSession())?.user as any);

  let companies: any[] = [];

  try {
    const rawCompanies = await prisma.company.findMany({
      include: {
        _count: {
          select: {
            User: true, // Total members/users
            Product: true,
            subscriptionCompanies: true,
          },
        },
        subscriptionCompanies: {
          take: 1,
          orderBy: { createdAt: "desc" },
          select: { status: true, renewalDate: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // Clean serialization for Next.js Server-to-Client hydration
    companies = JSON.parse(JSON.stringify(rawCompanies));
  } catch (err) {
    console.error("Direct Prisma query error in CompanyManagementPage:", err);
  }

  return <CompaniesClient initialCompanies={companies} />;
}