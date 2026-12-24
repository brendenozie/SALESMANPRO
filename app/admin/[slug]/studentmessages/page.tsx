import React from "react";
import Link from "next/link";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { ChatBubbleBottomCenterTextIcon, MegaphoneIcon, ArrowLeftIcon } from "@heroicons/react/24/outline";
import CollaborationPanel from "@/components/learning/CollaborationPanel";

export default async function StudentMessagesPage({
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
        Authentication required to view student messages.
      </div>
    );
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) {
    return <div className="p-8 text-center text-slate-500">School not found.</div>;
  }
  await requireAdminPage(company, "studentmessages");

  const student = await prisma.student.findFirst({
    where: { userId, companyId: company.id },
    include: {
      StudentAcademicLevel: {
        orderBy: { assignedAt: "desc" },
        take: 1,
        select: { academicLevelId: true },
      },
    },
  });

  const academicLevelId = student?.StudentAcademicLevel?.[0]?.academicLevelId;

  const announcements = await prisma.announcement.findMany({
    where: {
      companyId: company.id,
      status: "PUBLISHED",
      OR: [
        { audience: "ALL" },
        { audience: "STUDENT" },
        ...(student ? [{ targetStudentIds: { has: student.id } }] : []),
        ...(academicLevelId
          ? [{ audience: "ACADEMIC_LEVEL", targetAcademicLevelIds: { has: academicLevelId } }]
          : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 25,
    select: {
      id: true,
      title: true,
      content: true,
      createdAt: true,
    },
  });

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href={`/admin/${slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline mb-2"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            Back to Learning Home
          </Link>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ChatBubbleBottomCenterTextIcon className="w-7 h-7 text-indigo-600" />
            School Messages &amp; Announcements
          </h1>
          <p className="text-sm text-slate-500">{company.name}</p>
        </div>
        <Link
          href={`/admin/${slug}?tab=coach`}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
        >
          Open AI Study Coach →
        </Link>
      </div>

      {announcements.length === 0 ? (
        <div className="p-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <MegaphoneIcon className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="font-semibold text-slate-700 dark:text-slate-200">No announcements yet</p>
          <p className="text-xs text-slate-500">School notices and class messages will appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.map((a) => (
            <div
              key={a.id}
              className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-slate-900 dark:text-white text-sm">{a.title}</h2>
                <span className="text-[11px] text-slate-400">
                  {new Date(a.createdAt).toLocaleDateString()}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">
                {a.content}
              </p>
            </div>
          ))}
        </div>
      )}

      <CollaborationPanel companyId={company.id} contextType="SCHOOL" />
    </div>
  );
}
