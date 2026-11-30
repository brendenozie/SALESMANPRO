import React, { Suspense, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { localFetch, OrderRecord, ProductItem } from "../lib/localApi";
import { useDomainSnapshots, getSnapshotCollection } from "../lib/domainSnapshots";
import { useRuntime } from "../context/RuntimeContext";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { UnmappedRouteBridge } from "./RealPages";

// ---------------- LAZY REAL ORIGINAL WEB COMPONENTS ----------------
const OrdersClient = React.lazy(() => import("@/app/admin/[slug]/orders/OrdersClient"));
const CustomerOrdersProductsClient = React.lazy(() => import("@/app/admin/[slug]/customerorders/ProductsClient"));
const ClientsClient = React.lazy(() => import("@/app/admin/[slug]/customers/ClientsClient"));
const ConsumersClientPage = React.lazy(() => import("@/app/admin/[slug]/consumers/ConsumersClientPage"));
const FinanceHubClient = React.lazy(() => import("@/app/admin/[slug]/finance/FinanceHubClient"));
const ReportsClient = React.lazy(() => import("@/app/admin/[slug]/revenuereport/ReportsClient"));
const PaymentsClient = React.lazy(() => import("@/app/admin/[slug]/payments/PaymentsClient"));
const QuotationsClient = React.lazy(() => import("@/app/admin/[slug]/quotations/QuotationsClient"));
const InvoicingClient = React.lazy(() => import("@/app/admin/[slug]/invoices/InvoicingClient"));

// School / Education
const StudentsClient = React.lazy(() => import("@/app/admin/[slug]/students/StudentsClient"));
const TeachersClient = React.lazy(() => import("@/app/admin/[slug]/teachers/TeachersClient"));
const ClassesManagementPage = React.lazy(() => import("@/app/admin/[slug]/classes/ClassesManagementPage"));
const AdminAttendanceViewPage = React.lazy(() => import("@/app/admin/[slug]/attendance/AdminAttendanceViewPage"));
const FeesClient = React.lazy(() => import("@/app/admin/[slug]/fee/FeesClient"));
const StudentInvoicingClient = React.lazy(() => import("@/app/admin/[slug]/fee-invoices/StudentInvoicingClient"));
const OnlinePaymentsClient = React.lazy(() => import("@/app/admin/[slug]/fee-transactions/OnlinePaymentsClient"));
const AdminExamsOverviewPage = React.lazy(() => import("@/app/admin/[slug]/exams/AdminExamsOverviewPage"));

// Healthcare / Clinic
const AdminPatientsPageClient = React.lazy(() => import("@/app/admin/[slug]/health-patients/AdminPatientsPageClient"));
const AdminAppointmentsClient = React.lazy(() => import("@/app/admin/[slug]/health-appointments/AdminAppointmentsClient"));
const HealthQueueClient = React.lazy(() => import("@/app/admin/[slug]/health-queue/HealthQueueClient"));
const BillingManagerClient = React.lazy(() =>
  import("@/app/admin/[slug]/health-billing/BillingManagerClient").then((m) => ({ default: m.BillingManagerClient }))
);
const PrescriptionManager = React.lazy(() =>
  import("@/app/admin/[slug]/health-prescriptions/PrescriptionManager").then((m) => ({ default: m.PrescriptionManager }))
);

// Restaurant & Hospitality
const MenuClient = React.lazy(() => import("@/app/admin/[slug]/menu/MenuClient"));
const RecipesInventoryClient = React.lazy(() => import("@/app/admin/[slug]/recipes/RecipesInventoryClient"));
const ReservationsClient = React.lazy(() => import("@/app/admin/[slug]/reservations/ReservationsClient"));
const FloorPlanManagementClient = React.lazy(() => import("@/app/admin/[slug]/settings/tables/FloorPlanManagementClient"));
const KDSClient = React.lazy(() => import("@/app/pos/kds/KDSClient"));

// Staff, Services & Settings
const StaffMembersClient = React.lazy(() => import("@/app/admin/[slug]/staff-members/StaffMembersClient"));
const StaffAttendanceClient = React.lazy(() => import("@/app/admin/[slug]/staff-attendance/StaffAttendanceClient"));
const StaffSchedulesPage = React.lazy(() => import("@/app/admin/[slug]/staff-schedules/page"));
const RolesManagementClient = React.lazy(() => import("@/app/admin/[slug]/staff-roles/RolesManagementClient"));
const JobCardsPage = React.lazy(() => import("@/app/admin/[slug]/job-cards/page"));
const AdminPOSClient = React.lazy(() => import("@/app/admin/[slug]/service-pos/AdminPOSClient"));
const AdminServicesClient = React.lazy(() => import("@/app/admin/[slug]/services/AdminServicesClient"));
const DevicesSyncAdminClient = React.lazy(() => import("@/app/admin/[slug]/settings/devices-sync/DevicesSyncAdminClient"));
const DevicesPrintingClient = React.lazy(() => import("@/app/admin/[slug]/settings/devices-printing/DevicesPrintingClient"));
const POSHardwareSettingsClient = React.lazy(() => import("@/app/admin/[slug]/settings/pos-hardware/POSHardwareSettingsClient"));

function ModuleFrame({ children, label = "Loading module..." }: { children: React.ReactNode; label?: string }) {
  return (
    <ErrorBoundary fallback={<UnmappedRouteBridge />}>
      <Suspense
        fallback={
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <div className="animate-spin h-9 w-9 mb-3 rounded-full border-4 border-amber-200/30 border-t-amber-500" />
            <p className="text-xs font-semibold uppercase tracking-wider">{label}</p>
          </div>
        }
      >
        {children}
      </Suspense>
    </ErrorBoundary>
  );
}

function useTenantMeta() {
  const { session } = useRuntime();
  const params = useParams();
  const companyId = session?.company?.id || "store";
  const slug = String(params?.slug || session?.company?.slug || companyId);
  const companyName = session?.company?.name || "SalesmanPro Store";
  const currency = session?.company?.currency || "KES";
  const userId = session?.user?.id || null;
  const userName = session?.user?.name || "Operator";
  return { companyId, slug, companyName, currency, userId, userName };
}

// ---------------- COMMERCE & FINANCE WRAPPERS ----------------
export function RealOrdersWrapper() {
  const { companyId } = useTenantMeta();
  const [orders, setOrders] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ orders: OrderRecord[] }>("/api/local/orders")
      .then((d) => {
        const mapped = (d.orders || []).map((o) => {
          let parsedItems: any[] = [];
          try {
            parsedItems = JSON.parse(o.itemsJson || "[]");
          } catch {
            parsedItems = [];
          }
          return {
            id: o.id,
            trackingNumber: o.receiptNumber,
            orderStatus: o.orderStatus || "COMPLETED",
            paymentStatus: o.paymentStatus || "PAID",
            paymentOption: o.paymentMethod || "cash",
            totalFinalPrice: Number(o.totalAmount || 0),
            createdAt: o.createdAt,
            consumerName: o.customerName || "Walk-in Customer",
            items: parsedItems,
            syncStatus: o.syncStatus,
          };
        });
        setOrders(mapped);
      })
      .catch(() => setOrders([]))
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <ModuleFrame label="Loading Orders..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Orders...">
      <OrdersClient ordersData={orders} companyId={companyId} initialError={null} />
    </ModuleFrame>
  );
}

