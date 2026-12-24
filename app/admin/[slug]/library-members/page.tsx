import LibraryMembersClient from "./LibraryMembersClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default async function LibraryMembersPage({ params }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const slug = resolvedParams?.slug;
  const session = await getAuthSession();

  // Safely resolve the exact same identifier used in AdminStoreLayout
  const identifier = slug || session?.user?.id || "";

  // Retrieve the memoized company data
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
  await requireAdminPage(company, "library-members");

  const companyId = company.id;

  let rawMembers: any[] = [];
  try {
    rawMembers = await prisma.libraryMember.findMany({
      where: { companyId },
      include: {
        student: true,
        educator: { include: { user: true } },
        libraryIssuances: {
          include: {
            fines: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  } catch (err: any) {
    console.error("[LibraryMembersPage] Error with libraryIssuances include, falling back:", err?.message || err);
    try {
      rawMembers = await prisma.libraryMember.findMany({
        where: { companyId },
        include: {
          student: true,
          educator: { include: { user: true } },
        },
        orderBy: { createdAt: "desc" },
      });
    } catch (fallbackErr: any) {
      console.error("[LibraryMembersPage] Total query error:", fallbackErr?.message || fallbackErr);
      rawMembers = [];
    }
  }

  const members = (rawMembers || []).map((m: any) => ({
    ...m,
    issuances: m.libraryIssuances || m.issuances || [],
  }));

  return (
    <LibraryMembersClient
      initialMembers={JSON.parse(JSON.stringify(members))}
      schoolId={companyId}
    />
  );
}
