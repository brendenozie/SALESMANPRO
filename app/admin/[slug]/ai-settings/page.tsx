import { notFound, redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import AiSettingsClient from "./AiSettingsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function StoreAiSettingsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  if (!(session?.user as any)?.id) {
    redirect(`/auth/signin?callbackUrl=/admin/${slug}/ai-settings`);
  }

  const identifier = slug || (session?.user as any)?.id;
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    notFound();
  }
  await requireAdminPage(company, "ai-settings");

  return (
    <AiSettingsClient
      companyId={company.id}
      storeSlug={company.slug || slug}
      storeName={company.name || "Store"}
      initialCreditBalance={company.aiCreditBalance ?? 0}
      userEmail={(session?.user as any)?.email || ""}
    />
  );
}