export function RealCustomerOrdersWrapper() {
  const { companyId } = useTenantMeta();
  const [orders, setOrders] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ orders: OrderRecord[] }>("/api/local/orders")
      .then((d) => setOrders(d.orders || []))
      .catch(() => setOrders([]))
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <ModuleFrame label="Loading Customer Orders..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Customer Orders...">
      <CustomerOrdersProductsClient initialOrders={orders} companyId={companyId} />
    </ModuleFrame>
  );
}

export function RealCustomersWrapper() {
  const { companyId } = useTenantMeta();
  const [customers, setCustomers] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ customers: any[] }>("/api/local/customers")
      .then((d) => setCustomers(d.customers || []))
      .catch(() => setCustomers([]))
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <ModuleFrame label="Loading Customers..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Customers...">
      <ClientsClient initialClients={customers} companyId={companyId} />
    </ModuleFrame>
  );
}

export function RealConsumersWrapper() {
  const { slug } = useTenantMeta();
  const [customers, setCustomers] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ customers: any[] }>("/api/local/customers")
      .then((d) => setCustomers(d.customers || []))
      .catch(() => setCustomers([]))
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <ModuleFrame label="Loading Consumers..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Consumers...">
      <ConsumersClientPage adminSlug={slug} initialConsumers={customers} />
    </ModuleFrame>
  );
}

