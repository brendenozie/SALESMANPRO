import React from "react";
import Link from "next/link";
import prisma from "@/server/db/prismadb";
import CourseBuilderClient from "./CourseBuilderClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import { getBatchLessonAuthoredActivities } from "@/lib/learning-engine/lessonActivitiesStore";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function CourseBuilderPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "course-builder");

  const userRole = (session?.user as any)?.role || "";
  const taxonomy = resolveVerticalTaxonomy(company, slug, userRole);

  if (
    taxonomy.educationModel === "SCHOOL" &&
    userRole !== "SUPER_ADMIN"
  ) {
    return (
      <div className="p-8 max-w-2xl mx-auto mt-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Online Course Builder Not Enabled
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          This workspace is configured as a <strong>School Management (SMS)</strong> institution. Use Academic Courses and Lesson Plans, or enable Hybrid Education in settings.
        </p>
        <Link
          href={`/admin/${slug}`}
          className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
        >
          Return to School Dashboard
        </Link>
      </div>
    );
  }

  const courses = await prisma.course.findMany({
    where: { companyId: company.id },
    include: {
      modules: {
        orderBy: { order: "asc" },
        include: {
          lessons: {
            orderBy: { order: "asc" },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const allLessonIds = courses.flatMap((c) => c.modules.flatMap((m) => m.lessons.map((l) => l.id)));
  const authoredMap = await getBatchLessonAuthoredActivities(allLessonIds).catch(
    () => ({} as Record<string, any[]>)
  );

  const serializedCourses = courses.map((c) => ({
    id: c.id,
    title: c.title,
    description: c.description || "",
    code: c.code || undefined,
    price: c.price ?? 0,
    status: c.status,
    modules: c.modules.map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description || "",
      order: m.order,
      isPublished: m.isPublished,
      lessons: m.lessons.map((l) => {
        const dripTag = (l.objectives || []).find((o) => o.startsWith("__dripDays:"));
        const dripDays = dripTag ? Math.max(0, Number(dripTag.replace("__dripDays:", "")) || 0) : 0;
        return {
          id: l.id,
          title: l.title,
          description: l.description || "",
          content: l.content || "",
          videoUrl: l.videoUrl || "",
          duration: l.duration ? `${l.duration} min` : "10 min",
          order: l.order,
          dripDays,
          objectives: (l.objectives || []).filter((o) => !o.startsWith("__dripDays:")),
          isFreePreview: l.isFreePreview,
          isPublished: l.isPublished,
          type: (l.videoUrl ? "Video" : "Text") as "Video" | "Text" | "Quiz" | "Download",
          activities: authoredMap[l.id] || [],
        };
      }),
    })),
  }));

  return (
    <CourseBuilderClient
      companyId={company.id}
      slug={slug}
      initialCourses={serializedCourses}
    />
  );
}
