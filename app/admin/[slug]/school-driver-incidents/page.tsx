// app/driver/incidents/page.tsx
import React from "react";
import IncidentsClient from "./IncidentsClient";
import { cookies } from "next/headers";
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function IncidentsPage({ params }: PageProps) {
  let incidentHistory = [];
  const cookieHeader = (await cookies()).toString();

    const { slug } = await params;
  
    const session = await getAuthSession();
  
    // 1. Safely resolve the exact same identifier used in AdminStoreLayout
    const identifier = slug || session?.user?.id || '';
  
    // 2. Retrieve the memoized company data (no extra DB cost)
    const company = await findCompanyCached(identifier, "page");
  
    if (!company) {
      return <div>Company not found</div>;
    }
    await requireAdminPage(company, "school-driver-incidents");
  
    // Use the actual database ID for your API calls, ensuring consistency
    const companyId = company.id;

  try {
    const res = await fetch(`${apiBaseUrl}/driver/incidents/today`, {
      cache: 'no-store',
      headers: { Cookie: cookieHeader },
    });

    if (res.ok) {
      const rawData = await res.json();
      incidentHistory = rawData.data;
    }
  } catch (err) {
    console.error("Failed to fetch incidents", err);
  }

  return <IncidentsClient initialIncidents={incidentHistory} />;
}