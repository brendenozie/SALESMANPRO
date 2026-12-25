import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import { hasAnyPermission } from "@/lib/rbac";
import { LMS_MANAGE } from "@/lib/lms/access";
import LearningPathsClient from "./LearningPathsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function LearningPathsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) {
    return <div className="p-8 text-slate-500">Academy not found.</div>;
  }
  const auth = await requireAdminPage(company, "learning-paths");

  const userRole = (session.user as any)?.role?.toUpperCase() || "STUDENT";
  const taxonomy = resolveVerticalTaxonomy(company, slug, userRole);

  if (taxonomy.educationModel === "SCHOOL" && userRole !== "SUPER_ADMIN") {
    return (
      <div className="p-8 max-w-xl mx-auto mt-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">LMS Learning Paths Not Enabled</h1>
        <p className="text-sm text-slate-500">
          This workspace is configured as a School Management (SMS) institution.
        </p>
        <Link href={`/admin/${slug}`} className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  const canCreate = auth.isSuperAdmin || auth.isCompanyOwner || hasAnyPermission(auth, LMS_MANAGE);

  const [sessions, paths, courses] = await Promise.all([
    prisma.aIAgentTask.findMany({
      where: { companyId: company.id, taskType: "LMS_LIVE_SESSION" },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.aIAgentTask.findMany({
      where: { companyId: company.id, taskType: "LMS_LEARNING_PATH" },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.course.findMany({
      where: { companyId: company.id, status: "PUBLISHED" },
      select: { id: true, title: true },
      orderBy: { title: "asc" },
    }),
  ]);

  return (
    <LearningPathsClient
      slug={slug}
      companyId={company.id}
      companyName={company.name}
      canCreate={canCreate}
      courses={courses}
      initialSessions={sessions.map((s: any) => ({
        id: s.id,
        title: s.output?.title || s.result?.title || s.title || s.prompt,
        courseId: s.output?.courseId || s.result?.courseId || null,
        scheduledAt: s.output?.scheduledAt || s.result?.scheduledAt || "",
        meetingUrl: s.output?.meetingUrl || s.result?.meetingUrl || "",
        hostName: s.output?.hostName || s.result?.hostName || "Instructor",
      }))}
      initialPaths={paths.map((p: any) => ({
        id: p.id,
        title: p.output?.title || p.result?.title || p.title || p.prompt,
        description: p.output?.description || p.result?.description || "",
        courseIds: Array.isArray(p.output?.courseIds)
          ? p.output.courseIds
          : Array.isArray(p.result?.courseIds)
          ? p.result.courseIds
          : [],
      }))}
    />
  );
}
