import React from "react";
import BlogsClient from "./BlogsClient";
import { findCompanyCached } from "@/lib/company-fetcher";
import { notFound } from "next/navigation";
import { queryPublicBlogs } from "@/lib/blog/contentService";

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
    views: 0,
    likes: b._count?.reactions || 0,
    createdAt: b.createdAt ? new Date(b.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: b.updatedAt ? new Date(b.updatedAt).toISOString() : new Date().toISOString(),
    seo: b.seo || undefined,
  }));

  return (
    <BlogsClient
      companyId={baseCompany.id}
      blogs={blogsData}
      categoriesData={[]}
      totalItems={meta.totalItems}
      totalPages={meta.totalPages}
      currentPage={meta.currentPage}
      perPage={meta.perPage}
    />
  );
}
