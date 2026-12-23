import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { findCompanyCached } from "@/lib/company-fetcher";
import { SEOService } from "@/lib/seo/seo-service";
import { EditableElement } from "@/components/site/EditableElement";
import { listPublicCategories, queryPublicBlogs } from "@/lib/blog/contentService";
import { listPublicWriters } from "@/lib/blog/writers";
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
  if (!company) return { title: "About" };
  return SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "ABOUT",
    currentPath: "/blog/about",
    requestHost: await requestHost(),
    tenant: { id: company.id, name: company.name, slug: company.slug, domain: company.domain, logoUrl: company.logoUrl },
    entity: { name: `About ${company.name}`, description: company.description || `Learn more about ${company.name}.` },
  }).metadata;
}

export default async function BlogAboutPage({ params }: PageProps) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) notFound();

  const [{ blogs, meta }, categories, writers, host] = await Promise.all([
    queryPublicBlogs({ companyId: company.id, limit: 3 }),
    listPublicCategories(company.id),
    listPublicWriters(company.id),
    requestHost(),
  ]);
  const base = blogLinkPrefix(host, company.slug || slug);
  const intro = company.tagline || `Articles, guides and updates from ${company.name}.`;
  const topics = categories.filter((c) => c.count > 0);

  return (
    <main className="bg-white dark:bg-slate-950 min-h-screen pt-32 pb-24 px-4 sm:px-6 lg:px-8 text-slate-700 dark:text-slate-300">
      <div className="max-w-5xl mx-auto space-y-16">
        <header className="max-w-3xl">
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white mb-6">About {company.name}</h1>
          <EditableElement targetId="about.blog.intro" componentKey="AboutPage" elementKey="intro" label="About Introduction" type="textarea" defaultValue={intro}>
            <p className="text-lg text-slate-700 dark:text-slate-300 leading-relaxed">{intro}</p>
          </EditableElement>
          {company.description && (
            <p className="mt-6 text-base text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-line">{company.description}</p>
          )}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={`${base}/blog/listings`} className="px-5 py-3 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
              Read our articles
            </Link>
            <Link href={`${base}/blog/contact`} className="px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold">
              Contact us
            </Link>
          </div>
        </header>

        {topics.length > 0 && (
          <section>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">What we write about</h2>
            <div className="flex flex-wrap gap-2">
              {topics.map((c) => (
                <Link key={c.slug} href={`${base}/blog/category/${c.slug}`} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm text-slate-700 dark:text-slate-300">
                  {c.name} ({c.count})
                </Link>
              ))}
            </div>
          </section>
        )}

        {writers.length > 0 && (
          <section>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">Our writers</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {writers.map((w) => (
                <Link key={w.id} href={`${base}/blog/listings?author=${encodeURIComponent(w.name)}`} className="flex items-center gap-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                  {w.image && <img src={w.image} alt="" className="w-12 h-12 rounded-full object-cover" />}
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-900 dark:text-white">{w.name}</span>
                    {w.bio && <span className="block text-sm text-slate-600 dark:text-slate-400 line-clamp-2">{w.bio}</span>}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {blogs.length > 0 && (
          <section>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
              Start here ({meta.totalItems} {meta.totalItems === 1 ? "article" : "articles"})
            </h2>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {blogs.map((b) => (
                <li key={b.id}>
                  <Link href={`${base}/blog/listings/${b.slug || b.id}`} className="block py-4">
                    <span className="block text-base font-semibold text-slate-900 dark:text-white">{b.title}</span>
                    {b.excerpt && <span className="block mt-1 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">{b.excerpt}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
