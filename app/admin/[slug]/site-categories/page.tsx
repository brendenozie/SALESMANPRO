import React from "react";
import SiteCategoriesClient from "./SiteCategoriesClient";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export default async function SiteCategoriesPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="p-8 text-center text-slate-500 font-semibold">
        Store not found.
      </div>
    );
  }
  await requireAdminPage(company, "site-categories");

  let categories: any[] = [];
  try {
    categories = await prisma.companyCategory.findMany({
      include: {
        variants: {
          orderBy: { createdAt: "asc" },
        },
        _count: {
          select: {
            companies: true,
            variants: true,
          },
        },
      },
      orderBy: { name: "asc" },
    });
  } catch (err: any) {
    console.error("[SiteCategoriesPage] Error loading site categories:", err);
  }

  // Serialize dates to avoid Next.js serialization warnings
  const serialized = JSON.parse(JSON.stringify(categories));

  return (
    <SiteCategoriesClient
      initialData={serialized}
      slug={slug}
      isSuperAdmin={session?.user?.role === "SUPER_ADMIN" || session?.user?.role === "ADMIN"}
    />
  );
}
