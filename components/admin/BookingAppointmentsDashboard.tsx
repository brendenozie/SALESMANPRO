"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  CalendarDaysIcon,
  UsersIcon,
  ClockIcon,
  BanknotesIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  XCircleIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  CalendarIcon,
  WrenchScrewdriverIcon,
  CreditCardIcon,
  BellAlertIcon,
  PhoneIcon,
  UserIcon,
  SparklesIcon,
  XMarkIcon,
  PlusIcon,
  LinkIcon,
} from "@heroicons/react/24/outline";
import { useStateContext } from "@/contexts/ContextProvider";
import BookingDetailPanel from "@/components/admin/services/BookingDetailPanel";
import POSCustomerSelector, { type POSCustomerRecord } from "@/components/pos/POSCustomerSelector";

/** Today where this person is, not in UTC. */
const localDate = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

export interface BookingRow {
  id: string;
  bookingReference?: string;
  orderId?: string | null;
  marketplaceListingId?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  serviceName: string;
  assignedStaffId?: string | null;
  assignedStaffName: string;
  status: string;
  paymentStatus: string;
  durationMinutes: number;
  bookingDate: string;
  startTime: string;
  endTime?: string;
  totalAmount: number;
  collectedAmount: number;
  outstandingAmount: number;
  depositPaid?: boolean;
  notes?: string;
  channel?: string;
  isWalkIn?: boolean;
  hasConflict?: boolean;
  reminderStatus?: "SENT" | "FAILED" | "PENDING";
}

export interface StaffAvailabilityRow {
  id: string;
  name: string;
  jobTitle: string;
  isWorkingToday: boolean;
  onLeave: boolean;
  shiftStart: string;
  shiftEnd: string;
  breakStart: string | null;
  breakEnd: string | null;
  todayBookingsCount: number;
  bookedMinutes?: number;
  shiftMinutes?: number;
  utilizationPct?: number;
  hasConflict: boolean;
  takesBookings?: boolean;
}

export interface BookingDashboardData {
  companyId?: string;
  range?: "7d" | "30d" | "90d";
  currency?: string;
  services?: { id: string; name: string; price: number; durationMinutes: number }[];
  stats: {
    upcomingBookings: number;
    totalClients: number;
    completedSessions: number;
    hoursThisWeek: number;
    totalBookings?: number;
    todayBookings?: number;
    pendingRequests?: number;
    confirmedBookings?: number;
    completedAppointments?: number;
    cancelledBookings?: number;
    noShows?: number;
    conversionRate?: number;
    completionRate?: number;
    bookingRevenue?: number;
    outstandingPayments?: number;
    refundedAmount?: number;
    averageBookingValue?: number;
    activeServicesCount?: number;
    conflictCount?: number;
    deltas?: {
      totalBookingsPct: number;
      completedPct: number;
      revenuePct: number;
    };
  };
  todaySchedule?: BookingRow[];
  pendingRequests?: BookingRow[];
  upcomingList?: BookingRow[];
  staffAvailability?: StaffAvailabilityRow[];
  /** The business's own date today, YYYY-MM-DD. */
  today?: string;
  staffPerformance?: { id: string; name: string; bookings: number; completed: number; noShows: number; hours: number; revenue: number }[];
  reports?: { cancellationRate: number; noShowRate: number; customers: number; returningCustomers: number; retentionRate: number; unassigned: number };
  topServices?: { name: string; count: number; revenue: number }[];
  channelBreakdown?: { channel: string; count: number }[];
  appointments?: {
    id: string;
    name: string;
    type: string;
    time: string;
    date: string;
  }[];
  charts: {
    bookingVolume: { name: string; value: number; revenue?: number }[];
    monthlyConversion: Record<string, number>;
  };
}

type Props = BookingDashboardData & {
  slug?: string;
};

const PENDING_STATUSES = new Set([
  "REQUESTED",
  "PENDING_APPROVAL",
  "AWAITING_QUOTE",
  "QUOTE_SENT",
  "AWAITING_CUSTOMER_ACCEPTANCE",
  "AWAITING_DEPOSIT",
  "RESCHEDULE_REQUESTED",
]);

function formatCurrency(amount: number, currency = "KES"): string {
  return `${currency} ${Math.round(Number(amount || 0)).toLocaleString()}`;
}

function getStatusBadgeClasses(status: string): string {
  switch (status) {
    case "CONFIRMED":
      return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60";
    case "CHECKED_IN":
    case "IN_PROGRESS":
      return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60";
    case "COMPLETED":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60";
    case "REQUESTED":
    case "PENDING_APPROVAL":
    case "AWAITING_DEPOSIT":
    case "AWAITING_CUSTOMER_ACCEPTANCE":
    case "RESCHEDULE_REQUESTED":
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60";
    case "CANCELLED":
    case "REJECTED":
    case "EXPIRED":
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60";
    case "NO_SHOW":
      return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
  }
}

function getPaymentBadgeClasses(paymentStatus: string, depositPaid?: boolean): {
  label: string;
  classes: string;
} {
  if (paymentStatus === "COMPLETED") {
    return {
      label: "Paid",
      classes: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60",
    };
  }
  if (paymentStatus === "REFUNDED" || paymentStatus === "PARTIALLY_REFUNDED") {
    return {
      label: paymentStatus === "REFUNDED" ? "Refunded" : "Part. Refunded",
      classes: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    };
  }
  if (depositPaid) {
    return {
      label: "Deposit Paid",
      classes: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60",
    };
  }
  return {
    label: "Unpaid",
    classes: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
  };
}

