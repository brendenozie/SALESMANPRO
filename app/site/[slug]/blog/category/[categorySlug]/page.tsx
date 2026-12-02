import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { queryPublicBlogs } from "@/lib/blog/contentService";
import { SEOService } from "@/lib/seo/seo-service";

interface PageProps {
  params: Promise<{ slug: string; categorySlug: string }>;
  searchParams: Promise<{ page?: string }>;
}

async function resolveCategory(companyId: string, categorySlug: string) {
  const decoded = decodeURIComponent(categorySlug);
  const record = await prisma.blogCategory
    .findFirst({
      where: {
        companyId,
        isVisible: true,
        OR: [{ slug: decoded }, { name: { equals: decoded, mode: "insensitive" } }],
      },
    })
    .catch(() => null);

  if (record) return record;
  return {
    id: decoded,
    name: decoded.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    slug: decoded,
    description: null as string | null,
    image: null as string | null,
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, categorySlug } = await params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) return { title: "Category" };

  const category = await resolveCategory(company.id, categorySlug);
  let requestHost: string | undefined;
  try {
    const h = await headers();
    requestHost = h.get("x-requested-host") || h.get("host") || undefined;
  } catch {}

  const seoRes = SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "BLOG",
    currentPath: `/blog/category/${category.slug}`,
    requestHost,
    tenant: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      domain: company.domain,
      logoUrl: company.logoUrl || company.logo,
    },
    entity: {
      name: `${category.name} — ${company.name} Blog`,
      description: category.description || `Browse all ${category.name} articles from ${company.name}.`,
      image: category.image || undefined,
    },
    customSEO: category.image ? { image: category.image } : undefined,
  });

  return seoRes.metadata;
}

export default async function BlogCategoryPage({ params, searchParams }: PageProps) {
  const { slug, categorySlug } = await params;
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp?.page || "1", 10) || 1);

  const company = await findCompanyCached(slug, "lean");
  if (!company) notFound();

  const category = await resolveCategory(company.id, categorySlug);
  const { blogs, meta } = await queryPublicBlogs({
    companyId: company.id,
    category: category.name,
    page,
    limit: 12,
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 py-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-12">
        {/* Category Hero */}
        <div className="relative rounded-3xl overflow-hidden border border-slate-800 bg-slate-900">
          {category.image && (
            <img
              src={category.image}
              alt={category.name}
              className="w-full h-56 sm:h-72 object-cover opacity-35"
            />
          )}
          <div className={`${category.image ? "absolute inset-0 flex flex-col justify-end" : ""} p-8 sm:p-10`}>
            <Link
              href={`/site/${slug}/blog/listings`}
              className="text-xs font-mono uppercase tracking-widest text-amber-400 hover:underline mb-3 inline-block"
            >
              ← All Articles
            </Link>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              {category.name}
            </h1>
            {category.description && (
              <p className="mt-2 max-w-2xl text-sm text-slate-300 leading-relaxed">
                {category.description}
              </p>
            )}
            <p className="mt-3 text-xs font-mono text-slate-400">
              {meta.totalItems} {meta.totalItems === 1 ? "article" : "articles"} published
            </p>
          </div>
        </div>

        {/* Articles Grid */}
        {blogs.length === 0 ? (
          <div className="py-20 text-center border border-slate-800 rounded-2xl bg-slate-900/40">
            <p className="text-sm text-slate-400">No articles published in {category.name} yet.</p>
            <Link
              href={`/site/${slug}/blog/listings`}
              className="mt-4 inline-block text-xs font-bold text-amber-400 hover:underline"
            >
              Browse all blog articles
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {blogs.map((blog: any) => (
              <Link
                key={blog.id}
                href={`/site/${slug}/blog/listings/${blog.slug || blog.id}`}
                className="group flex flex-col rounded-2xl border border-slate-800 bg-slate-900/60 overflow-hidden hover:border-amber-500/50 transition"
              >
                <div className="aspect-[16/10] bg-slate-900 overflow-hidden">
                  {blog.coverImage ? (
                    <img
                      src={blog.coverImage}
                      alt={blog.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-700 text-xs font-mono">
                      {category.name}
                    </div>
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <h2 className="text-base font-bold text-white group-hover:text-amber-400 transition line-clamp-2 mb-2">
                    {blog.title}
                  </h2>
                  {blog.excerpt && (
                    <p className="text-xs text-slate-400 line-clamp-3 mb-4 flex-1">{blog.excerpt}</p>
                  )}
                  <div className="text-[11px] font-mono text-slate-500 pt-3 border-t border-slate-800 flex justify-between">
                    <span>{new Date(blog.publishedAt || blog.createdAt).toLocaleDateString()}</span>
                    <span>{blog.readingTimeMinutes || 1} min read</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
