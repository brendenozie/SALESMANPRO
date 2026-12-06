import React from "react";
import AdminGalleryManager from "./AdminGalleryManager";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function GalleryPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="p-8 text-center text-slate-600 dark:text-slate-400">
        Company not found
      </div>
    );
  }

  return <AdminGalleryManager companyId={company.id} slug={company.slug || slug} />;
}
