import React from "react";
import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import AdminGhubaOrdersCoordination from "@/components/ghuba/orders/AdminGhubaOrdersCoordination";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ orderId?: string; search?: string }>;
}

export default async function GhubaAdminOrdersPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const orderId = resolvedSearchParams.orderId || "";
  const search = resolvedSearchParams.search || "";
  const session = await getAuthSession();
  const user = session?.user as any;

  if (!user?.id) {
    redirect(
      "https://auth.salesmanpro.store/signin?callbackUrl=" +
        encodeURIComponent(`https://salesmanpro.store/admin/${slug}/marketplace-gh/orders`)
    );
  }

  const role = String(user.role || "").toUpperCase();

  // Ghuba marketplace admin verification
  if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
    redirect("/unauthorized?reason=forbidden");
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black p-4 md:p-8 font-sans">
      <div className="max-w-7xl mx-auto">
        <AdminGhubaOrdersCoordination
          slug={slug}
          initialOrderId={orderId}
          initialSearch={search}
        />
      </div>
    </div>
  );
}

