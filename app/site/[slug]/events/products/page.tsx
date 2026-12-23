import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import EventListWrapper from "./components/EventListWrapper/EventListWrapper";
import { findCompanyCached } from "@/lib/company-fetcher";
import { listPublicEvents } from "@/lib/events/catalogue";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const dynamic = "force-dynamic";

export default async function EventListPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const company = await findCompanyCached(slug, "lean");
  if (!company) notFound();

  const text = (key: string) => (typeof query[key] === "string" ? (query[key] as string).trim().slice(0, 100) : "");
  const [result, categories] = await Promise.all([
    listPublicEvents(company.id, {
      search: text("search"),
      category: text("category"),
      location: text("location"),
      status: text("status"),
      dateRange: text("dateRange"),
      sort: text("sort"),
      free: text("free") === "1",
      page: Number(text("page")) || 1,
    }),
    prisma.storeCategory.findMany({
      where: { companyId: company.id, visible: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, displayName: true, category: { select: { name: true } } },
    }),
  ]);

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 px-4 sm:px-8 pt-24 pb-16">
      <EventListWrapper
        {...result}
        categories={categories.map((c) => ({ id: c.id, name: c.displayName || c.category?.name || "Other" }))}
      />
    </div>
  );
}
