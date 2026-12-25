import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import { getChildClasses } from "@/lib/school/childClasses";
import GradesClientPage from "./GradesClientPage";

export const dynamic = "force-dynamic";

/** Each child's released marks by subject. The address may name one of the parent's own children. */
export default async function ParentGradesPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ child?: string }> }) {
  const { slug } = await params;
  const { child: wanted } = await searchParams;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "parentgrades");
  const userId = ((await getAuthSession())?.user as any)?.id as string;

  const children = await prisma.student.findMany({
    where: { companyId: company.id, parent: { is: { userId, companyId: company.id } } },
    orderBy: { firstName: "asc" },
    select: { id: true, firstName: true, lastName: true },
  });
  const child = children.find((c) => c.id === wanted) || children[0];
  const data = child ? await getChildClasses({ ...child, companyId: company.id }) : null;

  return (
    <GradesClientPage
      adminSlug={company.slug || slug}
      siblings={children.map((c) => ({ id: c.id, name: `${c.firstName} ${c.lastName}`.trim() }))}
      childId={child?.id || null}
      subjects={(data?.enrolledClasses || [])
        .filter((c) => c.currentPercent !== null)
        .map((c) => ({ id: c.id, name: c.name, teacher: c.teacher, grade: c.currentGrade, percent: c.currentPercent as number, latest: c.latestPercents, comment: c.teacherComment }))}
    />
  );
}
