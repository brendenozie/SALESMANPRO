import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { findCompanyCached } from "@/lib/company-fetcher";
import { SEOService } from "@/lib/seo/seo-service";
import { listPublicCategories } from "@/lib/blog/contentService";
import { blogLinkPrefix } from "@/lib/blog/links";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function requestHost() {
  const h = await headers();
  return h.get("x-requested-host") || h.get("host") || undefined;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) return { title: "Topics" };
  return SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "BLOG",
    currentPath: "/blog/categories",
    requestHost: await requestHost(),
    tenant: { id: company.id, name: company.name, slug: company.slug, domain: company.domain, logoUrl: company.logoUrl },
    entity: { name: `${company.name} topics`, description: `Browse articles from ${company.name} by topic.` },
  }).metadata;
}

export default async function BlogCategoriesPage({ params }: PageProps) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) notFound();

  const [categories, host] = await Promise.all([listPublicCategories(company.id), requestHost()]);
  const base = blogLinkPrefix(host, company.slug || slug);

  return (
    <main className="bg-white dark:bg-slate-950 min-h-screen pt-32 pb-24 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-3">Topics</h1>
        <p className="text-base text-slate-600 dark:text-slate-400 mb-10">Everything {company.name} writes about.</p>

        {categories.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No topics yet.{" "}
            <Link href={`${base}/blog/listings`} className="underline">
              See all articles
            </Link>
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {categories.map((c) => (
              <Link
                key={c.slug}
                href={`${base}/blog/category/${c.slug}`}
                className="flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 overflow-hidden hover:border-slate-300 dark:hover:border-slate-700"
              >
                {c.image && <img src={c.image} alt="" loading="lazy" className="w-full aspect-[16/9] object-cover" />}
                <span className="p-5 flex flex-col flex-1">
                  <span className="text-lg font-semibold text-slate-900 dark:text-white">{c.name}</span>
                  {c.description && <span className="mt-2 text-sm text-slate-600 dark:text-slate-400 line-clamp-3">{c.description}</span>}
                  <span className="mt-auto pt-4 text-sm text-slate-500 dark:text-slate-400">
                    {c.count} {c.count === 1 ? "article" : "articles"}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
