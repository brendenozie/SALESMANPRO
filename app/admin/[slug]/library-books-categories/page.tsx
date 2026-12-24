import LibraryCategoriesClient from "./LibraryCategoriesClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default async function LibraryCategoriesPage({ params }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const slug = resolvedParams?.slug;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#05070A] text-slate-800 dark:text-slate-200 p-8 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-bold">School Not Found</h2>
          <p className="text-sm text-slate-500 mt-2">Could not locate the requested school organization.</p>
        </div>
      </div>
    );
  }
  await requireAdminPage(company, "library-books-categories");

  const companyId = company.id;

  let raw: any[] = [];
  try {
    raw = await prisma.libraryCategory.findMany({
      where: { companyId },
      include: {
        _count: {
          select: { libraryBooks: true },
        },
      },
      orderBy: { name: "asc" },
    });
  } catch (err: any) {
    console.error("[LibraryCategoriesPage] Error with _count include, attempting fallback query:", err?.message || err);
    try {
      raw = await prisma.libraryCategory.findMany({
        where: { companyId },
        orderBy: { name: "asc" },
      });
    } catch (fallbackErr: any) {
      console.error("[LibraryCategoriesPage] Total categories query error:", fallbackErr?.message || fallbackErr);
      raw = [];
    }
  }

  const initialCategories = (raw || []).map((c) => ({
    id: c.id,
    name: c.name || "Untitled Category",
    count: c._count?.libraryBooks || 0,
    _count: { libraryBooks: c._count?.libraryBooks || 0 },
    updatedAt: c.updatedAt
      ? typeof c.updatedAt.toISOString === "function"
        ? c.updatedAt.toISOString()
        : String(c.updatedAt)
      : new Date().toISOString(),
  }));

  return (
    <LibraryCategoriesClient
      initialCategories={JSON.parse(JSON.stringify(initialCategories))}
      schoolId={companyId}
    />
  );
}
