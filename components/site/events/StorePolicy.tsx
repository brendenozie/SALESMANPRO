import React from "react";
import { notFound } from "next/navigation";
import type { PolicyType } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";

/** The policy a store wrote under its settings. Without one the page says whom to ask, not filler text. */
export default async function StorePolicy({ params, types, title }: { params: Promise<{ slug: string }>; types: PolicyType[]; title: string }) {
  const company = await findCompanyCached((await params).slug, "lean");
  if (!company) notFound();
  const policies = (await prisma.policy.findMany({ where: { companyId: company.id, type: { in: types } } })).filter((p) => p.content.trim());
  return (
    <main className="min-h-[70vh] bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 pt-28 pb-16 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        {policies.map((p) => (
          <section key={p.id} className="space-y-2">
            {p.title && p.title !== title && <h2 className="text-lg font-bold">{p.title}</h2>}
            <p className="whitespace-pre-line text-zinc-700 dark:text-zinc-300">{p.content}</p>
          </section>
        ))}
        {policies.length === 0 && (
          <p className="text-zinc-700 dark:text-zinc-300">
            {company.name} has not published this yet. The terms and refund policy of each event are on its page.
            {(company as any).contactEmail && <> Questions? Write to <a className="underline" href={`mailto:${(company as any).contactEmail}`}>{(company as any).contactEmail}</a>.</>}
          </p>
        )}
      </div>
    </main>
  );
}
