import React, { useEffect } from "react";
import { Routes, Route, Navigate, useParams, useNavigate } from "react-router-dom";
import { SessionProvider } from "next-auth/react";
import { StoreContextProvider } from "@/contexts/StoreContext";
import AdminLayout from "@/components/AdminLayout";
import { RuntimeProvider, useRuntime } from "./context/RuntimeContext";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Layout as FallbackLayout } from "./components/Layout";
import { RealDynamicDashboardWrapper } from "./pages/RealVerticalDashboards";
import {
  RealPosWrapper,
  RealInventoryWrapper,
  RealMarketplaceListingsWrapper,
  UnmappedRouteBridge,
} from "./pages/RealPages";
import CustomerFacingDisplayPage from "@/app/pos/cfd/page";
import {
  RealOrdersWrapper,
  RealCustomerOrdersWrapper,
  RealCustomersWrapper,
  RealConsumersWrapper,
  RealFinanceHubWrapper,
  RealReportsWrapper,
  RealPaymentsWrapper,
  RealQuotationsWrapper,
  RealInvoicesWrapper,
  RealStudentsWrapper,
  RealTeachersWrapper,
  RealClassesWrapper,
  RealAttendanceWrapper,
  RealFeesWrapper,
  RealFeeInvoicesWrapper,
  RealFeeTransactionsWrapper,
  RealExamsWrapper,
  RealHealthPatientsWrapper,
  RealHealthAppointmentsWrapper,
  RealHealthQueueWrapper,
  RealHealthBillingWrapper,
  RealHealthPrescriptionsWrapper,
  RealMenuWrapper,
  RealRecipesWrapper,
  RealReservationsWrapper,
  RealFloorPlanWrapper,
  RealKdsWrapper,
  RealStaffMembersWrapper,
  RealStaffAttendanceWrapper,
  RealStaffSchedulesWrapper,
  RealStaffRolesWrapper,
  RealJobCardsWrapper,
  RealServicePosWrapper,
  RealServicesCatalogWrapper,
  RealDevicesSyncSettingsWrapper,
  RealDevicesPrintingSettingsWrapper,
  RealPosHardwareSettingsWrapper,
} from "./pages/RealWave2Pages";
import { renderGeneratedAdminRoutes } from "./pages/GeneratedAdminRoutes";
import { OfflineStoresHubPage } from "./pages/OfflineStoresHubPage";
import { SyncAndHardwarePage } from "./pages/SyncAndHardwarePage";