export function RealFinanceHubWrapper() {
  const { companyId, slug, companyName, currency } = useTenantMeta();
  return (
    <ModuleFrame label="Loading Finance Hub...">
      <FinanceHubClient
        companyId={companyId}
        companySlug={slug}
        companyName={companyName}
        currency={currency}
        initialTab="overview"
      />
    </ModuleFrame>
  );
}

export function RealReportsWrapper() {
  const { companyId, slug } = useTenantMeta();
  return (
    <ModuleFrame label="Loading Revenue Reports...">
      <ReportsClient slug={slug} companyId={companyId} />
    </ModuleFrame>
  );
}

export function RealPaymentsWrapper() {
  const { companyId, companyName, slug } = useTenantMeta();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ orders: OrderRecord[] }>("/api/local/orders")
      .then((d) => setOrders(d.orders || []))
      .catch(() => setOrders([]))
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <ModuleFrame label="Loading Payments..."><div /></ModuleFrame>;

  const totalCollected = orders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
  const mappedTx = orders.map((o) => ({
    id: o.id,
    reference: o.receiptNumber,
    amount: Number(o.totalAmount || 0),
    method: o.paymentMethod || "cash",
    status: o.paymentStatus || "PAID",
    customerName: o.customerName || "Walk-in Customer",
    createdAt: o.createdAt,
  })) as any[];

  return (
    <ModuleFrame label="Loading Payments...">
      <PaymentsClient
        companyId={companyId}
        companyName={companyName}
        slug={slug}
        initialMetrics={{
          totalCollected,
          settledBalance: totalCollected,
          pendingAmount: 0,
          transactionCount: orders.length,
        } as any}
        initialTransactions={mappedTx}
        initialPagination={{ page: 1, pageSize: 25, totalCount: orders.length, totalPages: 1 }}
      />
    </ModuleFrame>
  );
}

export function RealQuotationsWrapper() {
  const { companyId, slug, currency, companyName } = useTenantMeta();
  return (
    <ModuleFrame label="Loading Quotations...">
      <QuotationsClient companyId={companyId} companySlug={slug} currency={currency} companyName={companyName} />
    </ModuleFrame>
  );
}

export function RealInvoicesWrapper() {
  const { companyId, slug, currency, companyName } = useTenantMeta();
  return (
    <ModuleFrame label="Loading Invoices...">
      <InvoicingClient companyId={companyId} companySlug={slug} currency={currency} companyName={companyName} />
    </ModuleFrame>
  );
}

// ---------------- SCHOOL & EDUCATION WRAPPERS ----------------
export function RealStudentsWrapper() {
  const { companyId, slug } = useTenantMeta();
  const { snapshots, loaded: snapLoaded } = useDomainSnapshots(companyId);
  const [localCustomers, setLocalCustomers] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ customers: any[] }>("/api/local/customers")
      .then((d) => setLocalCustomers(d.customers || []))
      .catch(() => setLocalCustomers([]))
      .finally(() => setLoaded(true));
  }, [companyId]);

  if (!loaded || !snapLoaded) return <ModuleFrame label="Loading Students..."><div /></ModuleFrame>;
  const snapStudents = getSnapshotCollection(snapshots, "students");
  return (
    <ModuleFrame label="Loading Students...">
      <StudentsClient
        slug={slug}
        companyId={companyId}
        apiBaseUrl="/api"
        initialStudents={snapStudents.length > 0 ? snapStudents : localCustomers}
        allParents={getSnapshotCollection(snapshots, "parents")}
        allAcademicLevels={getSnapshotCollection(snapshots, "academicLevels")}
        allClassRooms={getSnapshotCollection(snapshots, "classrooms")}
        allStudentLevelStatusOptions={[]}
      />
    </ModuleFrame>
  );
}

