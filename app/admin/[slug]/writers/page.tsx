import React from "react";
import WritersClient from "./WritersClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";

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

  const companyId = company.id;

  const rawWriters = await prisma.writer.findMany({
    where: { companyId },
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { id: true, name: true, email: true } },
      company: { select: { id: true, name: true } },
    },
  });

  const writersData: Writer[] = rawWriters.map((writer: any) => ({
    id: writer.id,
    userId: writer.userId,
    companyId: writer.companyId,
    phone: writer.phone || null,
    bio: writer.bio || null,
    address: writer.address || null,
    profilePicture: writer.profilePicture || null,
    totalArticles: writer.totalArticles || 0,
    articlesThisMonth: writer.articlesThisMonth || 0,
    lastArticleDate: writer.lastArticleDate
      ? new Date(writer.lastArticleDate).toISOString()
      : null,
    status: writer.status || "Active",
    loginCode: writer.loginCode || "N/A",
    createdAt: writer.createdAt
      ? new Date(writer.createdAt).toISOString()
      : new Date().toISOString(),
    updatedAt: writer.updatedAt
      ? new Date(writer.updatedAt).toISOString()
      : new Date().toISOString(),
    user: writer.user || { id: "", name: null, email: "N/A" },
    company: writer.company || { id: companyId, name: company.name || "N/A" },
  }));

  return <WritersClient writersData={writersData} companyId={companyId} />;
}
