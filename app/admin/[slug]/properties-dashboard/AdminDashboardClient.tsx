"use client";

import React, { useState, useEffect } from "react";
import {
  BuildingOfficeIcon,
  ChatBubbleLeftRightIcon,
  CheckCircleIcon,
  ClockIcon,
  StarIcon,
  NewspaperIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface AdminDashboardClientProps {
  companyId: string;
  slug: string;
}

export default function AdminDashboardClient({ companyId, slug }: AdminDashboardClientProps) {
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const target = encodeURIComponent(slug || companyId);
        const res = await fetch(`${apiBaseUrl}/admin/dashboard/real-estate/${target}`);
        const json = await res.json();
        if (!res.ok || json?.success === false) {
          throw new Error(json?.message || "Failed to fetch dashboard data");
        }
        setDashboardData(json?.data ?? json);
      } catch (err: any) {
        setError(err.message || "Failed to load dashboard data.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchDashboardData();
  }, [companyId, slug]);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-full min-h-[500px] font-sans bg-slate-50 dark:bg-slate-950">
        <div className="animate-spin rounded-full h-12 w-12 border-t-4 border-b-4 border-teal-500" />
        <p className="ml-4 text-lg text-slate-600 dark:text-slate-300">Loading Dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl shadow-sm font-sans">
        <h2 className="text-xl font-bold mb-2">Error Loading Dashboard</h2>
        <p>{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 px-4 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  const recentActivities = dashboardData?.recentActivities || [];
  const popularProperties = [...(dashboardData?.popularProperties || [])].sort(
    (a: any, b: any) => (b.views || 0) - (a.views || 0)
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-screen font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Real Estate Overview
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Quick overview of your real estate operations.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/admin/${slug}`}
            className="inline-flex items-center px-4 py-2.5 border border-slate-200 dark:border-slate-700 text-sm font-semibold rounded-xl text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Command Center
          </Link>
          <Link
            href={`/admin/${slug}/properties`}
            className="inline-flex items-center px-5 py-2.5 text-sm font-semibold rounded-xl shadow-sm text-white bg-teal-600 hover:bg-teal-700 transition-colors"
          >
            <BuildingOfficeIcon className="-ml-1 mr-2 h-5 w-5" aria-hidden="true" />
            Manage Properties
          </Link>
        </div>
      </div>

      {/* Overview Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <DashboardCard
          title="Total Properties"
          value={dashboardData?.totalProperties ?? 0}
          icon={<BuildingOfficeIcon className="h-7 w-7 text-indigo-600 dark:text-indigo-400" />}
          description="Across all listings"
          href={`/admin/${slug}/properties`}
        />
        <DashboardCard
          title="Active Listings"
          value={dashboardData?.activeListings ?? 0}
          icon={<CheckCircleIcon className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />}
          description="Currently published & available"
          href={`/admin/${slug}/properties`}
        />
        <DashboardCard
          title="Pending Offers"
          value={dashboardData?.pendingSales ?? 0}
          icon={<ClockIcon className="h-7 w-7 text-amber-600 dark:text-amber-400" />}
          description="Pending or accepted offers"
          href={`/admin/${slug}/properties-offers`}
        />
        <DashboardCard
          title="New Inquiries (Today)"
          value={dashboardData?.newInquiriesToday ?? 0}
          icon={<ChatBubbleLeftRightIcon className="h-7 w-7 text-teal-600 dark:text-teal-400" />}
          description="Recent client messages"
          href={`/admin/${slug}/properties-inquiries`}
        />
      </div>

      {/* Recent Activity & Popular Properties */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <NewspaperIcon className="h-5 w-5 text-sky-500" /> Recent Activities
          </h3>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentActivities.map((activity: any) => (
              <li key={activity.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-slate-800 dark:text-slate-100 font-medium truncate">
                    {activity.type}:{" "}
                    <span className="text-slate-600 dark:text-slate-400">{activity.description}</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {new Date(activity.date).toLocaleString()}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          {recentActivities.length === 0 && (
            <p className="text-slate-500 dark:text-slate-400 text-center py-6 text-sm">
              No recent activities to display.
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <StarIcon className="h-5 w-5 text-amber-500" /> Popular Properties
          </h3>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {popularProperties.map((prop: any) => (
              <li key={prop.id} className="py-3 flex items-center justify-between gap-3">
                <p className="text-sm text-slate-800 dark:text-slate-100 font-medium truncate">{prop.title}</p>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 shrink-0">
                  {prop.views} Views
                </span>
              </li>
            ))}
          </ul>
          {popularProperties.length === 0 && (
            <p className="text-slate-500 dark:text-slate-400 text-center py-6 text-sm">
              No popular properties yet.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

interface DashboardCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  description: string;
  href: string;
}

const DashboardCard: React.FC<DashboardCardProps> = ({ title, value, icon, description, href }) => (
  <Link
    href={href}
    className="p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-500/50 transition-all duration-200 block"
  >
    <div className="flex items-center">
      <div className="flex-shrink-0 bg-slate-100 dark:bg-slate-800 rounded-xl p-3 mr-4">
        {icon}
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{title}</p>
        <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-0.5">{value}</p>
      </div>
    </div>
    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{description}</p>
  </Link>
);
