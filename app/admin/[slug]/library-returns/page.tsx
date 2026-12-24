import LibraryReturnsPageClient from "./LibraryReturnsPageClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default async function LibraryReturnsPage({ params }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const slug = resolvedParams?.slug;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "library-returns");

  const companyId = company.id;

  let raw: any[] = [];
  try {
    raw = await prisma.libraryIssuance.findMany({
      where: { companyId, status: "RETURNED" },
      include: {
        book: true,
        libraryMember: {
          include: {
            student: true,
            educator: { include: { user: true } },
          },
        },
      },
      orderBy: { returnDate: "desc" },
      take: 50,
    });
  } catch (err: any) {
    console.error("[LibraryReturnsPage] Query error:", err?.message || err);
    raw = [];
  }

  const initialHistory = (raw || []).map((iss: any) => {
    const member = iss.libraryMember;
    const memberName = member?.student
      ? `${member.student.firstName} ${member.student.lastName}`
      : member?.educator?.user?.name || "Library Member";

    return {
      id: iss.id,
      bookTitle: iss.book?.title || "Unknown Book",
      member: memberName,
      returnDate: iss.returnDate ? iss.returnDate.toISOString() : new Date().toISOString(),
      condition: iss.isDamaged ? "Damaged" : "Good",
    };
  });

  return <LibraryReturnsPageClient schoolId={companyId} initialHistory={JSON.parse(JSON.stringify(initialHistory))} />;
}