function AdminShell({ children }: { children: React.ReactNode }) {
  const { session, switchCompany } = useRuntime();
  const { slug } = useParams();
  const navigate = useNavigate();

  const companies = session?.companies && session.companies.length > 0
    ? session.companies
    : session?.company?.id
      ? [session.company]
      : [];

  const matchedByUrl = slug
    ? companies.find(
      (c) =>
        (c.slug && c.slug.toLowerCase() === slug.toLowerCase()) ||
        c.id.toLowerCase() === slug.toLowerCase()
    )
    : undefined;

  const activeCompany = matchedByUrl || session?.company;

  useEffect(() => {
    if (matchedByUrl && session?.company?.id && matchedByUrl.id !== session.company.id) {
      void switchCompany(matchedByUrl.id);
    }
  }, [matchedByUrl, session?.company?.id, switchCompany]);

  const resolvedSlug = slug || activeCompany?.slug || activeCompany?.id || "store";
  const subscription = activeCompany?.subscription || {
    isActive: false,
    status: "INACTIVE",
    renewalDate: null,
    trialEndsAt: null,
    billingCycle: null,
    plan: null,
  };
  const storeFormData = {
    id: activeCompany?.id || resolvedSlug,
    name: activeCompany?.name || "SalesmanPro Store",
    companyName: activeCompany?.name || "SalesmanPro Store",
    slug: resolvedSlug,
    category: activeCompany?.category || "e-commerce",
    currency: activeCompany?.currency || "KES",
    logoUrl: activeCompany?.logoUrl || undefined,
    status: activeCompany?.status || "ACTIVE",
    subscription,
    subscriptionTier: subscription.plan?.name || subscription.status || "INACTIVE",
    isSubscriptionActive: Boolean(subscription.isActive),
  } as any;

  const authSession = session
    ? {
      user: {
        id: session.user?.id || "local_user",
        name: session.user?.name || "Operator",
        email: session.user?.email || "",
        role: session.user?.role || "ADMIN",
        companyId: session.company?.id || resolvedSlug,
      },
      expires: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
    }
    : null;

  return (
    <SessionProvider session={authSession}>
      <StoreContextProvider
        initialStore={storeFormData}
        userRole={session?.user?.role || "ADMIN"}
        userId={session?.user?.id || "local_user"}
      >
        <ErrorBoundary fallback={<FallbackLayout>{children}</FallbackLayout>}>
          <AdminLayout key={activeCompany?.id || resolvedSlug} params={Promise.resolve({ slug: resolvedSlug })}>{children}</AdminLayout>
        </ErrorBoundary>
        {companies.length > 1 && (
          <button
            onClick={() => navigate("/dashboards")}
            className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-full bg-slate-900/90 dark:bg-amber-500 text-white dark:text-black text-xs font-bold shadow-lg border border-slate-700 dark:border-amber-400"
            title="Switch between your stores"
          >
            Switch Store ({companies.length})
          </button>
        )}
      </StoreContextProvider>
    </SessionProvider>
  );
}

