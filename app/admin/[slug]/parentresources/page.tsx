import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import ResourcesClientPage from "./ResourcesClientPage";

export const dynamic = "force-dynamic";

/** The learning materials teachers uploaded for the subjects of a parent's children. */
export default async function ParentResourcesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "parentresources");
  const userId = ((await getAuthSession())?.user as any)?.id as string;

  const children = await prisma.student.findMany({
    where: { companyId: company.id, parent: { is: { userId, companyId: company.id } } },
    select: { enrolledCourses: { select: { courseId: true } }, StudentAcademicLevel: { select: { academicLevelId: true } } },
  });
  const materials = await prisma.courseMaterial.findMany({
    where: {
      course: {
        companyId: company.id,
        OR: [
          { id: { in: children.flatMap((c) => c.enrolledCourses.map((e) => e.courseId)) } },
          { academicLevels: { some: { academicLevelId: { in: children.flatMap((c) => c.StudentAcademicLevel.map((l) => l.academicLevelId)) } } } },
        ],
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, title: true, description: true, type: true, fileUrl: true, linkUrl: true, course: { select: { title: true } } },
  });

  return (
    <div className="p-4 sm:p-8 space-y-8 max-w-7xl mx-auto min-h-screen">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Resource Center</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">Learning materials shared by your children&apos;s teachers.</p>
      </div>
      <ResourcesClientPage
        adminSlug={company.slug || slug}
        resources={materials
          .map((m) => ({ id: m.id, title: m.title, description: m.description || "", type: String(m.type), subject: m.course.title, url: m.fileUrl || m.linkUrl }))
          .filter((m): m is typeof m & { url: string } => Boolean(m.url))}
      />
    </div>
  );
}
