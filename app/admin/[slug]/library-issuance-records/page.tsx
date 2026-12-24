import IssuanceRecordsClient from "./IssuanceRecordsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default async function LibraryIssuancePage({ params }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const slug = resolvedParams?.slug;
  const session = await getAuthSession();

  // Safely resolve the exact same identifier used in AdminStoreLayout
  const identifier = slug || session?.user?.id || "";

  // Retrieve the memoized company data
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "library-issuance-records");

  const companyId = company.id;

  let initialRecords: any[] = [];
  let books: any[] = [];
  let members: any[] = [];

  try {
    const results = await Promise.all([
      prisma.libraryIssuance.findMany({
        where: { companyId },
        include: {
          book: true,
          libraryMember: {
            include: {
              student: true,
              educator: { include: { user: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }).catch((e) => {
        console.error("[LibraryIssuancePage] records query error:", e);
        return [];
      }),
      prisma.libraryBook.findMany({
        where: { companyId },
        include: {
          category: { select: { id: true, name: true } },
        },
        orderBy: { title: "asc" },
      }).catch((e) => {
        console.error("[LibraryIssuancePage] books query error:", e);
        return [];
      }),
      prisma.libraryMember.findMany({
        where: { companyId },
        include: {
          student: true,
          educator: { include: { user: true } },
        },
        orderBy: { createdAt: "desc" },
      }).catch((e) => {
        console.error("[LibraryIssuancePage] members query error:", e);
        return [];
      }),
    ]);
    initialRecords = results[0];
    books = results[1];
    members = results[2];
  } catch (err: any) {
    console.error("[LibraryIssuancePage] Overall query error:", err);
  }

  return (
    <IssuanceRecordsClient 
      initialRecords={JSON.parse(JSON.stringify(initialRecords || []))} 
      books={JSON.parse(JSON.stringify(books || []))} 
      members={JSON.parse(JSON.stringify(members || []))} 
      schoolId={companyId} 
    />
  );
}
