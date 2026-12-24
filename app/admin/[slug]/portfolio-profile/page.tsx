import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import PortfolioProfileClient from "./PortfolioProfileClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PortfolioProfilePage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="p-8 text-center text-slate-600 dark:text-slate-400">
        Company not found
      </div>
    );
  }
  await requireAdminPage(company, "portfolio-profile");

  const profile = await prisma.company.findUnique({
    where: { id: company.id },
    select: {
      id: true,
      name: true,
      slug: true,
      founderName: true,
      founderQuote: true,
      founderImage: true,
      coFounders: true,
      awards: true,
      SEO: { select: { id: true, title: true, description: true, keywords: true } },
    },
  });

  return (
    <PortfolioProfileClient
      companyId={company.id}
      slug={company.slug || slug}
      initialProfile={{
        founderName: profile?.founderName || "",
        founderQuote: profile?.founderQuote || "",
        founderImage: profile?.founderImage || "",
        coFounders: Array.isArray(profile?.coFounders) ? (profile?.coFounders as any[]) : [],
        awards: Array.isArray(profile?.awards) ? (profile?.awards as any[]) : [],
        seo: {
          title: profile?.SEO?.title || "",
          description: profile?.SEO?.description || "",
          keywords: Array.isArray(profile?.SEO?.keywords) ? profile.SEO.keywords : [],
        },
      }}
    />
  );
}
