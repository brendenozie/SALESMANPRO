import React from "react";
import Link from "next/link";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { BookOpenIcon, ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";

export default async function StudentResourcesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getAuthSession();
  const userId = (session?.user as any)?.id as string | undefined;

  if (!userId) {
    return (
      <div className="p-8 text-center text-slate-600">
        Authentication required to view student resources.
      </div>
    );
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) {
    return <div className="p-8 text-center text-slate-500">School not found.</div>;
  }

  const student = await prisma.student.findFirst({
    where: { userId, companyId: company.id },
    include: {
      enrolledCourses: { select: { courseId: true } },
      StudentAcademicLevel: {
        orderBy: { assignedAt: "desc" },
        take: 1,
        select: { classRoomId: true },
      },
    },
  });

  const enrolledCourseIds = student?.enrolledCourses?.map((e) => e.courseId) || [];
  const classroomId = student?.StudentAcademicLevel?.[0]?.classRoomId;

  let classroomCourseIds: string[] = [];
  if (classroomId) {
    const classroomAssignments = await prisma.courseEducatorAssignment.findMany({
      where: { classRoomId: classroomId },
      select: { courseId: true },
    });
    classroomCourseIds = classroomAssignments.map((ca) => ca.courseId);
  }

  const accessibleCourseIds = Array.from(new Set([...enrolledCourseIds, ...classroomCourseIds]));

  const materials =
    accessibleCourseIds.length > 0
      ? await prisma.courseMaterial.findMany({
        where: {
          companyId: company.id,
          courseId: { in: accessibleCourseIds },
        },
        include: {
          course: { select: { title: true, code: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      })
      : [];

  return (
    <div className="p-6 md:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpenIcon className="w-7 h-7 text-teal-600" />
            Student Learning Resources
          </h1>
          <p className="text-sm text-slate-500">{company.name}</p>
        </div>
        <Link
          href={`/admin/${slug}/student-portal`}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
        >
          Open AI Learning Portal →
        </Link>
      </div>

      {materials.length === 0 ? (
        <div className="p-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <BookOpenIcon className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="font-semibold text-slate-700 dark:text-slate-200">No learning materials uploaded yet</p>
          <p className="text-xs text-slate-500">Course notes, handouts, and study guides shared by teachers will appear here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {materials.map((m) => (
            <div
              key={m.id}
              className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                  {m.course?.title || "General Resource"}
                </span>
                <h2 className="font-bold text-slate-900 dark:text-white text-sm">{m.title}</h2>
                {m.description && (
                  <p className="text-xs text-slate-500 line-clamp-2">{m.description}</p>
                )}
              </div>
              {m.fileUrl && (
                <a
                  href={m.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Open Material <ArrowTopRightOnSquareIcon className="w-4 h-4" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