export function RealTeachersWrapper() {
  const { companyId } = useTenantMeta();
  const { snapshots, loaded } = useDomainSnapshots(companyId);
  if (!loaded) return <ModuleFrame label="Loading Teachers..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Teachers...">
      <TeachersClient
        initialEducators={getSnapshotCollection(snapshots, "teachers")}
        allDepartments={getSnapshotCollection(snapshots, "departments")}
        allAcademicLevels={getSnapshotCollection(snapshots, "academicLevels")}
        allClassrooms={getSnapshotCollection(snapshots, "classrooms")}
        companyId={companyId}
        apiBaseUrl="/api"
      />
    </ModuleFrame>
  );
}

export function RealClassesWrapper() {
  return (
    <ModuleFrame label="Loading Classes...">
      <ClassesManagementPage />
    </ModuleFrame>
  );
}

export function RealAttendanceWrapper() {
  const { companyId } = useTenantMeta();
  const { snapshots, loaded } = useDomainSnapshots(companyId);
  if (!loaded) return <ModuleFrame label="Loading Attendance..."><div /></ModuleFrame>;
  const attendance = getSnapshotCollection(snapshots, "attendance");
  return (
    <ModuleFrame label="Loading Attendance...">
      <AdminAttendanceViewPage
        companyId={companyId}
        initialDate={new Date().toISOString().split("T")[0]}
        initialClassrooms={getSnapshotCollection(snapshots, "classrooms")}
        initialStudents={getSnapshotCollection(snapshots, "students")}
        initialStats={{
          totalStudents: getSnapshotCollection(snapshots, "students").length,
          present: attendance.filter((a: any) => a.status === "PRESENT").length,
          absent: attendance.filter((a: any) => a.status === "ABSENT").length,
          late: attendance.filter((a: any) => a.status === "LATE").length,
        } as any}
      />
    </ModuleFrame>
  );
}

export function RealFeesWrapper() {
  const { companyId, slug } = useTenantMeta();
  const { snapshots, loaded: snapLoaded } = useDomainSnapshots(companyId);
  const [fees, setFees] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ fees: any[] }>("/api/local/fees")
      .then((d) => setFees(d.fees || []))
      .catch(() => setFees([]))
      .finally(() => setLoaded(true));
  }, [companyId]);

  if (!loaded || !snapLoaded) return <ModuleFrame label="Loading Fees Treasury..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Fees Treasury...">
      <FeesClient
        initialFeeRecordsData={fees}
        initialStudentsData={getSnapshotCollection(snapshots, "students")}
        initialFeeItemsData={getSnapshotCollection(snapshots, "feeItems")}
        schoolId={companyId}
        schoolSlug={slug}
        allAcademicLevels={getSnapshotCollection(snapshots, "academicLevels")}
        allClassrooms={getSnapshotCollection(snapshots, "classrooms")}
      />
    </ModuleFrame>
  );
}

export function RealFeeInvoicesWrapper() {
  const { companyId, slug } = useTenantMeta();
  const { snapshots, loaded } = useDomainSnapshots(companyId);
  if (!loaded) return <ModuleFrame label="Loading Fee Invoices..."><div /></ModuleFrame>;
  const invoices = getSnapshotCollection(snapshots, "invoices");
  return (
    <ModuleFrame label="Loading Fee Invoices...">
      <StudentInvoicingClient
        companyId={companyId}
        schoolSlug={slug}
        initialInvoices={invoices}
        initialSummary={{ totalInvoiced: 0, totalCollected: 0, balanceDue: 0 }}
        students={getSnapshotCollection(snapshots, "students")}
        classrooms={getSnapshotCollection(snapshots, "classrooms")}
        feeStructures={getSnapshotCollection(snapshots, "feeItems")}
      />
    </ModuleFrame>
  );
}

