// app/admin/[adminSlug]/trips/history/page.tsx
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { notFound } from "next/navigation";
import React from "react";
import TripHistoryClient from "./TripHistoryClient";
import { cookies } from "next/headers";

import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default async function TripHistoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug: adminSlug } = await params;
  const company = await findCompanyCached(adminSlug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "school-driver-trips/history");
  let historyData = [];
  const cookieHeader = (await cookies()).toString();

    // const { slug } = await params;
  
    // const session = await getAuthSession();
  
    // // 1. Safely resolve the exact same identifier used in AdminStoreLayout
    // const identifier = slug || session?.user?.id || '';
  
    // // 2. Retrieve the memoized company data (no extra DB cost)
    // const company = await findCompanyCached(identifier, "page");
  
    // if (!company) {
    //   return <div>Company not found</div>;
    // }
  
    // // Use the actual database ID for your API calls, ensuring consistency
    // const companyId = company.id;

  try {
    const res = await fetch(`${apiBaseUrl}/admin/trips/history?driverId=${adminSlug}`, {
      next: { revalidate: 3600 }, // Cache for 1 hour, history doesn't change fast
      headers: { Cookie: cookieHeader },
    });

    if (res.ok) {
      const rawData = await res.json();
      historyData = rawData.data;
    }
  } catch (err) {
    console.error("Failed to fetch trip history", err);
  }

  return <TripHistoryClient adminSlug={adminSlug} initialHistory={historyData} />;
}