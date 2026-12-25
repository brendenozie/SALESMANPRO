import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import { teachersOfStudent } from "@/lib/school/communication";
import { visibleAnnouncements } from "@/lib/school/portalAccess";
import MessagesClientPage from "./MessagesClientPage";

export const dynamic = "force-dynamic";

/** A parent's messages with the school about each child, and the school's notices to them. */
export default async function ParentMessagesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "parentmessages");
  const userId = ((await getAuthSession())?.user as any)?.id as string;

  const parent = await prisma.parent.findFirst({
    where: { userId, companyId: company.id },
    select: {
      id: true,
      children: {
        orderBy: { firstName: "asc" },
        select: {
          id: true, firstName: true, lastName: true, currentClass: true,
          StudentAcademicLevel: { select: { academicLevelId: true } },
          enrolledCourses: { select: { courseId: true } },
        },
      },
    },
  });
  const children = parent?.children || [];
  const [teachers, notices] = await Promise.all([
    Promise.all(children.map((c) => teachersOfStudent(c.id, company.id))),
    parent
      ? prisma.announcement.findMany({
          where: visibleAnnouncements(company.id, {
            parentId: parent.id,
            studentIds: children.map((c) => c.id),
            levels: children.flatMap((c) => c.StudentAcademicLevel.map((l) => l.academicLevelId)),
            courses: children.flatMap((c) => c.enrolledCourses.map((e) => e.courseId)),
          }),
          orderBy: { publishedAt: "desc" },
          take: 20,
          select: { id: true, title: true, summary: true, content: true, publishedAt: true },
        })
      : Promise.resolve([]),
  ]);

  return (
    <MessagesClientPage
      threads={children.map((c, i) => ({
        studentId: c.id,
        childName: `${c.firstName} ${c.lastName}`.trim(),
        className: c.currentClass || "",
        teachers: teachers[i].map((t) => ({ name: t.name, role: t.role })),
      }))}
      notices={JSON.parse(JSON.stringify(notices))}
    />
  );
}
