import React from "react";
import BlogsClient from "./BlogsClient";
import { findCompanyCached } from "@/lib/company-fetcher";
import { notFound } from "next/navigation";
import { queryPublicBlogs } from "@/lib/blog/contentService";
import prisma from "@/server/db/prismadb";
import { SEOService } from "@/lib/seo/seo-service";
import { headers } from "next/headers";
import type { Metadata } from "next";

export type BlogItem = {
  id: string;
  companyId: string;
  title: string;
  slug: string;
  excerpt: string | null;
  coverImage: string | null;
  categories: string[];
  category: string | null;
  subCategory: string | null;
  tags: string[];
  author: { name: string; profileImage?: string } | null;
  status: string;
  publishedAt: string | null;
  views: number;
  likes: number;
  createdAt: string;
  updatedAt: string;
  seo?: {
    id: string;
    title?: string;
    description?: string;
    keywords: string[];
  };
};

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) return { title: "Blog" };

  let requestHost: string | undefined;
  try {
    const h = await headers();
    requestHost = h.get("x-requested-host") || h.get("host") || undefined;
  } catch {}

  const seoRes = SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "COLLECTION",
    currentPath: "/blog/listings",
    requestHost,
    tenant: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      domain: company.domain,
      logoUrl: company.logoUrl || company.logo,
    },
    entity: {
      name: `${company.name} Blog & Articles`,
      description: `Read the latest articles, guides, and updates from ${company.name}.`,
    },
  });

  return seoRes.metadata;
}

export default async function BlogsPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const resolvedSearchParams = await searchParams;

  const baseCompany = await findCompanyCached(slug, "lean");
  if (!baseCompany) notFound();

  const page = typeof resolvedSearchParams.page === "string" ? parseInt(resolvedSearchParams.page, 10) || 1 : 1;
  const category = typeof resolvedSearchParams.category === "string" ? resolvedSearchParams.category : null;
  const tag = typeof resolvedSearchParams.tag === "string" ? resolvedSearchParams.tag : null;
  const search = typeof resolvedSearchParams.q === "string" ? resolvedSearchParams.q : null;
  const limit = 10;

  const { blogs, meta } = await queryPublicBlogs({
    companyId: baseCompany.id,
    page,
    limit,
    category,
    tag,
    search,
  });

  const blogIds = blogs.map((b: any) => b.id);
  const [metricRows, categoryRows] = await Promise.all([
    blogIds.length > 0
      ? prisma.blogDailyMetric
          .groupBy({
            by: ["blogId"],
            where: { companyId: baseCompany.id, blogId: { in: blogIds } },
            _sum: { views: true },
          })
          .catch(() => [])
      : Promise.resolve([]),
    prisma.blog
      .findMany({
        where: { companyId: baseCompany.id, status: "PUBLISHED", isDeleted: false },
        select: { categories: true },
        take: 200,
      })
      .catch(() => []),
  ]);

  const viewsMap = new Map<string, number>();
  for (const row of metricRows as any[]) {
    viewsMap.set(row.blogId, row._sum?.views || 0);
  }
  const distinctCategories = Array.from(
    new Set(
      (categoryRows as any[]).flatMap((r) => (Array.isArray(r.categories) ? r.categories : [])).filter(Boolean)
    )
  ).slice(0, 20);

  const blogsData: BlogItem[] = blogs.map((b: any) => ({
    id: b.id,
    companyId: b.companyId,
    title: b.title,
    slug: b.slug,
    excerpt: b.excerpt,
    coverImage: b.coverImage,
    categories: b.categories || [],
    category: b.category,
    subCategory: b.subCategory,
    tags: b.tags || [],
    author: b.author
      ? { name: b.author.name || b.authorName || "Editorial Team", profileImage: b.author.image || undefined }
      : b.authorName
      ? { name: b.authorName }
      : null,
    status: b.status,
    publishedAt: b.publishedAt ? new Date(b.publishedAt).toISOString() : null,
    views: viewsMap.get(b.id) || 0,
    likes: b._count?.reactions || 0,
    createdAt: b.createdAt ? new Date(b.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: b.updatedAt ? new Date(b.updatedAt).toISOString() : new Date().toISOString(),
    seo: b.seo || undefined,
  }));

  return (
    <BlogsClient
      companyId={baseCompany.id}
      blogs={blogsData}
      categoriesData={distinctCategories}
      initialSearch={search || ""}
      initialCategory={category || ""}
      initialTag={tag || ""}
      totalItems={meta.totalItems}
      totalPages={meta.totalPages}
      currentPage={meta.currentPage}
      perPage={meta.perPage}
    />
  );
}