export default function App() {
  return (
    <RuntimeProvider>
      <Routes>
        <Route
          path="/pos/cfd"
          element={
            <ErrorBoundary fallback={<div className="p-8 text-center text-white bg-slate-950 min-h-screen">Customer Display Loading...</div>}>
              <CustomerFacingDisplayPage />
            </ErrorBoundary>
          }
        />
        <Route
          path="*"
          element={
            <AdminShell>
              <Routes>
                {/* Dynamic Multi-Vertical Dashboards & Multi-Store Hub */}
                <Route path="/dashboards" element={<OfflineStoresHubPage />} />
                <Route path="/" element={<RealDynamicDashboardWrapper />} />
                <Route path="/admin/:slug" element={<RealDynamicDashboardWrapper />} />

                {/* Retail POS, Inventory & Marketplace Listings */}
                <Route path="/pos" element={<RealPosWrapper />} />
                <Route path="/admin/:slug/storepos" element={<RealPosWrapper />} />
                <Route path="/admin/:slug/pos" element={<RealPosWrapper />} />
                <Route path="/admin/:slug/company-pos" element={<RealPosWrapper />} />
                <Route path="/inventory" element={<RealInventoryWrapper />} />
                <Route path="/admin/:slug/inventory" element={<RealInventoryWrapper />} />
                <Route path="/admin/:slug/mymarketplace" element={<RealMarketplaceListingsWrapper />} />
                <Route path="/admin/:slug/fitness-listings" element={<RealMarketplaceListingsWrapper />} />

                {/* Orders, Customers & Consumers */}
                <Route path="/orders" element={<RealOrdersWrapper />} />
                <Route path="/admin/:slug/orders" element={<RealOrdersWrapper />} />
                <Route path="/admin/:slug/customerorders" element={<RealCustomerOrdersWrapper />} />
                <Route path="/customers" element={<RealCustomersWrapper />} />
                <Route path="/admin/:slug/customers" element={<RealCustomersWrapper />} />
                <Route path="/admin/:slug/consumers" element={<RealConsumersWrapper />} />

                {/* Finance, Payments, Quotations, Invoices & Reports */}
                <Route path="/finance" element={<RealFinanceHubWrapper />} />
                <Route path="/admin/:slug/finance" element={<RealFinanceHubWrapper />} />
                <Route path="/admin/:slug/revenuereport" element={<RealReportsWrapper />} />
                <Route path="/admin/:slug/payments" element={<RealPaymentsWrapper />} />
                <Route path="/admin/:slug/quotations" element={<RealQuotationsWrapper />} />
                <Route path="/admin/:slug/invoices" element={<RealInvoicesWrapper />} />

                {/* School & Education */}
                <Route path="/admin/:slug/students" element={<RealStudentsWrapper />} />
                <Route path="/admin/:slug/teachers" element={<RealTeachersWrapper />} />
                <Route path="/admin/:slug/classes" element={<RealClassesWrapper />} />
                <Route path="/admin/:slug/attendance" element={<RealAttendanceWrapper />} />
                <Route path="/admin/:slug/fee" element={<RealFeesWrapper />} />
                <Route path="/admin/:slug/fee-invoices" element={<RealFeeInvoicesWrapper />} />
                <Route path="/admin/:slug/fee-transactions" element={<RealFeeTransactionsWrapper />} />
                <Route path="/admin/:slug/exams" element={<RealExamsWrapper />} />

                {/* Healthcare & Clinics */}
                <Route path="/admin/:slug/dashboarddaktari" element={<RealDynamicDashboardWrapper forcedVertical="healthcare & clinics" />} />
                <Route path="/admin/:slug/health-patients" element={<RealHealthPatientsWrapper />} />
                <Route path="/admin/:slug/health-appointments" element={<RealHealthAppointmentsWrapper />} />
                <Route path="/admin/:slug/health-queue" element={<RealHealthQueueWrapper />} />
                <Route path="/admin/:slug/health-pos" element={<RealServicePosWrapper />} />
                <Route path="/admin/:slug/health-billing" element={<RealHealthBillingWrapper />} />
                <Route path="/admin/:slug/health-prescriptions" element={<RealHealthPrescriptionsWrapper />} />

                {/* Restaurant & Hospitality */}
                <Route path="/admin/:slug/menu" element={<RealMenuWrapper />} />
                <Route path="/admin/:slug/recipes" element={<RealRecipesWrapper />} />
                <Route path="/admin/:slug/reservations" element={<RealReservationsWrapper />} />
                <Route path="/admin/:slug/settings/tables" element={<RealFloorPlanWrapper />} />
                <Route path="/admin/:slug/pos/kds" element={<RealKdsWrapper />} />
                <Route path="/pos/kds" element={<RealKdsWrapper />} />

                {/* Staff & Services */}
                <Route path="/admin/:slug/staff-members" element={<RealStaffMembersWrapper />} />
                <Route path="/admin/:slug/staff-attendance" element={<RealStaffAttendanceWrapper />} />
                <Route path="/admin/:slug/staff-schedules" element={<RealStaffSchedulesWrapper />} />
                <Route path="/admin/:slug/staff-roles" element={<RealStaffRolesWrapper />} />
                <Route path="/admin/:slug/appointments" element={<RealHealthAppointmentsWrapper />} />
                <Route path="/admin/:slug/job-cards" element={<RealJobCardsWrapper />} />
                <Route path="/admin/:slug/service-pos" element={<RealServicePosWrapper />} />
                <Route path="/admin/:slug/services" element={<RealServicesCatalogWrapper />} />

                {/* Settings, Devices & Local Runtime Diagnostics */}
                <Route path="/sync" element={<SyncAndHardwarePage />} />
                <Route path="/admin/:slug/settings/devices-sync" element={<RealDevicesSyncSettingsWrapper />} />
                <Route path="/admin/:slug/settings/devices-printing" element={<RealDevicesPrintingSettingsWrapper />} />
                <Route path="/admin/:slug/settings/pos-hardware" element={<RealPosHardwareSettingsWrapper />} />

                {/* All Remaining 411 Generated Real Admin Routes */}
                {renderGeneratedAdminRoutes()}

                <Route path="/admin/:slug/*" element={<UnmappedRouteBridge />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </AdminShell>
          }
        />
      </Routes>
    </RuntimeProvider>
  );
}
