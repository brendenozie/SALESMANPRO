import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import EmailBillingClient from "./EmailBillingClient";

export const dynamic = "force-dynamic";

export default async function StoreEmailBillingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || (session?.user as any)?.id || "", "page");

  if (!company) {
    return (
      <div className="p-8 text-center text-slate-500">
        Store context could not be resolved.
      </div>
    );
  }

  return (
    <EmailBillingClient
      companyId={company.id}
      storeSlug={company.slug || slug}
      companyName={company.name || "Your Store"}
    />
  );
}