export function RealFeeTransactionsWrapper() {
  const { companyId, slug } = useTenantMeta();
  const { snapshots, loaded } = useDomainSnapshots(companyId);
  if (!loaded) return <ModuleFrame label="Loading Fee Transactions..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Fee Transactions...">
      <OnlinePaymentsClient
        companyId={companyId}
        schoolSlug={slug}
        initialTransactions={getSnapshotCollection(snapshots, "payments")}
        initialSummary={{ totalAmount: 0, completedCount: 0, pendingCount: 0 }}
        invoices={getSnapshotCollection(snapshots, "invoices")}
        students={getSnapshotCollection(snapshots, "students")}
      />
    </ModuleFrame>
  );
}

export function RealExamsWrapper() {
  const { companyId } = useTenantMeta();
  const { snapshots, loaded } = useDomainSnapshots(companyId);
  if (!loaded) return <ModuleFrame label="Loading Exams Overview..."><div /></ModuleFrame>;
  const years = getSnapshotCollection(snapshots, "academicYears");
  const terms = getSnapshotCollection(snapshots, "terms");
  return (
    <ModuleFrame label="Loading Exams Overview...">
      <AdminExamsOverviewPage
        initialExamCategories={getSnapshotCollection(snapshots, "examCategories")}
        initialExams={getSnapshotCollection(snapshots, "exams")}
        allCourses={getSnapshotCollection(snapshots, "courses")}
        allEducators={getSnapshotCollection(snapshots, "teachers")}
        allClassRooms={getSnapshotCollection(snapshots, "classrooms")}
        companyId={companyId}
        activeAcademicYearId={years[0]?.id || ""}
        activeTermId={terms[0]?.id || ""}
        academicYears={years}
      />
    </ModuleFrame>
  );
}

// ---------------- HEALTHCARE & CLINIC WRAPPERS ----------------
export function RealHealthPatientsWrapper() {
  const { companyId } = useTenantMeta();
  const { snapshots, loaded: snapLoaded } = useDomainSnapshots(companyId);
  const [patients, setPatients] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ customers: any[] }>("/api/local/customers")
      .then((d) => setPatients(d.customers || []))
      .catch(() => setPatients([]))
      .finally(() => setLoaded(true));
  }, [companyId]);

  if (!loaded || !snapLoaded) return <ModuleFrame label="Loading Clinic Patients..."><div /></ModuleFrame>;
  const merged = patients.length > 0 ? patients : getSnapshotCollection(snapshots, "clients");
  return (
    <ModuleFrame label="Loading Clinic Patients...">
      <AdminPatientsPageClient initialPatients={merged} companyId={companyId} />
    </ModuleFrame>
  );
}

export function RealHealthAppointmentsWrapper() {
  const { companyId } = useTenantMeta();
  const { snapshots, loaded: snapLoaded } = useDomainSnapshots(companyId);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ bookings: any[] }>("/api/local/bookings")
      .then((d) => setAppointments(d.bookings || []))
      .catch(() => setAppointments([]))
      .finally(() => setLoaded(true));
  }, [companyId]);

  if (!loaded || !snapLoaded) return <ModuleFrame label="Loading Clinic Appointments..."><div /></ModuleFrame>;
  const snapAppts = getSnapshotCollection(snapshots, "appointments", "bookings");
  return (
    <ModuleFrame label="Loading Clinic Appointments...">
      <AdminAppointmentsClient
        companyId={companyId}
        initialAppointments={appointments.length > 0 ? appointments : snapAppts}
        initialPatients={getSnapshotCollection(snapshots, "clients")}
        initialDoctors={getSnapshotCollection(snapshots, "doctors")}
      />
    </ModuleFrame>
  );
}

export function RealHealthQueueWrapper() {
  const { companyId, slug } = useTenantMeta();
  return (
    <ModuleFrame label="Loading Patient Queue...">
      <HealthQueueClient companyId={companyId} slug={slug} />
    </ModuleFrame>
  );
}

export function RealHealthBillingWrapper() {
  const { companyId } = useTenantMeta();
  const { snapshots, loaded } = useDomainSnapshots(companyId);
  if (!loaded) return <ModuleFrame label="Loading Clinic Billing..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Clinic Billing...">
      <BillingManagerClient
        initialInvoices={getSnapshotCollection(snapshots, "patientInvoices", "invoices")}
        initialPatients={getSnapshotCollection(snapshots, "clients")}
        companyId={companyId}
      />
    </ModuleFrame>
  );
}

