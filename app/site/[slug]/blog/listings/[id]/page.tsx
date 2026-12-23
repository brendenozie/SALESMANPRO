import React from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { cacheGet, cacheSet } from "@/lib/cache";
import { extractListingId } from "@/lib/ghuba-slug";
import { getAuthSession } from "@/lib/auth";
import { PUBLIC_CARD_SELECT, getArticleTotals, publicBlogWhere } from "@/lib/blog/contentService";
import { blogLinkPrefix, resolveStoreBaseUrl } from "@/lib/blog/links";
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
    if (cached && (!cached.expiresAt || new Date(cached.expiresAt) > new Date())) {
      return { company, blog: cached };
    }
  } catch { }

  const realId = extractListingId(id);
  const isObjId = /^[0-9a-fA-F]{24}$/.test(realId);

  const blog = await prisma.blog.findFirst({
    where: {
      ...publicBlogWhere(company.id),
      AND: [
        {
          OR: [
            { slug: id },
            { slug: realId },
            ...(isObjId ? [{ id: realId }] : []),
          ],
        },
      ],
    },
    // Named fields only. The rest of the record is editorial: briefs, reviewers, assignments.
    select: {
      ...PUBLIC_CARD_SELECT,
      content: true,
      blocks: true,
      previewExcerpt: true,
      canonicalUrl: true,
      expiresAt: true,
      seo: true,
    },
  });

  if (!blog) {
    // The address may have changed since it was shared.
    const moved = await prisma.blog.findFirst({
      where: { ...publicBlogWhere(company.id), redirectFrom: { has: id } },
      select: { slug: true },
    });
    return { company, blog: null, movedTo: moved?.slug };
  }

  try {
    await cacheSet(cacheKey, blog, 300);
  } catch { }

  return { company, blog: blog as any };
}

const byline = (blog: any): string => blog.authorName || blog.author?.name || "Editorial Team";

async function requestHost(): Promise<string | undefined> {
  try {
    const h = await headers();
    return h.get("x-requested-host") || h.get("host") || undefined;
  } catch {
    return undefined;
  }
}

function buildSeo(company: any, blog: any, host?: string) {
  return SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "ARTICLE",
    currentPath: `/blog/listings/${blog.slug || blog.id}`,
    requestHost: host,
    tenant: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      domain: company.domain,
      logoUrl: company.logoUrl,
    },
    entity: { ...blog, author: { name: byline(blog) }, name: blog.title, image: blog.coverImage },
    customSEO: {
      title: blog.seo?.title || undefined,
      description: blog.seo?.description || undefined,
      keywords: blog.seo?.keywords,
      image: blog.seo?.ogImage || blog.coverImage || undefined,
      canonicalUrl: blog.canonicalUrl || undefined,
      noIndex: Boolean(blog.seo?.noIndex),
    },
  });
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, id } = await params;
  const { company, blog, movedTo } = await getBlogRecord(slug, id);
  if (company && movedTo) {
    // The page redirects. Point search engines at the new address meanwhile.
    return { alternates: { canonical: `${resolveStoreBaseUrl(company)}/blog/listings/${encodeURIComponent(movedTo)}` } };
  }
  if (!company || !blog) {
    return { title: "Article not found", robots: { index: false } };
  }
  return buildSeo(company, blog, await requestHost()).metadata;
}

export default async function BlogDetailPage({ params }: PageProps) {
  const { slug, id } = await params;
  const { company, blog, movedTo } = await getBlogRecord(slug, id);
  const host = await requestHost();

  if (company && movedTo) {
    const prefix = blogLinkPrefix(host, company.slug || slug);
    permanentRedirect(`${prefix}/blog/listings/${encodeURIComponent(movedTo)}`);
  }
  if (!company || !blog) {
    notFound();
  }

  const relatedSelect = {
    id: true,
    title: true,
    slug: true,
    excerpt: true,
    coverImage: true,
    categories: true,
    publishedAt: true,
  } as const;
  const listed = publicBlogWhere(company.id, { membersOnly: false });
  const [sameTopic, totals, session] = await Promise.all([
    prisma.blog.findMany({
      where: {
        ...listed,
        id: { not: blog.id },
        AND: [{ OR: [{ categories: { hasSome: blog.categories || [] } }, { tags: { hasSome: blog.tags || [] } }] }],
      },
      select: relatedSelect,
      orderBy: { publishedAt: "desc" },
      take: 3,
    }),
    getArticleTotals(company.id, [blog.id]),
    getAuthSession().catch(() => null),
  ]);
  // Fill up with recent articles when few share the topic.
  const recent =
    sameTopic.length === 3
      ? []
      : await prisma.blog.findMany({
          where: { ...listed, id: { notIn: [blog.id, ...sameTopic.map((b) => b.id)] } },
          select: relatedSelect,
          orderBy: { publishedAt: "desc" },
          take: 3 - sameTopic.length,
        });

  const iso = (d: any): string | null => (d ? new Date(d).toISOString() : null);
  const relatedBlogs = [...sameTopic, ...recent].map((r) => ({ ...r, publishedAt: iso(r.publishedAt) }));

  const isPaidLocked = Boolean(blog.isPremium && (blog.price || 0) > 0);
  const needsSignIn = blog.visibility === "MEMBERS_ONLY" && !session?.user;
  const locked = isPaidLocked || needsSignIn;
  const serializedBlog = {
    id: blog.id,
    companyId: blog.companyId,
    title: blog.title,
    slug: blog.slug,
    excerpt: blog.excerpt,
    previewExcerpt: blog.previewExcerpt,
    coverImage: blog.coverImage,
    media: blog.media,
    categories: blog.categories || [],
    tags: blog.tags || [],
    readingTimeMinutes: blog.readingTimeMinutes,
    isPremium: blog.isPremium,
    price: blog.price,
    currency: blog.currency,
    // Never send a locked body in the page source
    content: locked ? null : blog.content,
    blocks: locked ? null : blog.blocks,
    views: totals.get(blog.id)?.views || 0,
    likes: totals.get(blog.id)?.likes || 0,
    author: { name: byline(blog), profileImage: blog.author?.image || undefined },
    createdAt: iso(blog.createdAt) || "",
    updatedAt: iso(blog.updatedAt),
    publishedAt: iso(blog.publishedAt),
  };

  return (
    <>
      {buildSeo(company, blog, host).jsonLd.map((schema: Record<string, any>, i: number) => (
        <script
          key={i}
          type="application/ld+json"
          // "<" is escaped so a title cannot close this tag and run a script
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
        />
      ))}
      <BlogReaderClient
        blog={serializedBlog}
        storeSlug={company.slug || slug}
        relatedBlogs={relatedBlogs}
        needsSignIn={needsSignIn}
        signedIn={Boolean(session?.user)}
      />
    </>
  );
}
