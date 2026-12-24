import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import CohortsClient from "./CohortsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function TrainingCohortsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) {
    return <div className="p-8 text-slate-500">Institution not found.</div>;
  }
  await requireAdminPage(company, "cohorts");

  const userRole = (session.user as any)?.role?.toUpperCase() || "";
  const taxonomy = resolveVerticalTaxonomy(company, slug, userRole);

  if (
    taxonomy.educationModel !== "TRAINING_INSTITUTE" &&
    taxonomy.educationModel !== "HYBRID" &&
    userRole !== "SUPER_ADMIN"
  ) {
    return (
      <div className="p-8 max-w-xl mx-auto mt-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Training Cohorts Not Enabled</h1>
        <p className="text-sm text-slate-500">
          This workspace is not configured as a Training Institute or Hybrid institution.
        </p>
        <Link href={`/admin/${slug}`} className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  const [cohorts, practicals, programmes] = await Promise.all([
    prisma.aIAgentTask.findMany({
      where: { companyId: company.id, taskType: "TRAINING_COHORT" },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.aIAgentTask.findMany({
      where: { companyId: company.id, taskType: "TRAINING_PRACTICAL_EVAL" },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.course.findMany({
      where: { companyId: company.id },
      select: { id: true, title: true },
      orderBy: { title: "asc" },
    }),
  ]);

  return (
    <CohortsClient
      slug={slug}
      companyId={company.id}
      companyName={company.name}
      initialCohorts={cohorts.map((c: any) => ({
        id: c.id,
        cohortName: c.result?.cohortName || c.prompt,
        programmeId: c.result?.programmeId || null,
        startDate: c.result?.startDate || "",
        endDate: c.result?.endDate || "",
        capacity: c.result?.capacity ?? 30,
        employerSponsor: c.result?.employerSponsor || "",
      }))}
      initialPracticals={practicals.map((p: any) => ({
        id: p.id,
        traineeName: p.result?.traineeName || "Trainee",
        competencyOutcome: p.result?.competencyOutcome || "COMPETENT",
        notes: p.result?.notes || "",
        assessorName: p.result?.assessorName || "Trainer",
        evaluatedAt: p.result?.evaluatedAt || p.createdAt?.toISOString() || "",
      }))}
      programmes={programmes}
    />
  );
}
