import React from "react";
import BlogsClient from "./BlogsClient";
import { findCompanyCached } from "@/lib/company-fetcher";
import { notFound } from "next/navigation";
import { queryPublicBlogs } from "@/lib/blog/contentService";
import prisma from "@/server/db/prismadb";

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

export default async function BlogsPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const resolvedSearchParams = await searchParams;

  const baseCompany = await findCompanyCached(slug, "page");
  if (!baseCompany) notFound();

  const page =
    typeof resolvedSearchParams.page === "string"
      ? parseInt(resolvedSearchParams.page, 10) || 1
      : 1;
  const category =
    typeof resolvedSearchParams.category === "string"
      ? resolvedSearchParams.category
      : null;
  const tag =
    typeof resolvedSearchParams.tag === "string" ? resolvedSearchParams.tag : null;
  const search =
    typeof resolvedSearchParams.q === "string" ? resolvedSearchParams.q : null;
  const limit = 10;

  const [{ blogs, meta }, rawCategories] = await Promise.all([
    queryPublicBlogs({
      companyId: baseCompany.id,
      page,
      limit,
      category,
      tag,
      search,
    }),
    prisma.storeCategory.findMany({
      where: { companyId: baseCompany.id },
      include: { category: { select: { name: true, image: true, tags: true, status: true } } },
    }),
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
    author: b.author
      ? { name: b.author.name || b.authorName || "Editorial Team", profileImage: b.author.image || undefined }
      : b.authorName
      ? { name: b.authorName }
      : null,
    status: b.status,
    publishedAt: b.publishedAt ? new Date(b.publishedAt).toISOString() : null,
    views: b.views || 0,
    likes: b.likes || 0,
    createdAt: new Date(b.createdAt).toISOString(),
    updatedAt: new Date(b.updatedAt || b.createdAt).toISOString(),
    seo: b.seo
      ? {
          id: b.seo.id,
          title: b.seo.title ?? undefined,
          description: b.seo.description ?? undefined,
          keywords: b.seo.keywords || [],
        }
      : undefined,
  }));

  const categoriesData = rawCategories.map((sc) => ({
    id: sc.id,
    name: sc.displayName || sc.category?.name || "General",
    image: sc.image || sc.category?.image || "",
    tags: sc.category?.tags || [],
    status: sc.category?.status || "ACTIVE",
  }));

  return (
    <BlogsClient
      companyId={baseCompany.id}
      categoriesData={categoriesData}
      blogs={blogsData}
      totalItems={meta.totalItems}
      totalPages={meta.totalPages}
      currentPage={page}
      perPage={limit}
    />
  );
}