export function RealHealthPrescriptionsWrapper() {
  const { companyId } = useTenantMeta();
  const { snapshots, loaded } = useDomainSnapshots(companyId);
  if (!loaded) return <ModuleFrame label="Loading Prescriptions..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Prescriptions...">
      <PrescriptionManager
        initialPrescriptions={getSnapshotCollection(snapshots, "prescriptions")}
        initialPatients={getSnapshotCollection(snapshots, "clients")}
        initialDoctors={getSnapshotCollection(snapshots, "doctors")}
        companyId={companyId}
      />
    </ModuleFrame>
  );
}

// ---------------- RESTAURANT & HOSPITALITY WRAPPERS ----------------
export function RealMenuWrapper() {
  const { companyId } = useTenantMeta();
  const { snapshots, loaded: snapLoaded } = useDomainSnapshots(companyId);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ products: ProductItem[] }>("/api/local/pos/products")
      .then((d) => setProducts(d.products || []))
      .catch(() => setProducts([]))
      .finally(() => setLoaded(true));
  }, [companyId]);

  if (!loaded || !snapLoaded) return <ModuleFrame label="Loading Restaurant Menu..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Restaurant Menu...">
      <MenuClient
        companyId={companyId}
        categoriesData={getSnapshotCollection(snapshots, "categories", "productCategories")}
        productsData={products}
      />
    </ModuleFrame>
  );
}

export function RealRecipesWrapper() {
  const { companyId, companyName, currency } = useTenantMeta();
  const { snapshots, loaded: snapLoaded } = useDomainSnapshots(companyId);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ products: ProductItem[] }>("/api/local/pos/products")
      .then((d) => setProducts(d.products || []))
      .catch(() => setProducts([]))
      .finally(() => setLoaded(true));
  }, [companyId]);

  if (!loaded || !snapLoaded) return <ModuleFrame label="Loading Recipes & Inventory..."><div /></ModuleFrame>;
  const snapRecipes = getSnapshotCollection(snapshots, "recipes");
  return (
    <ModuleFrame label="Loading Recipes & Inventory...">
      <RecipesInventoryClient
        companyId={companyId}
        companyName={companyName}
        currency={currency}
        menuItems={snapRecipes.length > 0 ? snapRecipes : products}
      />
    </ModuleFrame>
  );
}

export function RealReservationsWrapper() {
  const { companyId, companyName, slug } = useTenantMeta();
  return (
    <ModuleFrame label="Loading Reservations...">
      <ReservationsClient companyId={companyId} companyName={companyName} slug={slug} />
    </ModuleFrame>
  );
}

export function RealFloorPlanWrapper() {
  const { companyId, slug, companyName } = useTenantMeta();
  return (
    <ModuleFrame label="Loading Table Floor Plan...">
      <FloorPlanManagementClient companyId={companyId} companySlug={slug} companyName={companyName} />
    </ModuleFrame>
  );
}

export function RealKdsWrapper() {
  const { companyId } = useTenantMeta();
  return (
    <ModuleFrame label="Loading Kitchen Display...">
      <KDSClient companyId={companyId} initialStation="ALL" />
    </ModuleFrame>
  );
}

// ---------------- STAFF, SERVICES & SETTINGS WRAPPERS ----------------
export function RealStaffMembersWrapper() {
  const { companyId } = useTenantMeta();
  const { snapshots, loaded } = useDomainSnapshots(companyId);
  if (!loaded) return <ModuleFrame label="Loading Staff Directory..."><div /></ModuleFrame>;
  const staffList = getSnapshotCollection(snapshots, "staff", "users");
  return (
    <ModuleFrame label="Loading Staff Directory...">
      <StaffMembersClient initialStaff={staffList} companyId={companyId} />
    </ModuleFrame>
  );
}

export function RealStaffAttendanceWrapper() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ logs?: any[]; records?: any[] }>("/api/local/staff/attendance")
      .then((d) => setLogs(d.logs || d.records || []))
      .catch(() => setLogs([]))
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <ModuleFrame label="Loading Staff Attendance..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Staff Attendance...">
      <StaffAttendanceClient initialData={{ logs, stats: { totalToday: logs.length } as any }} />
    </ModuleFrame>
  );
}

