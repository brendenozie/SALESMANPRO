import LibraryBooksClient from "./LibraryBooksClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function LibraryBooksPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  // Safely resolve the exact same identifier used in AdminStoreLayout
  const identifier = slug || (session?.user as any)?.id || "";

  // Retrieve the memoized company data
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "library-books");

  const companyId = company.id;

  let books: any[] = [];
  try {
    books = await prisma.libraryBook.findMany({
      where: { companyId },
      include: {
        category: {
          select: { id: true, name: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  } catch (err: any) {
    console.error("[LibraryBooksPage] Error with category include, falling back:", err?.message || err);
    try {
      books = await prisma.libraryBook.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
      });
    } catch (fallbackErr: any) {
      console.error("[LibraryBooksPage] Total query error:", fallbackErr);
      books = [];
    }
  }

  return (
    <LibraryBooksClient
      initialBooks={JSON.parse(JSON.stringify(books))}
      schoolId={companyId}
    />
  );
}
