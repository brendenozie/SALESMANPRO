import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import AnnouncementForm from "@/components/admin/courses/AnnouncementForm";
import { hasAnyPermission } from "@/lib/rbac";
import { courseScope, LMS_MANAGE } from "@/lib/lms/access";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import DiscussionsClient from "./DiscussionsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function DiscussionsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  if (!session?.user?.id) {
    redirect(`/signin?callbackUrl=/admin/${slug}/discussions`);
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) {
    return <div className="p-8 text-slate-500">Academy not found.</div>;
  }
  const auth = await requireAdminPage(company, "discussions");
  const mayWrite = auth.isSuperAdmin || auth.isCompanyOwner || hasAnyPermission(auth, LMS_MANAGE);

  const userRole = (session.user as any)?.role?.toUpperCase() || "";
  const taxonomy = resolveVerticalTaxonomy(company, slug, userRole);

  if (taxonomy.educationModel === "SCHOOL" && userRole !== "SUPER_ADMIN") {
    return (
      <div className="p-8 max-w-xl mx-auto mt-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Course Q&amp;A Moderation Not Enabled
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          This workspace is configured as a School Management (SMS) institution.
        </p>
        <Link
          href={`/admin/${slug}`}
          className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  const [courses, topics] = await Promise.all([
    prisma.course.findMany({
      where: { AND: [{ companyId: company.id }, await courseScope(auth, company.id)] },
      select: { id: true, title: true },
      orderBy: { title: "asc" },
    }),
    prisma.discussionTopic.findMany({
      where: { companyId: company.id, course: { is: { AND: [{ companyId: company.id }, await courseScope(auth, company.id)] } } },
      include: {
        course: { select: { id: true, title: true } },
        posts: {
          orderBy: { createdAt: "desc" },
          take: 50,
          include: { createdBy: { select: { id: true, name: true, role: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const initialPosts = topics.flatMap((t) =>
    t.posts.map((p) => ({
      id: p.id,
      topicId: t.id,
      courseId: t.courseId,
      courseTitle: t.course?.title || "Course",
      content: p.content,
      authorName: p.createdBy?.name || "Learner",
      authorRole: p.createdBy?.role || "STUDENT",
      createdAt: p.createdAt?.toISOString() || new Date().toISOString(),
    }))
  );

  return (
    <>
      {mayWrite && <div className="bg-slate-50 px-4 pt-6 dark:bg-slate-950 sm:px-6 lg:px-8"><AnnouncementForm companyId={company.id} courses={courses} /></div>}
    <DiscussionsClient
      slug={slug}
      companyId={company.id}
      companyName={company.name || ""}
      courses={courses}
      initialPosts={initialPosts}
    />
    </>
  );
}
