import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import PayoutsClient from "./PayoutsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function InstructorPayoutsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  if (!session?.user?.id) {
    redirect(`/signin?callbackUrl=/admin/${slug}/payouts`);
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) {
    return <div className="p-8 text-slate-500">Academy not found.</div>;
  }
  await requireAdminPage(company, "payouts");

  const userRole = (session.user as any)?.role?.toUpperCase() || "";
  const taxonomy = resolveVerticalTaxonomy(company, slug, userRole);

  if (taxonomy.educationModel === "SCHOOL" && userRole !== "SUPER_ADMIN") {
    return (
      <div className="p-8 max-w-xl mx-auto mt-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Instructor Payouts Not Enabled
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          This workspace is configured as a School Management (SMS) institution.
        </p>
        <Link
          href={`/admin/${slug}`}
          className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <PayoutsClient
      slug={slug}
      companyId={company.id}
      companyName={company.name || ""}
      currency={company.currency || "KES"}
    />
  );
}