const VolumeChart: React.FC<{
  data: { name: string; value: number; revenue?: number }[];
  isDarkMode: boolean;
}> = ({ data, isDarkMode }) => {
  const safeData = data || [];
  const series = [
    {
      name: "Bookings",
      data: safeData.map((d) => d.value),
    },
  ];

  const options: any = {
    chart: {
      type: "area",
      toolbar: { show: false },
      background: "transparent",
      fontFamily: "inherit",
    },
    stroke: { curve: "smooth", width: 2.5, colors: ["#6366f1"] },
    fill: {
      type: "gradient",
      gradient: {
        shadeIntensity: 1,
        opacityFrom: isDarkMode ? 0.35 : 0.25,
        opacityTo: 0.02,
        stops: [0, 95, 100],
      },
    },
    dataLabels: { enabled: false },
    xaxis: {
      categories: safeData.map((d) => d.name),
      labels: { style: { colors: isDarkMode ? "#94a3b8" : "#64748b", fontSize: "11px" } },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      min: 0,
      forceNiceScale: true,
      labels: { style: { colors: isDarkMode ? "#94a3b8" : "#64748b", fontSize: "11px" } },
    },
    grid: {
      borderColor: isDarkMode ? "#1e293b" : "#e2e8f0",
      strokeDashArray: 4,
    },
    theme: { mode: isDarkMode ? "dark" : "light" },
    tooltip: { theme: isDarkMode ? "dark" : "light" },
    colors: ["#6366f1"],
  };

  if (safeData.length === 0) {
    return (
      <div className="h-[250px] flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        No booking volume recorded in this period.
      </div>
    );
  }

  return <Chart options={options} series={series} type="area" height={250} />;
};

const StatusBreakdownChart: React.FC<{
  data: Record<string, number> | null;
  isDarkMode: boolean;
}> = ({ data, isDarkMode }) => {
  const entries = data ? Object.entries(data) : [];
  const categories = entries.map(([k]) => k.replace(/_/g, " "));
  const values = entries.map(([, v]) => v);

  const series = [{ name: "Bookings", data: values }];

  const options: any = {
    chart: { type: "bar", toolbar: { show: false }, background: "transparent", fontFamily: "inherit" },
    plotOptions: {
      bar: { borderRadius: 6, columnWidth: "48%", distributed: true },
    },
    dataLabels: { enabled: false },
    colors: ["#f59e0b", "#6366f1", "#10b981", "#f43f5e", "#64748b"],
    xaxis: {
      categories,
      labels: { style: { colors: isDarkMode ? "#94a3b8" : "#64748b", fontSize: "11px" } },
      axisBorder: { show: false },
    },
    yaxis: {
      min: 0,
      forceNiceScale: true,
      labels: { style: { colors: isDarkMode ? "#94a3b8" : "#64748b", fontSize: "11px" } },
    },
    grid: { borderColor: isDarkMode ? "#1e293b" : "#e2e8f0", strokeDashArray: 4 },
    legend: { show: false },
    theme: { mode: isDarkMode ? "dark" : "light" },
    tooltip: { theme: isDarkMode ? "dark" : "light" },
  };

  if (values.every((v) => v === 0)) {
    return (
      <div className="h-[250px] flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        No status activity recorded in this period.
      </div>
    );
  }

  return <Chart options={options} series={series} type="bar" height={250} />;
};