export function RealStaffSchedulesWrapper() {
  return (
    <ModuleFrame label="Loading Staff Schedules...">
      <StaffSchedulesPage />
    </ModuleFrame>
  );
}

export function RealStaffRolesWrapper() {
  const { companyId } = useTenantMeta();
  const { snapshots, loaded } = useDomainSnapshots(companyId);
  if (!loaded) return <ModuleFrame label="Loading Roles & Permissions..."><div /></ModuleFrame>;
  return (
    <ModuleFrame label="Loading Roles & Permissions...">
      <RolesManagementClient companyId={companyId} initialData={getSnapshotCollection(snapshots, "roles")} />
    </ModuleFrame>
  );
}

export function RealJobCardsWrapper() {
  return (
    <ModuleFrame label="Loading Job Cards...">
      <JobCardsPage />
    </ModuleFrame>
  );
}

export function RealServicePosWrapper() {
  const { companyId, companyName, currency, userName, userId } = useTenantMeta();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ products: ProductItem[] }>("/api/local/pos/products")
      .then((d) => setProducts(d.products || []))
      .catch(() => setProducts([]))
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <ModuleFrame label="Loading Service POS..."><div /></ModuleFrame>;
  const mappedProducts = products.map((p) => ({
    id: p.marketplaceListingId || p.id,
    productId: p.id,
    companyId,
    name: p.name,
    sellingPrice: p.sellingPrice,
    finalPrice: p.finalPrice || p.sellingPrice,
    quantity: p.stockQty,
    isAvailable: p.isAvailable,
    barcode: p.barcode || p.id,
    sku: p.sku || p.id.slice(-6).toUpperCase(),
    category: p.categoryName || "Services",
    images: [],
    option: [],
  })) as any[];

  return (
    <ModuleFrame label="Loading Service POS...">
      <AdminPOSClient
        companyId={companyId}
        initialProducts={mappedProducts}
        initialCategories={[]}
        initialCompanyInfo={{ name: companyName, address: "", phone: "", currency }}
        userName={userName}
        userId={userId}
        currentPage={1}
        totalPages={1}
      />
    </ModuleFrame>
  );
}

export function RealServicesCatalogWrapper() {
  const { companyId } = useTenantMeta();
  const { snapshots, loaded: snapLoaded } = useDomainSnapshots(companyId);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ products: ProductItem[] }>("/api/local/pos/products")
      .then((d) => setProducts(d.products || []))
      .catch(() => setProducts([]))
      .finally(() => setLoaded(true));
  }, [companyId]);

  if (!loaded || !snapLoaded) return <ModuleFrame label="Loading Services Catalog..."><div /></ModuleFrame>;
  const snapServices = getSnapshotCollection(snapshots, "services");
  return (
    <ModuleFrame label="Loading Services Catalog...">
      <AdminServicesClient
        initialServices={snapServices.length > 0 ? snapServices : products}
        categoriesData={getSnapshotCollection(snapshots, "categories")}
        companyId={companyId}
      />
    </ModuleFrame>
  );
}

export function RealDevicesSyncSettingsWrapper() {
  const { companyId, companyName, slug } = useTenantMeta();
  return (
    <ModuleFrame label="Loading Devices & Sync...">
      <DevicesSyncAdminClient companyId={companyId} companyName={companyName} slug={slug} />
    </ModuleFrame>
  );
}

export function RealDevicesPrintingSettingsWrapper() {
  const { companyId, slug, companyName } = useTenantMeta();
  return (
    <ModuleFrame label="Loading Devices & Printing...">
      <DevicesPrintingClient companyId={companyId} companySlug={slug} companyName={companyName} />
    </ModuleFrame>
  );
}

export function RealPosHardwareSettingsWrapper() {
  const { companyId, slug, companyName } = useTenantMeta();
  return (
    <ModuleFrame label="Loading POS Hardware Settings...">
      <POSHardwareSettingsClient companyId={companyId} companySlug={slug} companyName={companyName} />
    </ModuleFrame>
  );
}
