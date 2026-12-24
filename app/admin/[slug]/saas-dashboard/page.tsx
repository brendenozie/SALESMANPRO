import React from "react";
import DashboardClient from "./DashboardClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getSaaSDashboardData } from "@/lib/saas/saasDashboardService";

export interface DashboardStats {
  totalUsers: number;
  activeSubscriptions: number;
  monthlyRevenue: number;
  newSignupsToday: number;
  churnRate: number;
  mrrGrowth: number;
}

export interface RecentActivity {
  id: string;
  type: string;
  description: string;
  timestamp: string;
  link?: string;
}

export interface LatestReview {
  id: string;
  user: string;
  rating: number;
  comment: string;
  timestamp: string;
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export default async function DashboardPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500 font-semibold">Company not found</div>;
  }
  await requireAdminPage(company, "saas-dashboard");

  const data = await getSaaSDashboardData(company.id, "30d");

  const stats: DashboardStats = {
    totalUsers: data.metrics.totalCustomers,
    activeSubscriptions: data.metrics.activeSubscriptions,
    monthlyRevenue: data.metrics.monthlyRevenue,
    newSignupsToday: data.metrics.newSignupsToday,
    churnRate: data.metrics.churnRate,
    mrrGrowth: data.metrics.mrrGrowth,
  };

  return (
    <DashboardClient
      companyId={company.id}
      companyName={data.companyName}
      currency={data.currency}
      stats={stats}
      recentActivities={data.recentActivities}
      latestReviews={data.latestReviews}
    />
  );
}
