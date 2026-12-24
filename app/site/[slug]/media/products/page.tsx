import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findCompanyCached } from "@/lib/company-fetcher";
import { listPublicMedia, toMediaKind } from "@/lib/media/catalogue";
import { resolveMediaProfile, type MediaModuleKey } from "@/lib/media/mediaProfile";
import NewsletterSection from "@/components/site/NewsletterSection/NewsletterSection";
import CatalogueView from "./CatalogueView";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string; search?: string; type?: string; category?: string }>;
}

const PAGE_SIZE = 12;
/** Read from each kind of item. Older items are found by searching or choosing a type. */
const PER_KIND = 200;

const TABS: Array<{ key: string; label: string; module?: MediaModuleKey }> = [
  { key: "ALL", label: "Everything" },
  { key: "VIDEO", label: "Videos", module: "videos" },
  { key: "ARTICLE", label: "Articles", module: "articles" },
  { key: "GALLERY", label: "Galleries", module: "galleries" },
  { key: "PODCAST", label: "Podcasts", module: "podcasts" },
];

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const company = await findCompanyCached((await params).slug, "lean");
  return { title: company ? `Browse | ${company.name}` : "Browse" };
}

export default async function MediaCatalogPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const company = await findCompanyCached(slug, "lean");
  if (!company) notFound();

  const kind = toMediaKind(query.type);
  const search = String(query.search || "").trim().slice(0, 100);
  const category = String(query.category || "").trim().slice(0, 100);
  const all = await listPublicMedia(company, { type: kind || "ALL", search, category, limit: PER_KIND });

  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, parseInt(String(query.page || "1"), 10) || 1));
  const { enabledModules } = resolveMediaProfile(company.themeSettings);

  return (
    <>
      <CatalogueView
        items={JSON.parse(JSON.stringify(all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)))}
        total={all.length}
        page={page}
        pages={pages}
        search={search}
        category={category}
        type={kind ? String(query.type).toUpperCase() : "ALL"}
        tabs={TABS.filter((t) => !t.module || enabledModules[t.module]).map(({ key, label }) => ({ key, label }))}
      />
      <NewsletterSection />
    </>
  );
}