export default function BookingAppointmentsDashboard(props: Props): JSX.Element {
  const params = useParams();
  const router = useRouter();
  const { isDarkMode } = useStateContext();
  const slug = props.slug || String(params?.slug || "");

  const [dashboard, setDashboard] = useState<BookingDashboardData>({
    companyId: props.companyId,
    range: props.range || "30d",
    currency: props.currency || "KES",
    services: props.services || [],
    stats: props.stats,
    todaySchedule: props.todaySchedule || [],
    pendingRequests: props.pendingRequests || [],
    upcomingList: props.upcomingList || [],
    staffAvailability: props.staffAvailability || [],
    topServices: props.topServices || [],
    channelBreakdown: props.channelBreakdown || [],
    appointments: props.appointments || [],
    today: props.today,
    staffPerformance: props.staffPerformance || [],
    reports: props.reports,
    charts: props.charts || { bookingVolume: [], monthlyConversion: {} },
  });

  const [range, setRange] = useState<"7d" | "30d" | "90d">(props.range || "30d");
  const [refreshing, setRefreshing] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [scheduleFilter, setScheduleFilter] = useState<"ALL" | "ACTIVE" | "COMPLETED" | "CANCELLED">("ALL");
  const [selectedBooking, setSelectedBooking] = useState<BookingRow | null>(null);
  const [payLinkResult, setPayLinkResult] = useState<{ payUrl: string; whatsAppUrl?: string } | null>(null);
  const [creatingPayLink, setCreatingPayLink] = useState(false);

  // Quick-Book / Walk-In Drawer state
  const [showQuickBook, setShowQuickBook] = useState(false);
  const [quickBookSaving, setQuickBookSaving] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<POSCustomerRecord | null>(null);
  const [quickSlots, setQuickSlots] = useState<{ startTime: string; available: boolean; remainingCapacity: number; staffId?: string }[]>([]);
  const [quickForm, setQuickForm] = useState({
    consumerId: "",
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    serviceId: props.services?.[0]?.id || "",
    staffId: "",
    bookingDate: props.today || localDate(),
    startTime: "10:00",
    isWalkIn: false,
    notes: "",
  });

  const companyId = dashboard.companyId || "";
  const servicesList = dashboard.services || [];

  const currency = dashboard.currency || "KES";
  const stats = dashboard.stats || ({} as BookingDashboardData["stats"]);

  const fetchDashboard = useCallback(
    async (targetRange: "7d" | "30d" | "90d", forceRefresh = false, silent = false) => {
      if (!slug) return;
      if (!silent) setRefreshing(true);
      try {
        const res = await fetch(
          `/api/admin/dashboard/booking/${encodeURIComponent(slug)}?range=${targetRange}${forceRefresh ? "&refresh=1" : ""}`,
          { credentials: "include" }
        );
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.success) {
          throw new Error(json.message || "Failed to refresh dashboard");
        }
        setDashboard(json.data);
      } catch (err: any) {
        if (!silent) {
          setFeedback({ type: "error", text: err?.message || "Could not refresh booking data" });
        }
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [slug]
  );

  // Visibility-aware 45s background auto-refresh (pauses when tab hidden or modal/drawer open)
  useEffect(() => {
    if (!slug) return;
    const timer = setInterval(() => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible" &&
        !showQuickBook &&
        !selectedBooking &&
        !refreshing &&
        !actionBusyId
      ) {
        fetchDashboard(range, false, true);
      }
    }, 45_000);
    return () => clearInterval(timer);
  }, [slug, range, showQuickBook, selectedBooking, refreshing, actionBusyId, fetchDashboard]);

  useEffect(() => {
    if (!showQuickBook || !companyId || !quickForm.bookingDate) return;
    const qs = new URLSearchParams({ companyId, date: quickForm.bookingDate });
    if (quickForm.serviceId) qs.set("serviceId", quickForm.serviceId);
    if (quickForm.staffId) qs.set("staffId", quickForm.staffId);
    fetch(`/api/services/availability?${qs.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        if (res.success && Array.isArray(res.slots)) {
          setQuickSlots(res.slots);
        } else {
          setQuickSlots([]);
        }
      })
      .catch(() => setQuickSlots([]));
  }, [showQuickBook, companyId, quickForm.bookingDate, quickForm.serviceId, quickForm.staffId]);

  const handleSelectQuickCustomer = (customer: POSCustomerRecord | null) => {
    setSelectedCustomer(customer);
    if (customer) {
      setQuickForm((prev) => ({
        ...prev,
        consumerId: customer.id,
        customerName: customer.name || prev.customerName,
        customerPhone: customer.phone || prev.customerPhone,
        customerEmail: customer.email || prev.customerEmail,
      }));
    } else {
      setQuickForm((prev) => ({ ...prev, consumerId: "" }));
    }
  };

  const openQuickBookForRebook = (b: BookingRow) => {
    setSelectedCustomer(null);
    setQuickForm({
      consumerId: "",
      customerName: b.customerName,
      customerPhone: b.customerPhone,
      customerEmail: b.customerEmail || "",
      serviceId: b.marketplaceListingId || servicesList[0]?.id || "",
      staffId: b.assignedStaffId || "",
      bookingDate: dashboard.today || localDate(),
      startTime: b.startTime || "10:00",
      isWalkIn: false,
      notes: `Rebooked from #${b.bookingReference}`,
    });
    setShowQuickBook(true);
  };

  const handleQuickBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    setQuickBookSaving(true);
    setFeedback(null);
    try {
      const selectedSvc = servicesList.find((s) => s.id === quickForm.serviceId);
      const res = await fetch("/api/services/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          consumerId: quickForm.consumerId || undefined,
          marketplaceListingId: quickForm.serviceId || null,
          assignedStaffId: quickForm.staffId || null,
          customerName: quickForm.customerName,
          customerPhone: quickForm.customerPhone,
          customerEmail: quickForm.customerEmail || undefined,
          bookingDate: quickForm.bookingDate,
          startTime: quickForm.startTime,
          durationMinutes: selectedSvc?.durationMinutes || 60,
          basePrice: selectedSvc?.price || 0,
          totalAmount: selectedSvc?.price || 0,
          isWalkIn: quickForm.isWalkIn,
          channel: "POS",
          notes: quickForm.notes || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to create booking");
      }
      setShowQuickBook(false);
      setSelectedCustomer(null);
      setFeedback({ type: "success", text: `Booking scheduled for ${quickForm.customerName}.` });
      await fetchDashboard(range, true);
      router.refresh();
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Could not create booking" });
    } finally {
      setQuickBookSaving(false);
    }
  };

  const handleCreatePayLink = async (booking: BookingRow) => {
    setCreatingPayLink(true);
    setPayLinkResult(null);
    try {
      const res = await fetch("/api/pay-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: booking.outstandingAmount > 0 ? booking.outstandingAmount : booking.totalAmount,
          currency,
          orderId: booking.orderId || undefined,
          title: `${booking.serviceName} (#${booking.bookingReference})`,
          description: `Appointment payment for ${booking.customerName} on ${booking.bookingDate} at ${booking.startTime}`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to generate payment link");
      }
      setPayLinkResult({ payUrl: json.payUrl, whatsAppUrl: json.whatsAppUrl });
      setFeedback({ type: "success", text: "Direct payment link generated." });
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Could not create pay link" });
    } finally {
      setCreatingPayLink(false);
    }
  };

  const handleRangeChange = (nextRange: "7d" | "30d" | "90d") => {
    setRange(nextRange);
    fetchDashboard(nextRange, false);
  };

  const handleBookingTransition = async (
    bookingId: string,
    nextStatus: string,
    extra?: { newDate?: string; newStartTime?: string; reason?: string }
  ) => {
    setActionBusyId(bookingId);
    setFeedback(null);
    try {
      const res = await fetch("/api/services/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          id: bookingId,
          status: nextStatus,
          ...(extra?.newDate ? { newDate: extra.newDate } : {}),
          ...(extra?.newStartTime ? { newStartTime: extra.newStartTime } : {}),
          ...(extra?.reason ? { reason: extra.reason } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.error || `Failed to update booking to ${nextStatus}`);
      }
      setFeedback({
        type: "success",
        text: `Booking updated to ${nextStatus.replace(/_/g, " ")}.`,
      });
      setSelectedBooking(null);
      await fetchDashboard(range, true);
      router.refresh();
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Booking update failed" });
    } finally {
      setActionBusyId(null);
    }
  };

  const filteredTodaySchedule = useMemo(() => {
    const rows = dashboard.todaySchedule || [];
    return rows.filter((b) => {
      if (scheduleFilter === "ACTIVE") {
        if (["COMPLETED", "CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(b.status)) return false;
      } else if (scheduleFilter === "COMPLETED") {
        if (b.status !== "COMPLETED") return false;
      } else if (scheduleFilter === "CANCELLED") {
        if (!["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(b.status)) return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        b.customerName.toLowerCase().includes(q) ||
        b.customerPhone.toLowerCase().includes(q) ||
        b.serviceName.toLowerCase().includes(q) ||
        b.assignedStaffName.toLowerCase().includes(q) ||
        (b.bookingReference || "").toLowerCase().includes(q)
      );
    });
  }, [dashboard.todaySchedule, scheduleFilter, searchQuery]);

  const pendingRequests = dashboard.pendingRequests || [];
  const staffAvailability = dashboard.staffAvailability || [];
  const topServices = dashboard.topServices || [];
  const upcomingList = dashboard.upcomingList || [];
  const staffPerformance = dashboard.staffPerformance || [];
  const reports = dashboard.reports;

  const getInlineActions = (status: string) => {
    if (PENDING_STATUSES.has(status)) {
      return [
        { label: "Confirm", status: "CONFIRMED", style: "bg-emerald-600 text-white hover:bg-emerald-700" },
        { label: "Reject", status: "REJECTED", style: "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60" },
      ];
    }
    if (status === "CONFIRMED") {
      return [
        { label: "Check In", status: "CHECKED_IN", style: "bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60" },
        { label: "Complete", status: "COMPLETED", style: "bg-emerald-600 text-white hover:bg-emerald-700" },
        { label: "No-Show", status: "NO_SHOW", style: "bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700" },
      ];
    }
    if (status === "CHECKED_IN" || status === "IN_PROGRESS") {
      return [
        { label: "Complete", status: "COMPLETED", style: "bg-emerald-600 text-white hover:bg-emerald-700" },
        { label: "Cancel", status: "CANCELLED", style: "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60" },
      ];
    }
    return [];
  };

  const quickNavLinks = [
    { label: "Calendar & New Booking", href: `/admin/${slug}/calendar`, icon: CalendarIcon },
    { label: "All Appointments", href: `/admin/${slug}/appointments`, icon: CalendarDaysIcon },
    { label: "Services", href: `/admin/${slug}/services`, icon: WrenchScrewdriverIcon },
    { label: "Staff Schedules", href: `/admin/${slug}/staff-schedules`, icon: ClockIcon },
    { label: "Clients", href: `/admin/${slug}/consumers`, icon: UsersIcon },
    { label: "Payments", href: `/admin/${slug}/companyPaymentsDashboard`, icon: CreditCardIcon },
    { label: "Notifications", href: `/admin/${slug}/notifications`, icon: BellAlertIcon },
  ];

  const handleExportOperationsCsv = useCallback(() => {
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines: string[] = [
      ["SalesmanPro Booking Operations Report", `Range: ${range}`, `Generated: ${new Date().toISOString()}`].map(esc).join(","),
      "",
      ["KPI", "Value"].map(esc).join(","),
      ["Total Bookings", stats.totalBookings ?? 0].map(esc).join(","),
      ["Today's Bookings", stats.todayBookings ?? 0].map(esc).join(","),
      ["Pending Requests", stats.pendingRequests ?? 0].map(esc).join(","),
      ["Confirmed Active", stats.confirmedBookings ?? 0].map(esc).join(","),
      ["Completed", stats.completedAppointments ?? stats.completedSessions ?? 0].map(esc).join(","),
      ["Cancelled", stats.cancelledBookings ?? 0].map(esc).join(","),
      ["No-Shows", stats.noShows ?? 0].map(esc).join(","),
      ["Conversion Rate (%)", stats.conversionRate ?? 0].map(esc).join(","),
      ["Completion Rate (%)", stats.completionRate ?? 0].map(esc).join(","),
      [`Reconciled Revenue (${currency})`, stats.bookingRevenue ?? 0].map(esc).join(","),
      [`Outstanding Balances (${currency})`, stats.outstandingPayments ?? 0].map(esc).join(","),
      [`Refunded (${currency})`, stats.refundedAmount ?? 0].map(esc).join(","),
      [`Average Booking Value (${currency})`, stats.averageBookingValue ?? 0].map(esc).join(","),
      "",
      ["Top Services", "Bookings", `Reconciled Revenue (${currency})`].map(esc).join(","),
      ...topServices.map((s) => [s.name, s.count, s.revenue].map(esc).join(",")),
      "",
      ["Cancellation Rate (%)", reports?.cancellationRate ?? 0].map(esc).join(","),
      ["No-Show Rate (%)", reports?.noShowRate ?? 0].map(esc).join(","),
      ["Returning Customers (%)", reports?.retentionRate ?? 0].map(esc).join(","),
      "",
      ["Staff Performance", "Bookings", "Completed", "No-Shows", "Hours", `Received (${currency})`].map(esc).join(","),
      ...staffPerformance.map((p) => [p.name, p.bookings, p.completed, p.noShows, p.hours, p.revenue].map(esc).join(",")),
      "",
      ["Staff Availability Today", "Job Title", "Working Today", "On Leave", "Bookings", "Booked Minutes", "Shift Minutes", "Utilization (%)"].map(esc).join(","),
      ...staffAvailability.map((st) =>
        [st.name, st.jobTitle, st.isWorkingToday ? "Yes" : "No", st.onLeave ? "Yes" : "No", st.todayBookingsCount, st.bookedMinutes ?? 0, st.shiftMinutes ?? 0, st.utilizationPct ?? 0]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `booking-operations-${range}-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [range, stats, currency, topServices, staffAvailability, staffPerformance, reports]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Header & Command Bar */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Booking &amp; Appointments
              </h1>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
                Operations Command
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live · 45s
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Live schedule, pending approvals, staff capacity, and reconciled booking revenue.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 print:hidden">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-1">
              {(["7d", "30d", "90d"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => handleRangeChange(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    range === r
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {r === "7d" ? "7 Days" : r === "30d" ? "30 Days" : "90 Days"}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => fetchDashboard(range, true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition disabled:opacity-50"
            >
              <ArrowPathIcon className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>

            {companyId && (
              <button
                type="button"
                onClick={() => setShowQuickBook(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition"
              >
                <PlusIcon className="w-4 h-4" />
                Quick Book
              </button>
            )}

            <button
              type="button"
              onClick={handleExportOperationsCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition"
            >
              Export CSV
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition"
            >
              Print / PDF
            </button>

            <Link
              href={`/admin/${slug}/calendar`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition"
            >
              <CalendarIcon className="w-4 h-4" />
              Calendar
            </Link>
          </div>
        </header>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`flex items-center justify-between px-4 py-3 rounded-xl border text-sm ${
              feedback.type === "success"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60"
                : "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60"
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-1 opacity-70 hover:opacity-100"
              aria-label="Dismiss message"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Quick Navigation Strip */}
        <nav aria-label="Booking module navigation" className="flex flex-wrap gap-2">
          {quickNavLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-700 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Conflict Alert */}
        {(stats.conflictCount || 0) > 0 && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-sm">
            <div className="flex items-center gap-2">
              <ExclamationTriangleIcon className="w-5 h-5 shrink-0" />
              <span>
                <strong>{stats.conflictCount}</strong> overlapping staff booking
                {stats.conflictCount === 1 ? "" : "s"} detected in today&apos;s schedule. Review highlighted rows below.
              </span>
            </div>
            <Link href={`/admin/${slug}/calendar`} className="text-xs font-semibold underline shrink-0">
              Resolve in Calendar
            </Link>
          </div>
        )}

        {(reports?.unassigned || 0) > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 text-sky-900 dark:text-sky-200 text-sm">
            <span>
              <strong>{reports!.unassigned}</strong> upcoming booking{reports!.unassigned === 1 ? " has" : "s have"} nobody assigned. Open one to choose who does it.
            </span>
            <Link href={`/admin/${slug}/settings?tab=booking-policies`} className="text-xs font-semibold underline shrink-0">
              Assign automatically
            </Link>
          </div>
        )}

        {/* Primary Operational KPIs */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Today&apos;s Bookings
              </span>
              <CalendarDaysIcon className="w-5 h-5 text-indigo-500" />
            </div>
            <p className="mt-2 text-3xl font-bold">{stats.todayBookings ?? 0}</p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {stats.upcomingBookings ?? 0} upcoming active · {stats.hoursThisWeek ?? 0}h completed this week
            </p>
          </div>

          <div
            className={`bg-white dark:bg-slate-900 border rounded-2xl p-5 shadow-sm ${
              (stats.pendingRequests ?? 0) > 0
                ? "border-amber-300 dark:border-amber-700/80"
                : "border-slate-200 dark:border-slate-800"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pending Requests
              </span>
              <ClockIcon className="w-5 h-5 text-amber-500" />
            </div>
            <p className="mt-2 text-3xl font-bold">{stats.pendingRequests ?? 0}</p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {(stats.pendingRequests ?? 0) > 0
                ? "Requires confirmation or rescheduling"
                : "All booking requests triaged"}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Reconciled Revenue ({range})
              </span>
              <BanknotesIcon className="w-5 h-5 text-emerald-500" />
            </div>
            <p className="mt-2 text-3xl font-bold">
              {formatCurrency(stats.bookingRevenue ?? 0, currency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Avg {formatCurrency(stats.averageBookingValue ?? 0, currency)} / paid ·{" "}
              <span
                className={
                  (stats.deltas?.revenuePct ?? 0) >= 0
                    ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                    : "text-rose-600 dark:text-rose-400 font-semibold"
                }
              >
                {(stats.deltas?.revenuePct ?? 0) >= 0 ? "+" : ""}
                {stats.deltas?.revenuePct ?? 0}%
              </span>{" "}
              vs prev
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Outstanding Balances ({range})
              </span>
              <CreditCardIcon className="w-5 h-5 text-rose-500" />
            </div>
            <p className="mt-2 text-3xl font-bold">
              {formatCurrency(stats.outstandingPayments ?? 0, currency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Refunded: {formatCurrency(stats.refundedAmount ?? 0, currency)}
            </p>
          </div>
        </section>

        {/* Secondary Operational Metrics Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: `Total (${range})`, value: stats.totalBookings ?? 0 },
            { label: "Confirmed Active", value: stats.confirmedBookings ?? 0 },
            { label: "Completed", value: stats.completedAppointments ?? stats.completedSessions ?? 0 },
            { label: "Cancelled", value: stats.cancelledBookings ?? 0 },
            { label: "No-Shows", value: stats.noShows ?? 0 },
            { label: "Conversion / Clients", value: `${stats.conversionRate ?? 0}% · ${stats.totalClients ?? 0}` },
          ].map((m) => (
            <div
              key={m.label}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3"
            >
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{m.label}</p>
              <p className="mt-0.5 text-lg font-bold">{m.value}</p>
            </div>
          ))}
        </section>

        {/* Main Operational Grid: Today's Schedule + Pending Approvals & Staff */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Today's Schedule (2 cols) */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold">Today&apos;s Schedule</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage check-ins, completions, no-shows, and rescheduling directly.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search client, service, staff..."
                    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <select
                  value={scheduleFilter}
                  onChange={(e) => setScheduleFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled / No-Show</option>
                </select>
              </div>
            </div>

            {filteredTodaySchedule.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <CalendarDaysIcon className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  No matching appointments scheduled for today.
                </p>
                <Link
                  href={`/admin/${slug}/calendar`}
                  className="inline-block mt-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Open Calendar to schedule a booking
                </Link>
              </div>
            ) : (
              <div className="space-y-3 overflow-x-auto">
                {filteredTodaySchedule.map((b) => {
                  const payBadge = getPaymentBadgeClasses(b.paymentStatus, b.depositPaid);
                  const actions = getInlineActions(b.status);
                  return (
                    <div
                      key={b.id}
                      className={`p-4 rounded-xl border transition ${
                        b.hasConflict
                          ? "border-amber-300 bg-amber-50/40 dark:border-amber-700 dark:bg-amber-950/20"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-indigo-300 dark:hover:border-indigo-700"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                              {b.startTime}
                              {b.endTime ? ` – ${b.endTime}` : ""}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              ({b.durationMinutes} min)
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${getStatusBadgeClasses(
                                b.status
                              )}`}
                            >
                              {b.status.replace(/_/g, " ")}
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${payBadge.classes}`}
                            >
                              {payBadge.label} · {formatCurrency(b.totalAmount, currency)}
                            </span>
                            {b.hasConflict && (
                              <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                                Staff Conflict
                              </span>
                            )}
                            {b.reminderStatus && !["COMPLETED", "CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(b.status) && (
                              <span
                                className={`px-2 py-0.5 text-[10px] font-medium rounded-full border ${
                                  b.reminderStatus === "SENT"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60"
                                    : b.reminderStatus === "FAILED"
                                    ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60"
                                    : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                                }`}
                              >
                                Reminder: {b.reminderStatus === "SENT" ? "Sent" : b.reminderStatus === "FAILED" ? "Failed" : "Pending"}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedBooking(b);
                              }}
                              className="font-semibold text-left hover:text-indigo-600 dark:hover:text-indigo-400 underline-offset-2 hover:underline"
                            >
                              {b.customerName}
                            </button>
                            {b.customerPhone && (
                              <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                                <PhoneIcon className="w-3.5 h-3.5" />
                                {b.customerPhone}
                              </span>
                            )}
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {b.serviceName}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                              <UserIcon className="w-3.5 h-3.5" />
                              {b.assignedStaffName}
                            </span>
                          </div>

                          {b.notes && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Note: {b.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {actions.map((act) => (
                            <button
                              key={act.status}
                              type="button"
                              disabled={actionBusyId === b.id}
                              onClick={() => handleBookingTransition(b.id, act.status)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition disabled:opacity-50 ${act.style}`}
                            >
                              {act.label}
                            </button>
                          ))}
                          {["NO_SHOW", "CANCELLED", "REJECTED"].includes(b.status) && companyId && (
                            <button
                              type="button"
                              onClick={() => openQuickBookForRebook(b)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60 transition"
                            >
                              Rebook
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBooking(b);
                              setPayLinkResult(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                          >
                            Details
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Pending Approvals & Staff Availability */}
          <div className="space-y-6">
            {/* Pending Requests Queue */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <SparklesIcon className="w-4 h-4 text-amber-500" />
                  Pending Approvals ({pendingRequests.length})
                </h2>
                <Link
                  href={`/admin/${slug}/appointments`}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  View All
                </Link>
              </div>
              {pendingRequests.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  No pending booking requests right now.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                  {pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button type="button" onClick={() => { setPayLinkResult(null); setSelectedBooking(req); }} className="block max-w-full truncate text-left text-sm font-semibold underline-offset-2 hover:underline">{req.customerName}</button>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {req.serviceName} · {req.bookingDate} at {req.startTime}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border shrink-0 ${getStatusBadgeClasses(
                            req.status
                          )}`}
                        >
                          {req.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={actionBusyId === req.id}
                          onClick={() => handleBookingTransition(req.id, "CONFIRMED")}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition disabled:opacity-50"
                        >
                          <CheckCircleIcon className="w-3.5 h-3.5" />
                          Confirm
                        </button>
                        <button
                          type="button"
                          disabled={actionBusyId === req.id}
                          onClick={() => handleBookingTransition(req.id, "REJECTED")}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold transition disabled:opacity-50"
                        >
                          <XCircleIcon className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Staff Availability Today */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold">Staff Availability Today</h2>
                <Link
                  href={`/admin/${slug}/staff-schedules`}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Manage Shifts
                </Link>
              </div>
              {staffAvailability.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  No active staff profiles configured.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {staffAvailability.map((st) => {
                    const util = st.utilizationPct ?? 0;
                    const barColor = st.hasConflict || util >= 95
                      ? "bg-rose-500"
                      : util >= 75
                      ? "bg-amber-500"
                      : "bg-indigo-500";
                    return (
                      <div
                        key={st.id}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{st.name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {st.onLeave
                                ? "On Approved Leave"
                                : st.isWorkingToday
                                ? `Shift ${st.shiftStart}–${st.shiftEnd}${st.breakStart ? ` (Break ${st.breakStart}–${st.breakEnd})` : ""}`
                                : "Off Today"}
                            </p>
                          </div>
                          <div className="text-right shrink-0 ml-2">
                            <span
                              className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                                st.hasConflict
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
                                  : st.isWorkingToday
                                  ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                                  : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                              }`}
                            >
                              {st.todayBookingsCount} booked · {util}%
                            </span>
                          </div>
                        </div>
                        {st.isWorkingToday && !st.onLeave && (
                          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${barColor}`}
                              style={{ width: `${Math.min(100, util)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Analytics & Reports Row */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <h2 className="text-base font-bold mb-1">Booking Volume Trend</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Daily bookings created over recent days
            </p>
            <VolumeChart data={dashboard.charts?.bookingVolume || []} isDarkMode={isDarkMode} />
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <h2 className="text-base font-bold mb-1">Booking Status Breakdown ({range})</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Completion rate: {stats.completionRate ?? 0}% · Conversion: {stats.conversionRate ?? 0}%
            </p>
            <StatusBreakdownChart
              data={dashboard.charts?.monthlyConversion || null}
              isDarkMode={isDarkMode}
            />
          </div>
        </section>

        {/* Staff performance and customer retention */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <h2 className="text-base font-bold mb-3">Staff Performance ({range})</h2>
            {staffPerformance.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">No assigned bookings in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead className="text-left text-xs text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2 font-medium">Name</th>
                      <th className="py-2 text-right font-medium">Bookings</th>
                      <th className="py-2 text-right font-medium">Completed</th>
                      <th className="py-2 text-right font-medium">No-shows</th>
                      <th className="py-2 text-right font-medium">Hours</th>
                      <th className="py-2 text-right font-medium">Received</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {staffPerformance.map((p) => (
                      <tr key={p.id} className="tabular-nums">
                        <td className="py-2.5 font-medium">{p.name}</td>
                        <td className="py-2.5 text-right">{p.bookings}</td>
                        <td className="py-2.5 text-right">{p.completed}</td>
                        <td className="py-2.5 text-right">{p.noShows}</td>
                        <td className="py-2.5 text-right">{p.hours}</td>
                        <td className="py-2.5 text-right font-semibold">{formatCurrency(p.revenue, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <h2 className="text-base font-bold mb-3">Customers ({range})</h2>
            <dl className="space-y-3 text-sm">
              {[
                ["Customers who booked", reports?.customers ?? 0],
                ["Came back", `${reports?.returningCustomers ?? 0} (${reports?.retentionRate ?? 0}%)`],
                ["Cancelled or declined", `${reports?.cancellationRate ?? 0}%`],
                ["Did not turn up", `${reports?.noShowRate ?? 0}%`],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
                  <dd className="font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Top Services & Upcoming Appointments */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold">Top Booked Services ({range})</h2>
              <Link
                href={`/admin/${slug}/services`}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Manage Services
              </Link>
            </div>
            {topServices.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                No service bookings recorded in this period.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {topServices.map((svc) => (
                  <div key={svc.name} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="font-medium truncate pr-3">{svc.name}</span>
                    <div className="text-right shrink-0">
                      <span className="font-semibold">{svc.count} bookings</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 ml-2">
                        ({formatCurrency(svc.revenue, currency)})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold">Upcoming Appointments</h2>
              <Link
                href={`/admin/${slug}/calendar`}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Full Calendar
              </Link>
            </div>
            {upcomingList.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                No upcoming appointments beyond today.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingList.slice(0, 6).map((up) => (
                  <div key={up.id} className="py-2.5 flex items-center justify-between text-sm gap-3">
                    <div className="min-w-0">
                      <button type="button" onClick={() => { setPayLinkResult(null); setSelectedBooking(up); }} className="block max-w-full truncate text-left font-semibold underline-offset-2 hover:underline">{up.customerName}</button>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {up.serviceName} · {up.assignedStaffName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        {up.bookingDate} · {up.startTime}
                      </p>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 text-[10px] font-semibold rounded-full border ${getStatusBadgeClasses(
                          up.status
                        )}`}
                      >
                        {up.status.replace(/_/g, " ")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Booking Details & Reschedule Modal */}
      {selectedBooking && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-detail-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="booking-detail-title" className="text-lg font-bold">
                  Booking #{selectedBooking.bookingReference}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedBooking.serviceName} · Channel: {selectedBooking.channel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Close details"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <BookingDetailPanel
              key={selectedBooking.id}
              bookingId={selectedBooking.id}
              companyId={companyId}
              staffList={staffAvailability.filter((st) => st.takesBookings !== false)}
              onChanged={(b) => {
                setSelectedBooking((prev) => (prev ? { ...prev, status: b.status, bookingDate: String(b.bookingDate).slice(0, 10), startTime: b.startTime, outstandingAmount: b.balance?.due ?? prev.outstandingAmount, collectedAmount: b.balance?.paid ?? prev.collectedAmount } : prev));
                fetchDashboard(range, true, true);
              }}
            />

            {/* Payment Collection & Pay Link */}
            {selectedBooking.outstandingAmount > 0 && !["CANCELLED", "REJECTED", "EXPIRED"].includes(selectedBooking.status) && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">
                    Outstanding Balance: {formatCurrency(selectedBooking.outstandingAmount, currency)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={creatingPayLink}
                    onClick={() => handleCreatePayLink(selectedBooking)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition disabled:opacity-50"
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    {creatingPayLink ? "Generating..." : "Send Pay Link"}
                  </button>
                  <Link
                    href={`/admin/${slug}/service-pos`}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition"
                  >
                    <CreditCardIcon className="w-3.5 h-3.5" />
                    Collect in POS
                  </Link>
                </div>
                {payLinkResult?.payUrl && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
                    <p className="font-semibold text-emerald-800 dark:text-emerald-300">Payment Link Ready:</p>
                    <div className="flex items-center gap-2">
                      <input
                        readOnly
                        value={payLinkResult.payUrl}
                        className="flex-1 px-2 py-1 rounded border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(payLinkResult.payUrl);
                          setFeedback({ type: "success", text: "Pay link copied to clipboard." });
                        }}
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                      >
                        Copy
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              {getInlineActions(selectedBooking.status).map((act) => (
                <button
                  key={act.status}
                  type="button"
                  disabled={actionBusyId === selectedBooking.id}
                  onClick={() => handleBookingTransition(selectedBooking.id, act.status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition disabled:opacity-50 ${act.style}`}
                >
                  {act.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick-Book / Walk-In Slide-Over Drawer */}
      {showQuickBook && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-book-title"
        >
          <div className="bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 w-full max-w-md h-full overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 id="quick-book-title" className="text-lg font-bold">
                  Quick Book / Walk-In
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time slot availability &amp; conflict protection
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickBook(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Close Quick Book"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickBookSubmit} className="space-y-3.5 text-sm">
              {companyId && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Existing Customer Lookup
                  </label>
                  <POSCustomerSelector
                    companyId={companyId}
                    selectedCustomer={selectedCustomer}
                    onSelectCustomer={handleSelectQuickCustomer}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">Customer Name *</label>
                <input
                  required
                  value={quickForm.customerName}
                  onChange={(e) => setQuickForm((p) => ({ ...p, customerName: e.target.value }))}
                  placeholder="Full name"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">Phone *</label>
                  <input
                    required
                    value={quickForm.customerPhone}
                    onChange={(e) => setQuickForm((p) => ({ ...p, customerPhone: e.target.value }))}
                    placeholder="07..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    value={quickForm.customerEmail}
                    onChange={(e) => setQuickForm((p) => ({ ...p, customerEmail: e.target.value }))}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Service</label>
                <select
                  value={quickForm.serviceId}
                  onChange={(e) => setQuickForm((p) => ({ ...p, serviceId: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="">General Service</option>
                  {servicesList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({formatCurrency(s.price, currency)} · {s.durationMinutes}m)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Assigned Staff</label>
                <select
                  value={quickForm.staffId}
                  onChange={(e) => setQuickForm((p) => ({ ...p, staffId: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="">Any Available Staff</option>
                  {staffAvailability.filter((st) => st.takesBookings !== false).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.jobTitle})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={quickForm.bookingDate}
                    onChange={(e) => setQuickForm((p) => ({ ...p, bookingDate: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Start Time *</label>
                  <input
                    type="time"
                    required
                    value={quickForm.startTime}
                    onChange={(e) => setQuickForm((p) => ({ ...p, startTime: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
              </div>

              {/* Live Open Slots */}
              <div>
                <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  Live Open Slots for {quickForm.bookingDate}
                </span>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {quickSlots
                    .filter((s) => s.available)
                    .slice(0, 12)
                    .map((s) => (
                      <button
                        key={`${s.startTime}-${s.staffId || "any"}`}
                        type="button"
                        onClick={() =>
                          setQuickForm((p) => ({
                            ...p,
                            startTime: s.startTime,
                            staffId: s.staffId || p.staffId,
                          }))
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                          quickForm.startTime === s.startTime
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                        }`}
                      >
                        {s.startTime}
                      </button>
                    ))}
                  {quickSlots.filter((s) => s.available).length === 0 && (
                    <span className="text-[11px] text-slate-400">
                      No open slots detected (manual override still checked on save).
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={quickForm.notes}
                  onChange={(e) => setQuickForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Optional customer instructions or internal note"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>

              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={quickForm.isWalkIn}
                  onChange={(e) => setQuickForm((p) => ({ ...p, isWalkIn: e.target.checked }))}
                />
                Walk-in customer (skip manual approval)
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowQuickBook(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={quickBookSaving}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition disabled:opacity-50"
                >
                  {quickBookSaving ? "Scheduling..." : "Confirm Booking"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
