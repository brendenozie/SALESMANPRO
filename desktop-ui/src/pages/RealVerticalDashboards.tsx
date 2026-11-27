import React, { Suspense, useEffect, useState } from "react";
import { localFetch, DashboardSummary } from "../lib/localApi";
import { useRuntime } from "../context/RuntimeContext";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { DashboardPage } from "./DashboardPage";

const EcomDashboardClient = React.lazy(() => import("@/components/admin/EcomDashboardClient"));
const HealthcareDashboardClient = React.lazy(() => import("@/components/admin/HealthcareDashboardClient"));
const RestaurantDashboardClient = React.lazy(() => import("@/components/admin/RestaurantDashboardClient"));
const PrincipalDashboard = React.lazy(() => import("@/components/admin/PrincipalDashboard"));
const EducationDashboardClient = React.lazy(() => import("@/components/admin/EducationDashboardClient"));
const FitnessDashboardClient = React.lazy(() => import("@/components/admin/FitnessDashboardClient"));
const PropertyManagementDashboardClient = React.lazy(() => import("@/components/admin/PropertyManagementDashboardClient"));
const BarbershopDashboardClient = React.lazy(() => import("@/components/admin/BarbershopDashboardClient"));
const FinanceDashboardClient = React.lazy(() => import("@/components/admin/FinanceDashboardClient"));
const ServiceProviderDashboard = React.lazy(() => import("@/components/admin/ServiceProviderDashboard"));

