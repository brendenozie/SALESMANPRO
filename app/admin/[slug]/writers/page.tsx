import React from "react";
import WritersClient from "./WritersClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { listWriters } from "@/lib/blog/writers";

export type UserForWriter = {
  id: string;
  name: string | null;
  email: string;
};

export type CompanyForWriter = {
  id: string;
  name: string;
};

export type Writer = {
  id: string;
  userId: string;
  user: UserForWriter;
  companyId: string;
  company: CompanyForWriter;
  phone: string | null;
  bio: string | null;
  address: string | null;
  profilePicture: string | null;
  loginCode: string;
  totalArticles: number;
  articlesThisMonth: number;
  lastArticleDate: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

interface PageProps {
  params: Promise<{
    slug: string;
  }>;
}

export default async function WritersPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || (session?.user as any)?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-gray-500">Company not found</div>;
  }
  await requireAdminPage(company, "writers");

  const companyId = company.id;

  const writersData = JSON.parse(JSON.stringify(await listWriters(companyId))) as Writer[];

  return <WritersClient writersData={writersData} companyId={companyId} />;
}
