import React from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { cacheGet, cacheSet } from "@/lib/cache";
import { extractListingId } from "@/lib/ghuba-slug";
import BlogReaderClient from "./BlogReaderClient";
import { findCompanyCached } from "@/lib/company-fetcher";
import { SEOService } from "@/lib/seo/seo-service";

interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

async function getBlogRecord(slug: string, id: string) {
  const company = await findCompanyCached(slug, "lean");
  if (!company) return { company: null, blog: null };

  const cacheKey = `public:blog-detail:${company.id}:${id}`;
  try {
    const cached = await cacheGet<any>(cacheKey);
    if (cached) return { company, blog: cached };
  } catch { }

  const realId = extractListingId(id);
  const isObjId = /^[0-9a-fA-F]{24}$/.test(realId);
  const now = new Date();

  const blog = await prisma.blog.findFirst({
    where: {
      companyId: company.id,
      status: "PUBLISHED",
      isDeleted: false,
      visibility: { in: ["PUBLIC", "MEMBERS_ONLY"] },
      AND: [
        { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        {
          OR: [
            { slug: id },
            { slug: realId },
            ...(isObjId ? [{ id: realId }] : []),
          ],
        },
      ],
    },
    include: {
      seo: true,
      author: { select: { id: true, name: true, image: true } },
    },
  });

  if (!blog) return { company, blog: null };

  try {
    await cacheSet(cacheKey, blog, 300);
  } catch { }

  return { company, blog };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, id } = await params;
  const { company, blog } = await getBlogRecord(slug, id);
  if (!company || !blog) {
    return { title: "Article Not Found" };
  }

  const seoRes = SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "ARTICLE",
    currentPath: `/blog/listings/${blog.slug || blog.id}`,
    tenant: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      domain: company.domain,
      logoUrl: company.logo,
    },
    entity: {
      ...blog,
      name: blog.title,
      image: blog.coverImage,
    },
    customSEO: blog.seo
      ? {
        title: blog.seo.title || undefined,
        description: blog.seo.description || undefined,
        image: blog.seo.ogImage || blog.coverImage || undefined,
        canonicalUrl: blog.canonicalUrl || undefined,
        noIndex: Boolean(blog.seo.noIndex),
      }
      : {
        canonicalUrl: blog.canonicalUrl || undefined,
        image: blog.coverImage || undefined,
      },
  });

  return seoRes.metadata;
}

export default async function BlogDetailPage({ params }: PageProps) {
  const { slug, id } = await params;
  const { company, blog } = await getBlogRecord(slug, id);

  if (!company || !blog) {
    notFound();
  }

  let requestHost: string | undefined;
  try {
    const h = await headers();
    requestHost = h.get("x-requested-host") || h.get("host") || undefined;
  } catch { }
  const seoRes = SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "ARTICLE",
    currentPath: `/blog/listings/${blog.slug || blog.id}`,
    requestHost,
    tenant: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      domain: company.domain,
      logoUrl: company.logo,
    },
    entity: { ...blog, name: blog.title, image: blog.coverImage },
    customSEO: blog.seo
      ? {
        title: blog.seo.title || undefined,
        description: blog.seo.description || undefined,
        keywords: blog.seo.keywords,
        canonicalUrl: blog.canonicalUrl || undefined,
      }
      : undefined,
  });

  const relatedRaw = await prisma.blog
    .findMany({
      where: {
        companyId: company.id,
        id: { not: blog.id },
        status: "PUBLISHED",
        isDeleted: false,
        visibility: "PUBLIC",
      },
      select: {
        id: true,
        title: true,
        slug: true,
        excerpt: true,
        coverImage: true,
        categories: true,
        publishedAt: true,
      },
      orderBy: { publishedAt: "desc" },
      take: 3,
    })
    .catch(() => []);

  const relatedBlogs = relatedRaw.map((r: any) => ({
    ...r,
    publishedAt: r.publishedAt ? new Date(r.publishedAt).toISOString() : null,
  }));

  const isPaidLocked = Boolean(blog.isPremium && (blog.price || 0) > 0);
  const serializedBlog = {
    ...blog,
    // Never expose premium article body in SSR HTML/RSC payload before payment verification
    content: isPaidLocked ? null : blog.content,
    blocks: isPaidLocked ? null : blog.blocks,
    views: blog.views || 0,
    likes: blog.likes || 0,
    createdAt: blog.createdAt ? new Date(blog.createdAt).toISOString() : null,
    updatedAt: blog.updatedAt ? new Date(blog.updatedAt).toISOString() : null,
    publishedAt: blog.publishedAt ? new Date(blog.publishedAt).toISOString() : null,
  };

  return (
    <>
      {seoRes.jsonLd.map((schema: Record<string, any>, i: number) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}
      <BlogReaderClient blog={serializedBlog} storeSlug={slug} relatedBlogs={relatedBlogs} />
    </>
  );
}
