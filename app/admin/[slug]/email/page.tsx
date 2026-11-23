import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import UnifiedEmailInboxClient from "./UnifiedEmailInboxClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function UnifiedEmailInboxPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#05070A] p-8 flex items-center justify-center">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center max-w-md shadow-sm">
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">
            Workspace not found for identifier:{" "}
            <span className="font-mono text-orange-500">{identifier || "N/A"}</span>
          </p>
        </div>
      </div>
    );
  }

  return (
    <UnifiedEmailInboxClient
      slug={slug}
      companyId={company.id}
      companyName={company.name}
    />
  );
}
