import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckCircleIcon,
  DocumentArrowDownIcon,
  MapPinIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";

interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

function parseUrls(raw?: string | null): string[] {
  if (!raw) return [];
  const t = raw.trim();
  if (!t) return [];
  if (t.startsWith("[")) {
    try {
      const parsed = JSON.parse(t);
      if (Array.isArray(parsed)) {
        return parsed.filter((u): u is string => typeof u === "string" && u.trim().length > 0);
      }
    } catch {}
  }
  return [t];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, id } = await params;
  if (!isValidObjectId(id)) return { title: "Project Not Found" };

  const company = await findCompanyCached(slug, "page");
  if (!company) return { title: "Project Not Found" };

  const project: any = await prisma.project.findFirst({
    where: { id, companyId: company.id, isPublic: true } as any,
    select: { name: true, description: true, seoTitle: true, seoDescription: true } as any,
  });

  if (!project) return { title: "Project Not Found" };

  return {
    title: project.seoTitle || `${project.name} | ${company.name}`,
    description: project.seoDescription || project.description || undefined,
  };
}

export default async function PublicPortfolioProjectPage({ params }: PageProps) {
  const { slug, id } = await params;
  if (!isValidObjectId(id)) notFound();

  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();

  const project: any = await prisma.project.findFirst({
    where: { id, companyId: company.id, isPublic: true } as any,
    include: {
      milestones: { orderBy: { dueDate: "asc" } },
    },
  });

  if (!project) notFound();

  const images = parseUrls(project.mediaUrls);
  const documents = parseUrls(project.documentUrls);
  const milestones = project.milestones || [];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 dark:bg-zinc-950 dark:text-zinc-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div>
          <Link
            href={`/site/${slug}`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:underline dark:text-amber-400"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            Back to {company.name}
          </Link>
        </div>

        <header className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold uppercase tracking-wider">
            {project.category && (
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-indigo-700 dark:bg-amber-500/10 dark:text-amber-400">
                {project.category}
              </span>
            )}
            <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
              {String(project.status).toLowerCase()}
            </span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{project.name}</h1>

          {project.description && (
            <p className="max-w-3xl text-base leading-relaxed text-slate-600 dark:text-zinc-300">
              {project.description}
            </p>
          )}

          <div className="flex flex-wrap gap-5 pt-2 text-sm text-slate-500 dark:text-zinc-400">
            {project.clientName && (
              <span className="inline-flex items-center gap-1.5">
                <UserGroupIcon className="h-4 w-4" />
                Client: <strong className="text-slate-800 dark:text-zinc-200">{project.clientName}</strong>
              </span>
            )}
            {project.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPinIcon className="h-4 w-4" />
                {project.location}
              </span>
            )}
            {(project.startDate || project.endDate) && (
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon className="h-4 w-4" />
                {project.startDate ? new Date(project.startDate).toLocaleDateString() : "Start"} —{" "}
                {project.endDate ? new Date(project.endDate).toLocaleDateString() : "Ongoing"}
              </span>
            )}
          </div>
        </header>

        {images.length > 0 && (
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {images.map((url, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              >
                <img
                  src={url}
                  alt={`${project.name} visual ${idx + 1}`}
                  className="h-64 w-full object-cover"
                />
              </div>
            ))}
          </section>
        )}

        {(project.objectives || project.deliverables || project.outcomes) && (
          <section className="grid gap-4 md:grid-cols-3">
            {project.objectives && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Objectives
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
                  {project.objectives}
                </p>
              </div>
            )}
            {project.deliverables && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Deliverables
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
                  {project.deliverables}
                </p>
              </div>
            )}
            {project.outcomes && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Outcomes & Impact
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
                  {project.outcomes}
                </p>
              </div>
            )}
          </section>
        )}

        {milestones.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-4 text-lg font-bold">Project Milestones</h2>
            <div className="space-y-3">
              {milestones.map((m: any) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/60"
                >
                  <div className="flex items-center gap-3">
                    <CheckCircleIcon
                      className={`h-5 w-5 ${
                        m.status === "COMPLETED"
                          ? "text-emerald-500"
                          : "text-slate-400 dark:text-zinc-600"
                      }`}
                    />
                    <div>
                      <p className="text-sm font-semibold">{m.title}</p>
                      {m.dueDate && (
                        <p className="text-xs text-slate-500 dark:text-zinc-400">
                          Target: {new Date(m.dueDate).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-slate-600 dark:text-zinc-300">
                    {m.progress}%
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {documents.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-4 text-lg font-bold">Supporting Documents</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {documents.map((url, idx) => (
                <a
                  key={idx}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-indigo-600 transition-colors hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-amber-400 dark:hover:bg-zinc-800"
                >
                  <DocumentArrowDownIcon className="h-5 w-5 shrink-0" />
                  <span className="truncate">{url.split("/").pop() || `Document ${idx + 1}`}</span>
                </a>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
