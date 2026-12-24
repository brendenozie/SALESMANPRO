import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import AiStudioPageClient from "./AiStudioPageClient";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function AiStudioPage({ params, searchParams }: PageProps) {
  // Await both promises for Next.js 15+ compatibility
  const { slug } = await params;
  const resolvedSearchParams = await searchParams;

  const session = await getAuthSession();
  const identifier = slug || (session?.user as any)?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-slate-500">Company configuration not found.</div>;
  }
  await requireAdminPage(company, "ai-studio");

  const userRole = String((session?.user as any)?.role || "").toUpperCase();
  if (["STUDENT", "JUNIOR", "SENIOR"].includes(userRole)) {
    redirect(`/admin/${slug}/student-portal`);
  }
  if (userRole === "PARENT") {
    redirect(`/admin/${slug}/parent-portal`);
  }
  const taxonomy = resolveVerticalTaxonomy(company, slug, userRole);

  // Detect whether this organization or logged in user is in the School / Academic domain
  const isEducational =
    taxonomy.isPhysicalSchoolCategory ||
    taxonomy.educationModel === "SCHOOL" ||
    taxonomy.educationModel === "HYBRID" ||
    [
      "HEADTEACHER",
      "HEAD_TEACHER",
      "PRINCIPAL",
      "TEACHER",
      "EDUCATOR",
      "SCHOOL_HEAD",
    ].includes(userRole);

  const initialProductContext = {
    productId: resolvedSearchParams?.productId as string | undefined,
    name: resolvedSearchParams?.name as string | undefined,
    category: resolvedSearchParams?.category as string | undefined,
    subcategory: resolvedSearchParams?.subcategory as string | undefined,
    description: resolvedSearchParams?.description as string | undefined,
    price: resolvedSearchParams?.price as string | undefined,
    imageUrl: resolvedSearchParams?.image as string | undefined,
  };

  return (
    <AiStudioPageClient
      initialProduct={initialProductContext}
      companyId={company.id}
      slug={slug}
      isEducational={isEducational}
    />
  );
}