function LoadingSpinner({ label = "Loading dashboard..." }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-slate-400">
      <div className="animate-spin h-10 w-10 mb-3 rounded-full border-4 border-amber-200/30 border-t-amber-500" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function RealDynamicDashboardWrapper({ forcedVertical }: { forcedVertical?: string }) {
  const { session } = useRuntime();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ summary: DashboardSummary }>("/api/local/dashboard/summary")
      .then((d) => setSummary(d.summary))
      .catch(() => null)
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) {
    return <LoadingSpinner label="Loading SalesmanPro Workspace..." />;
  }

  const slug = session?.company?.slug || session?.company?.id || "store";
  const companyId = session?.company?.id || slug;
  const companyName = session?.company?.name || "SalesmanPro Store";
  const currency = session?.company?.currency || "KES";
  const rawCategory = (forcedVertical || session?.company?.category || "e-commerce").trim().toLowerCase();

  let content: React.ReactNode;

  if (
    rawCategory.includes("health") ||
    rawCategory.includes("clinic") ||
    rawCategory.includes("hospital") ||
    rawCategory.includes("medical") ||
    rawCategory.includes("pharmacy")
  ) {
    content = (
      <HealthcareDashboardClient
        slug={slug}
        metrics={{
          totalActivePatients: summary?.totalCustomers ?? 0,
          upcomingAppointments: 0,
          unsignedDocuments: summary?.pendingSyncCount ?? 0,
          activePhysicians: 1,
          todaysRevenue: summary?.todaySalesTotal ?? 0,
        }}
        criticalAlerts={[]}
        recentActivities={[]}
        charts={{ patientFlow: { inflow: [0, 0, 0, 0, 0, 0, summary?.todayOrderCount ?? 0], capacity: [40, 40, 40, 40, 40, 40, 40] } }}
      />
    );
  } else if (
    rawCategory.includes("restaurant") ||
    rawCategory.includes("food") ||
    rawCategory.includes("cafe") ||
    rawCategory.includes("hotel")
  ) {
    content = (
      <RestaurantDashboardClient
        slug={slug}
        currency={currency}
        metrics={{
          totalOrders: summary?.todayOrderCount ?? 0,
          activeDeliveries: 0,
          menuItems: summary?.totalProducts ?? 0,
          revenueToday: summary?.todaySalesTotal ?? 0,
        }}
        tasks={[]}
        charts={{
          dailyOrdersVolume: [{ hour: "Today", orders: summary?.todayOrderCount ?? 0 }],
          revenueTrends: [{ day: "Today", revenue: summary?.todaySalesTotal ?? 0 }],
        }}
      />
    );
  } else if (
    rawCategory === "school" ||
    rawCategory === "schools" ||
    rawCategory.includes("school") ||
    rawCategory.includes("academy") ||
    rawCategory.includes("college") ||
    rawCategory.includes("kindergarten") ||
    rawCategory.includes("daycare") ||
    rawCategory.includes("education")
  ) {
    if (rawCategory.includes("online courses") || rawCategory.includes("training institute")) {
      content = (
        <EducationDashboardClient
          slug={slug}
          companyId={companyId}
          companyName={companyName}
          metrics={{
            totalCourses: summary?.totalProducts ?? 0,
            totalStudents: summary?.totalCustomers ?? 0,
            totalInstructors: 1,
            revenueThisMonth: summary?.todaySalesTotal ?? 0,
          }}
          tasks={[]}
          pendingApprovals={[]}
        />
      );
    } else {
      content = (
        <PrincipalDashboard
          adminSlug={slug}
          data={{
            principalStats: [
              { title: "Students & Records", value: String(summary?.totalCustomers ?? 0), description: "Cached locally", color: "bg-blue-50" },
              { title: "Catalog & Fee Items", value: String(summary?.totalProducts ?? 0), description: "Active items", color: "bg-green-50" },
              { title: "Today's Collections", value: `${currency} ${(summary?.todaySalesTotal ?? 0).toLocaleString()}`, description: `${summary?.todayOrderCount ?? 0} receipts`, color: "bg-purple-50" },
              { title: "Pending Sync Ops", value: String(summary?.pendingSyncCount ?? 0), description: "Local outbox", color: "bg-yellow-50" },
            ],
            quickActions: [
              { label: "Students", href: `/admin/${slug}/students` },
              { label: "Fee Management", href: `/admin/${slug}/fee` },
              { label: "Attendance", href: `/admin/${slug}/attendance` },
              { label: "Exams", href: `/admin/${slug}/exams` },
            ],
            trendData: {
              series: [{ name: "Collections", data: [0, 0, 0, 0, 0, summary?.todaySalesTotal ?? 0] }],
              categories: ["Mon", "Tue", "Wed", "Thu", "Fri", "Today"],
            },
            impactReport: [],
            announcements: [],
          }}
        />
      );
    }
  } else if (rawCategory.includes("fitness") || rawCategory.includes("gym") || rawCategory.includes("wellness")) {
    content = <FitnessDashboardClient slug={slug} />;
  } else if (rawCategory.includes("property") || rawCategory.includes("real estate") || rawCategory.includes("rental")) {
    content = (
      <PropertyManagementDashboardClient
        slug={slug}
        companyId={companyId}
        companyName={companyName}
      />
    );
  } else if (
    rawCategory.includes("barber") ||
    rawCategory.includes("salon") ||
    rawCategory.includes("spa") ||
    rawCategory.includes("beauty")
  ) {
    content = (
      <BarbershopDashboardClient
        slug={slug}
        companyId={companyId}
        companyName={companyName}
      />
    );
  } else if (rawCategory.includes("finance") || rawCategory.includes("legal") || rawCategory.includes("accounting")) {
    content = (
      <FinanceDashboardClient
        slug={slug}
        currency={currency}
        companyName={companyName}
        metrics={{
          totalClients: summary?.totalCustomers ?? 0,
          activeContracts: 0,
          pendingInvoices: summary?.pendingSyncCount ?? 0,
          revenueThisMonth: summary?.todaySalesTotal ?? 0,
          scheduledMeetings: 0,
        }}
        tasks={[]}
        charts={{
          caseDistribution: [],
          revenueGrowth: [0, 0, 0, 0, 0, summary?.todaySalesTotal ?? 0],
        }}
      />
    );
  } else if (rawCategory.includes("service")) {
    content = <ServiceProviderDashboard slug={slug} />;
  } else {
    content = (
      <EcomDashboardClient
        slug={slug}
        companyId={companyId}
        companyName={companyName}
        currency={currency}
        totalProducts={summary?.totalProducts ?? 0}
        todaySales={summary?.todaySalesTotal ?? 0}
        completedOrdersToday={summary?.todayOrderCount ?? 0}
        averageOrderValueToday={
          summary && summary.todayOrderCount > 0 ? summary.todaySalesTotal / summary.todayOrderCount : 0
        }
        totalRevenueMonth={summary?.todaySalesTotal ?? 0}
        totalClients={summary?.totalCustomers ?? 0}
        lowStock={summary?.lowStockCount ?? 0}
        hasPaymentConfig={true}
      />
    );
  }

  return (
    <ErrorBoundary fallback={<DashboardPage />}>
      <Suspense fallback={<LoadingSpinner label="Rendering SalesmanPro Dashboard..." />}>
        {content}
      </Suspense>
    </ErrorBoundary>
  );
}
