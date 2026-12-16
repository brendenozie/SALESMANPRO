import React from "react";
import AdminCheckinClient from "./AdminCheckinClient";
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { serverFetchJson } from '@/lib/api/serverFetch';

type Event = {
  id: string;
  title: string;
  startDateTime: string;
};

interface Props {
  params: Promise<{ slug: string }>;
}

export default async function AdminCheckinPage({ params }: Props) {
  const { slug } = await params;

  const session = await getAuthSession();

  // 1. Safely resolve the exact same identifier used in AdminStoreLayout
  const identifier = slug || session?.user?.id || '';

  // 2. Retrieve the memoized company data (no extra DB cost)
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }

  // Use the actual database ID for your API calls, ensuring consistency
  const companyId = company.id;

  let initialEvents: Event[] = [];
  let error: string | null = null;

  try {
    const res = await serverFetchJson<any>(
      `/api/admin/events?companyId=${encodeURIComponent(companyId)}`,
      { revalidate: 15 }
    );

    if (!res.ok) {
      throw new Error(res.message || res.error || `HTTP error! status: ${res.status}`);
    }

    const rawList = Array.isArray(res.data)
      ? res.data
      : (res.data?.events || []);
    initialEvents = rawList as Event[];
  } catch (err: any) {
    console.error("[AdminCheckinPage] Synchronization error:", err);
    error = "Failed to synchronize upcoming scheduled records with the entrance workspace.";
  }
  
  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-rose-600 dark:text-rose-400 flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="max-w-md p-6 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-500/20 rounded-2xl shadow-lg">
          <h1 className="text-2xl font-black mb-2 text-slate-900 dark:text-white">Synchronization Error</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mb-4">{error}</p>
        </div>
      </div>
    );
  }

  return <AdminCheckinClient adminSlug={companyId} initialEvents={initialEvents} />;
}