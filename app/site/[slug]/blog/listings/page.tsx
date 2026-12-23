import React from "react";
import BlogsClient from "./BlogsClient";
import { findCompanyCached } from "@/lib/company-fetcher";
import { notFound } from "next/navigation";
import { getArticleTotals, listPublicCategories, queryPublicBlogs } from "@/lib/blog/contentService";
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
    pageType: "BLOG",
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
  const author = typeof resolvedSearchParams.author === "string" ? resolvedSearchParams.author.slice(0, 120) : null;
  const search = typeof resolvedSearchParams.q === "string" ? resolvedSearchParams.q.slice(0, 200) : null;
  const limit = 10;

  const { blogs, meta } = await queryPublicBlogs({
    companyId: baseCompany.id,
    page,
    limit,
    category,
    tag,
    author,
    search,
  });

  const [totals, categories] = await Promise.all([
    getArticleTotals(baseCompany.id, blogs.map((b) => b.id)),
    listPublicCategories(baseCompany.id),
  ]);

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
    author: { name: b.authorName || b.author?.name || "Editorial Team", profileImage: b.author?.image || undefined },
    status: b.status,
    publishedAt: b.publishedAt ? new Date(b.publishedAt).toISOString() : null,
    views: totals.get(b.id)?.views || 0,
    likes: totals.get(b.id)?.likes || 0,
    createdAt: b.createdAt ? new Date(b.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: b.updatedAt ? new Date(b.updatedAt).toISOString() : new Date().toISOString(),
  }));

  return (
    <BlogsClient
      companyId={baseCompany.id}
      blogs={blogsData}
      storeName={baseCompany.name}
      categoriesData={categories.filter((c) => c.count > 0).slice(0, 20).map((c) => c.name)}
      initialSearch={search || ""}
      initialCategory={category || ""}
      initialTag={tag || ""}
      initialAuthor={author || ""}
      totalItems={meta.totalItems}
      totalPages={meta.totalPages}
      currentPage={meta.currentPage}
      perPage={meta.perPage}
    />
  );
}
