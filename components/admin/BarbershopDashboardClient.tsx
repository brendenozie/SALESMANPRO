"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import Link from "next/link";
import {
  ScissorsIcon,
  CalendarDaysIcon,
  UsersIcon,
  ClockIcon,
  CurrencyDollarIcon,
  CheckCircleIcon,
  ArrowPathIcon,
  ShoppingBagIcon,
  UserPlusIcon,
  TicketIcon,
  ExclamationTriangleIcon,
  BanknotesIcon,
  PlusIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  ChartBarIcon,
  SparklesIcon,
  PlayIcon,
  CheckIcon,
  NoSymbolIcon,
  ChatBubbleLeftEllipsisIcon,
  StarIcon,
} from "@heroicons/react/24/outline";
import POSWalkInQueuePanel from "@/components/pos/POSWalkInQueueDrawer";
import SalonTimelineGrid from "@/components/admin/SalonTimelineGrid";
import type {
  BarbershopBookingItem,
  BarbershopCustomerItem,
  BarbershopDashboardData,
  BarbershopPeriod,
} from "@/lib/services/barbershopDashboard";

export interface BarbershopDashboardProps extends Partial<BarbershopDashboardData> {
  slug: string;
  companyId?: string;
  companyName?: string;
  verticalKey?: string;
  category?: string;
  variant?: string;
}

const PERIOD_OPTIONS: { value: BarbershopPeriod; label: string }[] = [
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "month", label: "This Month" },
  { value: "90d", label: "Last 90 Days" },
];

const STATUS_BADGE: Record<string, string> = {
  CONFIRMED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  CHECKED_IN: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200 dark:border-sky-800",
  IN_PROGRESS: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800",
  COMPLETED: "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-800",
  REQUESTED: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  PENDING_APPROVAL: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  AWAITING_DEPOSIT: "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border-orange-200 dark:border-orange-800",
  RESCHEDULE_REQUESTED: "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800",
  CANCELLED: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800",
  REJECTED: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800",
  NO_SHOW: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700",
};

const BARBER_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  IN_CHAIR: { label: "In Chair", cls: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300" },
  AVAILABLE: { label: "Available", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300" },
  ON_BREAK: { label: "On Break", cls: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300" },
  OFF_DUTY: { label: "Off Duty", cls: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400" },
  ON_LEAVE: { label: "On Leave", cls: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" },
};

export default function BarbershopDashboardClient(initialProps: BarbershopDashboardProps) {
  const effectiveSlug = initialProps.slug || "barbershop";
  const companyId = initialProps.companyId || "";
  const companyName = initialProps.companyName;

  const isSalonSpa = useMemo(() => {
    const vk = (initialProps.verticalKey || "").toLowerCase();
    const cat = (initialProps.category || "").toLowerCase();
    const varStr = (initialProps.variant || "").toLowerCase();
    return (
      vk === "salon-spa" ||
      cat.includes("salon") ||
      cat === "spa" ||
      varStr.includes("salon") ||
      varStr === "spa"
    );
  }, [initialProps.verticalKey, initialProps.category, initialProps.variant]);

  const copy = useMemo(
    () =>
      isSalonSpa
        ? {
            overviewBadge: "Salon & Spa Overview",
            defaultTitle: "Salon & Spa Command Center",
            subtitle:
              "Daily treatment schedule, stylist & therapist utilization, realized revenue, and walk-in operations.",
            staffSingular: "Stylist",
            staffPlural: "Stylists",
            staffActiveLabel: "Active Stylists",
            inSessionLabel: "in session",
            inSessionBadge: "In Session",
            posLabel: "Salon POS",
            notesLabel: "Treatment Notes",
            notesModalTitle: "Client Treatment & Formula Card",
            saveNotesLabel: "Save Treatment Notes",
            verticalCode: "SALON_BEAUTY",
            queueTitle: "Walk-In Reception Queue",
            scheduleTitle: "Appointment Schedule & Treatment Queue",
            staffSectionTitle: "Stylists & Therapists Performance",
            staffSectionSub:
              "Live availability, daily shift hours, completed treatments, utilization, and realized revenue",
            manageStaffLabel: "Manage Team",
            servicesEmpty: "No salon or spa treatments configured yet.",
            inventoryEmpty: "All beauty & retail products are adequately stocked.",
            lowStockAlert: "Low-stock beauty & retail products",
            tipLabel: "Stylist / Therapist Tip",
            unassignedLabel: "Unassigned Stylist",
            anyStaffOption: "Any Available Stylist",
            allStaffOption: "All Stylists",
            noStaffEmpty: "No active stylists or therapists found. Add staff members to assign rooms and schedules.",
          }
        : {
            overviewBadge: "Barbershop Overview",
            defaultTitle: "Barbershop Command Center",
            subtitle:
              "Daily chair schedule, barber utilization, realized revenue, and walk-in operations.",
            staffSingular: "Barber",
            staffPlural: "Barbers",
            staffActiveLabel: "Active Barbers",
            inSessionLabel: "in chair",
            inSessionBadge: "In Chair",
            posLabel: "Barber POS",
            notesLabel: "Cut Notes",
            notesModalTitle: "Client Cut Card & History",
            saveNotesLabel: "Save Cut Notes",
            verticalCode: "BARBERSHOP",
            queueTitle: "Walk-In Chair Queue",
            scheduleTitle: "Appointment Schedule & Chair Queue",
            staffSectionTitle: "Barbers & Chair Performance",
            staffSectionSub:
              "Live availability, daily shift hours, completed cuts, utilization, and realized revenue",
            manageStaffLabel: "Manage Barbers",
            servicesEmpty: "No grooming services configured yet.",
            inventoryEmpty: "All retail grooming products are adequately stocked.",
            lowStockAlert: "Low-stock grooming products",
            tipLabel: "Barber Tip",
            unassignedLabel: "Unassigned Barber",
            anyStaffOption: "Any Available Barber",
            allStaffOption: "All Barbers",
            noStaffEmpty: "No active barbers found. Add staff members to assign chairs and schedules.",
          },
    [isSalonSpa],
  );

  const [data, setData] = useState<BarbershopDashboardProps>(initialProps);
  const [period, setPeriod] = useState<BarbershopPeriod>(initialProps.period || "30d");
  const [refreshing, setRefreshing] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Schedule filters
  const [scheduleTab, setScheduleTab] = useState<"today" | "upcoming" | "pending" | "unpaid">("today");
  const [scheduleViewMode, setScheduleViewMode] = useState<"list" | "timeline">("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [barberFilter, setBarberFilter] = useState("ALL");
  const [trendMode, setTrendMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const [bottomTab, setBottomTab] = useState<"services" | "customers" | "inventory" | "reviews">("services");

  // Confirmation modal for Cancel / No-Show
  const [statusConfirmTarget, setStatusConfirmTarget] = useState<{
    booking: BarbershopBookingItem;
    nextStatus: "CANCELLED" | "NO_SHOW";
  } | null>(null);

  // Action states
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);

  // New Appointment Modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerEmail, setNewCustomerEmail] = useState("");
  const [newSelectedServiceIds, setNewSelectedServiceIds] = useState<string[]>([]);
  const [newStaffId, setNewStaffId] = useState("");
  const [newResourceId, setNewResourceId] = useState("");
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newStartTime, setNewStartTime] = useState("09:00");
  const [newIsWalkIn, setNewIsWalkIn] = useState(false);
  const [newRecurrence, setNewRecurrence] = useState<"NONE" | "WEEKLY" | "BI_WEEKLY" | "MONTHLY">("NONE");
  const [newNotes, setNewNotes] = useState("");
  const [availableSlots, setAvailableSlots] = useState<{ startTime: string; endTime: string; available: boolean }[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submittingNew, setSubmittingNew] = useState(false);

  // Reschedule Modal
  const [rescheduleTarget, setRescheduleTarget] = useState<BarbershopBookingItem | null>(null);
  const [reschedDate, setReschedDate] = useState("");
  const [reschedTime, setReschedTime] = useState("");
  const [reschedStaffId, setReschedStaffId] = useState("");
  const [reschedSlots, setReschedSlots] = useState<{ startTime: string; endTime: string; available: boolean }[]>([]);
  const [loadingReschedSlots, setLoadingReschedSlots] = useState(false);
  const [submittingResched, setSubmittingResched] = useState(false);

  // Payment Modal (with Tip)
  const [paymentTarget, setPaymentTarget] = useState<BarbershopBookingItem | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("MPESA");
  const [paymentTip, setPaymentTip] = useState("0");
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Client Cut Card Modal
  const [cutCardBooking, setCutCardBooking] = useState<BarbershopBookingItem | null>(null);
  const [cutCardCustomer, setCutCardCustomer] = useState<BarbershopCustomerItem | null>(null);
  const [cutNotesDraft, setCutNotesDraft] = useState("");
  const [beautyProfileDraft, setBeautyProfileDraft] = useState({
    hairOrSkinType: "",
    allergies: "",
    formulaBrand: "",
    formulaShade: "",
    developerVolume: "",
    processingMinutes: "",
    beforePhotoUrl: "",
    afterPhotoUrl: "",
  });
  const [savingCutNotes, setSavingCutNotes] = useState(false);

  const currency = data.currency || "KES";
  const metrics = data.metrics || {
    todayAppointments: 0,
    completedToday: 0,
    upcomingToday: 0,
    pendingBookings: 0,
    confirmedToday: 0,
    inChairNow: 0,
    cancelledToday: 0,
    noShowsToday: 0,
    walkInsToday: 0,
    todayRevenue: 0,
    dailyRevenue: 0,
    weeklyRevenue: 0,
    monthlyRevenue: 0,
    periodRevenue: 0,
    serviceRevenuePeriod: 0,
    productSalesPeriod: 0,
    discountsPeriod: 0,
    outstandingPaymentsCount: 0,
    outstandingPaymentsAmount: 0,
    activeBarbers: 0,
    availableBarbers: 0,
    availableChairs: 0,
    totalCustomers: 0,
    newCustomersMonth: 0,
    returningCustomers: 0,
    averageAppointmentValue: 0,
    groomingServices: 0,
    retailProductsCount: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    inventoryValuation: 0,
    paidAppointmentsCount: 0,
    unpaidAppointmentsCount: 0,
    refundedCount: 0,
    refundedAmount: 0,
    cancelledPeriodCount: 0,
    noShowPeriodCount: 0,
    reviewsCount: 0,
    averageRating: 0,
  };

  const formatMoney = useCallback(
    (amount: number) => `${currency} ${Number(amount || 0).toLocaleString()}`,
    [currency],
  );

  const fetchDashboard = useCallback(
    async (targetPeriod: BarbershopPeriod = period, bypassCache = false) => {
      setRefreshing(true);
      try {
        const res = await fetch(
          `/api/admin/dashboard/barbershop/${encodeURIComponent(effectiveSlug)}?period=${targetPeriod}${bypassCache ? "&refresh=1" : ""}`,
        );
        const json = await res.json();
        if (res.ok && json?.success && json?.data) {
          setData((prev) => ({ ...prev, ...json.data }));
        }
      } catch (err) {
        console.error("Failed to refresh barbershop dashboard:", err);
      } finally {
        setRefreshing(false);
      }
    },
    [effectiveSlug, period],
  );

  const handlePeriodChange = (next: BarbershopPeriod) => {
    setPeriod(next);
    fetchDashboard(next, false);
  };

  const selectedComboServices = useMemo(
    () => (data.services || []).filter((s) => newSelectedServiceIds.includes(s.id)),
    [data.services, newSelectedServiceIds],
  );
  const comboTotalDuration = useMemo(
    () =>
      selectedComboServices.length > 0
        ? selectedComboServices.reduce((sum, s) => sum + (s.durationMinutes || 30), 0)
        : 30,
    [selectedComboServices],
  );
  const comboTotalPrice = useMemo(
    () => selectedComboServices.reduce((sum, s) => sum + (s.price || 0), 0),
    [selectedComboServices],
  );

  // Fetch availability for New Appointment modal
  useEffect(() => {
    if (!showNewModal || !companyId || !newDate) return;
    let active = true;
    setLoadingSlots(true);
    const params = new URLSearchParams({
      companyId,
      date: newDate,
      duration: String(comboTotalDuration),
    });
    if (newSelectedServiceIds[0]) params.set("serviceId", newSelectedServiceIds[0]);
    if (newStaffId) params.set("staffId", newStaffId);
    if (newResourceId) params.set("resourceId", newResourceId);
    fetch(`/api/services/availability?${params.toString()}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        const slots = Array.isArray(json?.slots) ? json.slots : [];
        setAvailableSlots(slots);
        const firstOpen = slots.find((s: any) => s.available);
        if (firstOpen) setNewStartTime(firstOpen.startTime);
      })
      .catch(() => {
        if (active) setAvailableSlots([]);
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [showNewModal, companyId, newDate, newSelectedServiceIds, comboTotalDuration, newStaffId, newResourceId]);

  // Fetch availability for Reschedule modal
  useEffect(() => {
    if (!rescheduleTarget || !companyId || !reschedDate) return;
    let active = true;
    setLoadingReschedSlots(true);
    const params = new URLSearchParams({
      companyId,
      date: reschedDate,
      duration: String(rescheduleTarget.durationMinutes || 30),
    });
    if (rescheduleTarget.marketplaceListingId) params.set("serviceId", rescheduleTarget.marketplaceListingId);
    if (reschedStaffId) params.set("staffId", reschedStaffId);
    fetch(`/api/services/availability?${params.toString()}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        const slots = Array.isArray(json?.slots) ? json.slots : [];
        setReschedSlots(slots);
      })
      .catch(() => {
        if (active) setReschedSlots([]);
      })
      .finally(() => {
        if (active) setLoadingReschedSlots(false);
      });
    return () => {
      active = false;
    };
  }, [rescheduleTarget, companyId, reschedDate, reschedStaffId]);

  const handleBookingTransition = async (bookingId: string, nextStatus: string, reason?: string) => {
    setBusyBookingId(bookingId);
    setBannerMsg(null);
    try {
      const res = await fetch("/api/services/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: bookingId, status: nextStatus, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || `Failed to update status to ${nextStatus}`);
      }
      setBannerMsg({ type: "success", text: `Appointment updated to ${nextStatus.replace(/_/g, " ")}.` });
      await fetchDashboard(period, true);
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err?.message || "Failed to update appointment." });
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    setSubmittingNew(true);
    setBannerMsg(null);
    try {
      const itemsPayload = selectedComboServices.map((s) => ({
        marketplaceListingId: s.id,
        title: s.name,
        quantity: 1,
        unitPrice: s.price,
        durationMinutes: s.durationMinutes || 30,
      }));
      const isRecurring = newRecurrence !== "NONE" && !newIsWalkIn;
      const res = await fetch(isRecurring ? "/api/services/recurring" : "/api/services/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isRecurring
            ? {
                companyId,
                marketplaceListingId: selectedComboServices[0]?.id || undefined,
                assignedStaffId: newStaffId || undefined,
                resourceId: newResourceId || undefined,
                customerName: newCustomerName.trim(),
                customerPhone: newCustomerPhone.trim(),
                customerEmail: newCustomerEmail.trim() || undefined,
                firstDate: newDate,
                startTime: newStartTime,
                durationMinutes: comboTotalDuration,
                frequency: newRecurrence,
                vertical: copy.verticalCode,
              }
            : {
                companyId,
                marketplaceListingId: selectedComboServices[0]?.id || undefined,
                items: itemsPayload.length > 0 ? itemsPayload : undefined,
                assignedStaffId: newStaffId || undefined,
                resourceId: newResourceId || undefined,
                customerName: newCustomerName.trim(),
                customerPhone: newCustomerPhone.trim(),
                customerEmail: newCustomerEmail.trim() || undefined,
                bookingDate: newDate,
                startTime: newStartTime,
                durationMinutes: comboTotalDuration,
                basePrice: comboTotalPrice,
                totalAmount: comboTotalPrice,
                isWalkIn: newIsWalkIn,
                channel: newIsWalkIn ? "POS" : "WEBSITE",
                notes: newNotes.trim() || undefined,
                vertical: copy.verticalCode,
              },
        ),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to create appointment");
      }
      setShowNewModal(false);
      setNewCustomerName("");
      setNewCustomerPhone("");
      setNewCustomerEmail("");
      setNewSelectedServiceIds([]);
      setNewResourceId("");
      setNewRecurrence("NONE");
      setNewNotes("");
      setBannerMsg({ type: "success", text: "Appointment booked successfully." });
      await fetchDashboard(period, true);
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err?.message || "Failed to create appointment." });
    } finally {
      setSubmittingNew(false);
    }
  };

  const handleSendReminder = async (bookingId: string) => {
    setBusyBookingId(bookingId);
    setBannerMsg(null);
    try {
      const res = await fetch("/api/services/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: bookingId, action: "SEND_REMINDER" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to send reminder");
      }
      setBannerMsg({ type: "success", text: "Appointment reminder dispatched & logged." });
      await fetchDashboard(period, true);
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err?.message || "Failed to send reminder." });
    } finally {
      setBusyBookingId(null);
    }
  };

  const [uploadingPhotoField, setUploadingPhotoField] = useState<"beforePhotoUrl" | "afterPhotoUrl" | null>(null);

  const handleUploadTreatmentPhoto = async (
    file: File | undefined,
    field: "beforePhotoUrl" | "afterPhotoUrl",
  ) => {
    if (!file) return;
    setUploadingPhotoField(field);
    try {
      const sessRes = await fetch(
        `/api/media/upload-session?filename=${encodeURIComponent(file.name)}&type=image&contentType=${encodeURIComponent(file.type || "image/jpeg")}`,
      );
      if (!sessRes.ok) throw new Error("Failed to get upload session");
      const { uploadUrl, publicUrl } = await sessRes.json();
      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "image/jpeg" },
        body: file,
      });
      if (!putRes.ok) throw new Error("Failed to upload photo");
      setBeautyProfileDraft((p) => ({ ...p, [field]: publicUrl }));
      setBannerMsg({ type: "success", text: "Photo uploaded to Media Library." });
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err?.message || "Photo upload failed." });
    } finally {
      setUploadingPhotoField(null);
    }
  };

  const handleSaveCutNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cutCardBooking) return;
    setSavingCutNotes(true);
    try {
      const res = await fetch("/api/services/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: cutCardBooking.id,
          cutNotes: cutNotesDraft,
          beautyProfile: isSalonSpa
            ? {
                hairOrSkinType: beautyProfileDraft.hairOrSkinType,
                allergies: beautyProfileDraft.allergies,
                formulaBrand: beautyProfileDraft.formulaBrand,
                formulaShade: beautyProfileDraft.formulaShade,
                developerVolume: beautyProfileDraft.developerVolume,
                processingMinutes: beautyProfileDraft.processingMinutes
                  ? Number(beautyProfileDraft.processingMinutes)
                  : undefined,
                beforePhotoUrl: beautyProfileDraft.beforePhotoUrl,
                afterPhotoUrl: beautyProfileDraft.afterPhotoUrl,
              }
            : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to save cut notes");
      }
      setCutCardBooking(null);
      setCutCardCustomer(null);
      setBannerMsg({ type: "success", text: `Client ${copy.notesLabel.toLowerCase()} saved.` });
      await fetchDashboard(period, true);
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err?.message || "Failed to save cut notes." });
    } finally {
      setSavingCutNotes(false);
    }
  };

  const openCutCardForBooking = (b: BarbershopBookingItem) => {
    const matched = (data.customers || []).find(
      (c) => (b.customerPhone && c.phone === b.customerPhone) || c.name === b.customerName,
    ) || null;
    setCutCardBooking(b);
    setCutCardCustomer(matched);
    setCutNotesDraft(b.cutNotes || matched?.cutNotes || b.notes || "");
    const bp = b.beautyProfile || {};
    setBeautyProfileDraft({
      hairOrSkinType: bp.hairOrSkinType || "",
      allergies: bp.allergies || "",
      formulaBrand: bp.formulaBrand || "",
      formulaShade: bp.formulaShade || "",
      developerVolume: bp.developerVolume || "",
      processingMinutes: bp.processingMinutes ? String(bp.processingMinutes) : "",
      beforePhotoUrl: bp.beforePhotoUrl || "",
      afterPhotoUrl: bp.afterPhotoUrl || "",
    });
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setSubmittingResched(true);
    setBannerMsg(null);
    try {
      const res = await fetch("/api/services/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: rescheduleTarget.id,
          newDate: reschedDate,
          newStartTime: reschedTime,
          assignedStaffId: reschedStaffId || undefined,
          reason: isSalonSpa ? "Rescheduled from Salon & Spa Dashboard" : "Rescheduled from Barbershop Dashboard",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to reschedule appointment");
      }
      setRescheduleTarget(null);
      setBannerMsg({ type: "success", text: "Appointment rescheduled successfully." });
      await fetchDashboard(period, true);
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err?.message || "Slot conflict or reschedule error." });
    } finally {
      setSubmittingResched(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    setSubmittingPayment(true);
    setBannerMsg(null);
    try {
      const tipVal = Math.max(0, Number(paymentTip) || 0);
      const res = await fetch("/api/services/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: paymentTarget.id,
          paymentStatus: "COMPLETED",
          paymentMethod,
          tipAmount: tipVal,
          reason: `Paid via ${paymentMethod}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to record payment");
      }
      setPaymentTarget(null);
      setPaymentTip("0");
      setBannerMsg({ type: "success", text: `Payment recorded (${paymentMethod}${tipVal > 0 ? ` + ${formatMoney(tipVal)} tip` : ""}).` });
      await fetchDashboard(period, true);
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err?.message || "Failed to record payment." });
    } finally {
      setSubmittingPayment(false);
    }
  };

  const activeBookingList = useMemo(() => {
    const base =
      scheduleTab === "today"
        ? data.todaySchedule || []
        : scheduleTab === "upcoming"
        ? data.upcomingBookings || []
        : scheduleTab === "pending"
        ? data.pendingApprovals || []
        : data.unpaidCompleted || [];

    return base.filter((item) => {
      if (barberFilter !== "ALL" && item.assignedStaffId !== barberFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.customerName.toLowerCase().includes(q) ||
          item.customerPhone.toLowerCase().includes(q) ||
          item.serviceName.toLowerCase().includes(q) ||
          (item.assignedStaffName || "").toLowerCase().includes(q) ||
          (item.bookingReference || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scheduleTab, data.todaySchedule, data.upcomingBookings, data.pendingApprovals, data.unpaidCompleted, barberFilter, searchQuery]);

  const trendSeries = useMemo(() => {
    if (trendMode === "weekly") return data.charts?.weeklyTrends || [];
    if (trendMode === "monthly") return data.charts?.monthlyTrends || [];
    return data.charts?.dailyTrends || [];
  }, [trendMode, data.charts]);

  const maxTrendRevenue = Math.max(1, ...trendSeries.map((t) => t.revenue || 0));

  const retentionPct =
    metrics.totalCustomers > 0
      ? Math.min(100, Math.round((metrics.returningCustomers / metrics.totalCustomers) * 100))
      : 0;

  const primaryKpis = [
    {
      title: "Today's Appointments",
      value: metrics.todayAppointments,
      subtitle: `${metrics.completedToday} completed · ${metrics.upcomingToday} upcoming · ${metrics.walkInsToday ?? 0} walk-ins`,
      icon: CalendarDaysIcon,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50",
      href: `/admin/${effectiveSlug}/appointments`,
    },
    {
      title: "Today's Revenue",
      value: formatMoney(metrics.todayRevenue),
      subtitle: `Weekly: ${formatMoney(metrics.weeklyRevenue)} · Monthly: ${formatMoney(metrics.monthlyRevenue)}`,
      icon: CurrencyDollarIcon,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50",
      href: `/admin/${effectiveSlug}/revenuereport`,
    },
    {
      title: copy.staffActiveLabel,
      value: metrics.activeBarbers,
      subtitle: `${metrics.availableBarbers} available · ${metrics.inChairNow} ${copy.inSessionLabel}`,
      icon: UsersIcon,
      accent: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50",
      href: `/admin/${effectiveSlug}/staff-members`,
    },
    {
      title: "Pending Bookings",
      value: metrics.pendingBookings,
      subtitle: `${metrics.cancelledToday} cancelled · ${metrics.noShowsToday} no-shows today`,
      icon: ClockIcon,
      accent: "text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50",
      href: `/admin/${effectiveSlug}/appointments`,
    },
  ];

  const secondaryKpis = [
    {
      label: "Service vs Retail Sales",
      value: formatMoney(metrics.periodRevenue),
      sub: `Services: ${formatMoney(metrics.serviceRevenuePeriod ?? 0)} · Retail: ${formatMoney(metrics.productSalesPeriod ?? 0)}`,
    },
    {
      label: "Outstanding Payments",
      value: formatMoney(metrics.outstandingPaymentsAmount),
      sub: `${metrics.outstandingPaymentsCount} unpaid completed · Avg ${formatMoney(metrics.averageAppointmentValue)}`,
    },
    {
      label: "Customer Insights",
      value: metrics.totalCustomers,
      sub: `${metrics.newCustomersMonth} new this mo · ${metrics.returningCustomers} returning (${retentionPct}%)`,
    },
    {
      label: "Services & Inventory",
      value: `${metrics.groomingServices} services`,
      sub: `${metrics.retailProductsCount} products · ${metrics.outOfStockCount ?? 0} out · ${metrics.lowStockCount} low`,
    },
  ];

  const prioritiesCount =
    (data.pendingApprovals?.length || 0) +
    (data.conflicts?.length || 0) +
    (data.unpaidCompleted?.length || 0) +
    (data.lowStockProducts?.length || 0);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 md:p-6 lg:p-8 space-y-6 font-sans transition-colors">
      {/* Header Banner */}
      <header className="rounded-2xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                {isSalonSpa ? <SparklesIcon className="w-3.5 h-3.5" /> : <ScissorsIcon className="w-3.5 h-3.5" />}
                {copy.overviewBadge}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Operations
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {companyName || copy.defaultTitle}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {copy.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Reporting period"
              value={period}
              onChange={(e) => handlePeriodChange(e.target.value as BarbershopPeriod)}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => fetchDashboard(period, true)}
              disabled={refreshing}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition"
              title="Refresh dashboard"
            >
              <ArrowPathIcon className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
            >
              <PlusIcon className="w-4 h-4" />
              New Appointment
            </button>

            <Link
              href={`/admin/${effectiveSlug}/service-pos`}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
            >
              <TicketIcon className="w-4 h-4" />
              {copy.posLabel}
            </Link>

            <Link
              href={`/admin/${effectiveSlug}/calendar`}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition flex items-center gap-1.5"
            >
              <CalendarDaysIcon className="w-4 h-4" />
              Calendar
            </Link>
          </div>
        </div>
      </header>

      {bannerMsg && (
        <div
          className={`flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium border ${
            bannerMsg.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
              : "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button type="button" onClick={() => setBannerMsg(null)} aria-label="Dismiss">
            <XMarkIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {primaryKpis.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md transition"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {card.title}
              </span>
              <div className={`p-2 rounded-xl ${card.accent}`}>
                <card.icon className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{card.value}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.subtitle}</p>
          </Link>
        ))}
      </section>

      {/* Secondary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {secondaryKpis.map((item) => (
          <div
            key={item.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.label}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">{item.value}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.sub}</p>
          </div>
        ))}
      </section>

      {/* Main Operational Workspace: Schedule (2/3) + Priorities & Walk-In (1/3) */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Appointment Schedule */}
        <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {copy.scheduleTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Confirm, check-in, start, complete, reschedule, or record payment
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 mr-1">
                <button
                  type="button"
                  onClick={() => setScheduleViewMode("list")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    scheduleViewMode === "list"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleViewMode("timeline")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    scheduleViewMode === "timeline"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  Timeline
                </button>
              </div>
              {[
                { key: "today", label: `Today (${(data.todaySchedule || []).length})` },
                { key: "upcoming", label: `Upcoming (${(data.upcomingBookings || []).length})` },
                { key: "pending", label: `Pending (${(data.pendingApprovals || []).length})` },
                { key: "unpaid", label: `Unpaid (${(data.unpaidCompleted || []).length})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setScheduleTab(t.key as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    scheduleTab === t.key
                      ? "bg-amber-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer, phone, service, or ref..."
                className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <select
              aria-label={`Filter by ${copy.staffSingular.toLowerCase()}`}
              value={barberFilter}
              onChange={(e) => setBarberFilter(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="ALL">{copy.allStaffOption}</option>
              {(data.barbers || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Appointment List or Multi-Stylist Timeline Grid */}
          {scheduleViewMode === "timeline" ? (
            <SalonTimelineGrid
              bookings={data.todaySchedule || []}
              staff={data.barbers || []}
              resources={data.resources || []}
              staffSingular={copy.staffSingular}
              currency={currency}
              onSelectBooking={(b) => openCutCardForBooking(b)}
              onBookSlot={(staffId, startTime) => {
                setNewStaffId(staffId);
                setNewDate(new Date().toISOString().slice(0, 10));
                setNewStartTime(startTime);
                setShowNewModal(true);
              }}
              onRescheduleDrop={async (booking, targetStaffId, targetStartTime) => {
                setBusyBookingId(booking.id);
                setBannerMsg(null);
                try {
                  const res = await fetch("/api/services/bookings", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      id: booking.id,
                      newDate: booking.bookingDate.slice(0, 10),
                      newStartTime: targetStartTime,
                      assignedStaffId: targetStaffId || undefined,
                      reason: "Drag-and-drop rescheduled on timeline",
                    }),
                  });
                  const json = await res.json();
                  if (!res.ok || !json.success) {
                    throw new Error(json?.error || "Slot conflict while rescheduling");
                  }
                  setBannerMsg({
                    type: "success",
                    text: `Moved ${booking.customerName} to ${targetStartTime}.`,
                  });
                  await fetchDashboard(period, true);
                } catch (err: any) {
                  setBannerMsg({
                    type: "error",
                    text: err?.message || "Could not move appointment to that slot.",
                  });
                } finally {
                  setBusyBookingId(null);
                }
              }}
            />
          ) : activeBookingList.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto pr-1">
              {activeBookingList.map((b) => {
                const isBusy = busyBookingId === b.id;
                const badgeCls = STATUS_BADGE[b.status] || STATUS_BADGE.CONFIRMED;
                const isTerminal = ["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(b.status);
                const canConfirm = ["REQUESTED", "PENDING_APPROVAL", "AWAITING_DEPOSIT", "RESCHEDULE_REQUESTED"].includes(b.status);
                const canCheckIn = b.status === "CONFIRMED";
                const canStart = b.status === "CONFIRMED" || b.status === "CHECKED_IN";
                const canComplete = ["CONFIRMED", "CHECKED_IN", "IN_PROGRESS"].includes(b.status);
                const canPay = !isTerminal && b.paymentStatus !== "COMPLETED" && b.paymentStatus !== "REFUNDED";

                return (
                  <div key={b.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-center shrink-0 min-w-[68px]">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{b.startTime}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {scheduleTab !== "today" ? b.bookingDate.slice(5, 10) : `${b.durationMinutes}m`}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openCutCardForBooking(b)}
                            className="text-sm font-bold text-slate-900 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 underline-offset-2 hover:underline truncate text-left"
                            title="Open Client Cut Card & History"
                          >
                            {b.customerName}
                          </button>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}`}>
                            {b.status.replace(/_/g, " ")}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              b.paymentStatus === "COMPLETED"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                            }`}
                          >
                            {b.paymentStatus === "COMPLETED" ? "Paid" : "Unpaid"}
                          </span>
                          {b.noShowCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                              {b.noShowCount} No-Show · Deposit
                            </span>
                          )}
                          {b.activePackageSessionsRemaining && b.activePackageSessionsRemaining > 0 && (
                            <Link
                              href={`/admin/${effectiveSlug}/service-pos?bookingId=${b.id}`}
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 hover:bg-purple-200 transition"
                              title={`Active ${b.activePackageLabel || "Package"} — click to redeem in POS`}
                            >
                              {b.activePackageSessionsRemaining} pkg left · Redeem
                            </Link>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                          {b.serviceName} · {b.assignedStaffName || copy.unassignedLabel} · {formatMoney(b.totalAmount)}
                          {b.tipAmount > 0 ? ` (+${formatMoney(b.tipAmount)} tip)` : ""}
                        </p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                          {b.customerPhone} {b.bookingReference ? `· ${b.bookingReference}` : ""} {b.isWalkIn ? "· Walk-in" : `· ${b.channel}`}
                          {b.cutNotes ? ` · ${copy.notesLabel}: ${b.cutNotes}` : ""}
                        </p>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {canConfirm && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleBookingTransition(b.id, "CONFIRMED")}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition disabled:opacity-50"
                        >
                          Confirm
                        </button>
                      )}
                      {canCheckIn && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleBookingTransition(b.id, "CHECKED_IN")}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-600 hover:bg-sky-700 text-white transition disabled:opacity-50"
                        >
                          Arrived
                        </button>
                      )}
                      {canStart && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleBookingTransition(b.id, "IN_PROGRESS")}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition flex items-center gap-1 disabled:opacity-50"
                        >
                          <PlayIcon className="w-3 h-3" />
                          Start
                        </button>
                      )}
                      {canComplete && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleBookingTransition(b.id, "COMPLETED")}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-teal-600 hover:bg-teal-700 text-white transition flex items-center gap-1 disabled:opacity-50"
                        >
                          <CheckIcon className="w-3 h-3" />
                          Complete
                        </button>
                      )}
                      {canPay && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setPaymentTarget(b);
                              setPaymentTip(String(b.tipAmount || 0));
                            }}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500 hover:bg-amber-600 text-stone-950 transition flex items-center gap-1 disabled:opacity-50"
                          >
                            <BanknotesIcon className="w-3 h-3" />
                            Pay
                          </button>
                          <Link
                            href={`/admin/${effectiveSlug}/service-pos?bookingId=${b.id}`}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white transition flex items-center gap-1"
                            title={`Open in ${copy.posLabel} for retail add-ons & receipt`}
                          >
                            <TicketIcon className="w-3 h-3" />
                            POS
                          </Link>
                        </>
                      )}
                      {!isTerminal && b.status !== "COMPLETED" && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSendReminder(b.id)}
                            className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 transition flex items-center gap-1"
                            title={b.reminderSentAt ? `Last sent ${b.reminderSentAt.slice(0, 10)}` : "Send WhatsApp reminder"}
                          >
                            <ChatBubbleLeftEllipsisIcon className="w-3 h-3" />
                            {b.reminderSentAt ? "Sent" : "Remind"}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRescheduleTarget(b);
                              setReschedDate(b.bookingDate.slice(0, 10));
                              setReschedTime(b.startTime);
                              setReschedStaffId(b.assignedStaffId || "");
                            }}
                            className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setStatusConfirmTarget({ booking: b, nextStatus: "NO_SHOW" })}
                            className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                            title="Mark client as no-show"
                          >
                            No-Show
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setStatusConfirmTarget({ booking: b, nextStatus: "CANCELLED" })}
                            className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 transition"
                            title="Cancel appointment"
                          >
                            <NoSymbolIcon className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-10 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
              <CheckCircleIcon className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No appointments in this view
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Book a new client appointment or switch tabs to view upcoming bookings.
              </p>
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="mt-4 px-4 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl transition"
              >
                + Book Appointment
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Operational Priorities & Walk-In Queue */}
        <div className="space-y-6">
          {/* Operational Priorities */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ExclamationTriangleIcon className="w-5 h-5 text-amber-500" />
                Operational Priorities
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                {prioritiesCount} Actionable
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              <button
                type="button"
                onClick={() => setScheduleTab("pending")}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
              >
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Pending appointment confirmations
                </span>
                <span className="font-bold text-amber-600 dark:text-amber-400">
                  {data.pendingApprovals?.length || 0}
                </span>
              </button>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {copy.staffPlural} with schedule conflicts
                </span>
                <span
                  className={`font-bold ${
                    (data.conflicts?.length || 0) > 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {data.conflicts?.length || 0}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setScheduleTab("unpaid")}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
              >
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Unpaid completed appointments
                </span>
                <span className="font-bold text-amber-600 dark:text-amber-400">
                  {data.unpaidCompleted?.length || 0}
                </span>
              </button>

              <Link
                href={`/admin/${effectiveSlug}/inventory`}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {copy.lowStockAlert}
                </span>
                <span
                  className={`font-bold ${
                    (data.lowStockProducts?.length || 0) > 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {data.lowStockProducts?.length || 0}
                </span>
              </Link>
            </div>
          </div>

          {/* Walk-In Queue Panel */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserPlusIcon className="w-5 h-5 text-amber-500" />
              {copy.queueTitle}
            </h3>
            <POSWalkInQueuePanel
              companyId={companyId}
              storeName={companyName || effectiveSlug}
              inline
            />
          </div>
        </div>
      </section>

      {/* Business Performance & Financial Insights */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue Trends Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ChartBarIcon className="w-5 h-5 text-amber-500" />
                Business Performance &amp; Revenue Trends
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Realized paid revenue and appointment volume
              </p>
            </div>
            <div className="flex gap-1.5">
              {(["daily", "weekly", "monthly"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTrendMode(m)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition ${
                    trendMode === m
                      ? "bg-slate-900 text-white dark:bg-amber-500 dark:text-stone-950"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
            {trendSeries.map((pt) => {
              const heightPct = Math.max(6, Math.round(((pt.revenue || 0) / maxTrendRevenue) * 100));
              return (
                <div key={pt.name} className="flex flex-col items-center justify-end h-full gap-1.5">
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    {pt.revenue > 0 ? `${Math.round(pt.revenue / 1000)}k` : "0"}
                  </span>
                  <div className="w-full max-w-[36px] bg-slate-100 dark:bg-slate-800 rounded-t-lg h-28 flex items-end overflow-hidden">
                    <div
                      className="w-full bg-amber-500 dark:bg-amber-400 rounded-t-lg transition-all"
                      style={{ height: `${heightPct}%` }}
                      title={`${pt.name}: ${formatMoney(pt.revenue)} (${pt.appointments} appts)`}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {pt.name}
                  </span>
                  <span className="text-[10px] text-slate-400">{pt.appointments}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Financial Breakdown */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Revenue &amp; Payment Breakdown
          </h3>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900">
              <p className="text-emerald-700 dark:text-emerald-300 font-medium">Paid Bookings</p>
              <p className="text-base font-bold text-emerald-900 dark:text-emerald-100 mt-0.5">
                {metrics.paidAppointmentsCount}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900">
              <p className="text-amber-700 dark:text-amber-300 font-medium">Unpaid Active</p>
              <p className="text-base font-bold text-amber-900 dark:text-amber-100 mt-0.5">
                {metrics.unpaidAppointmentsCount}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <p className="text-slate-500 dark:text-slate-400 font-medium">Refunds &amp; Discounts</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                {metrics.refundedCount} ref ({formatMoney(metrics.refundedAmount)}) · Disc {formatMoney(metrics.discountsPeriod ?? 0)}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <p className="text-slate-500 dark:text-slate-400 font-medium">Cancellations</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                {metrics.cancelledPeriodCount} · {metrics.noShowPeriodCount} no-show
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Top Services by Revenue
            </p>
            {(data.charts?.revenueByService || []).length > 0 ? (
              (data.charts?.revenueByService || []).slice(0, 4).map((s) => (
                <div key={s.name} className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 dark:text-slate-200 truncate pr-2">
                    {s.name} ({s.count})
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white shrink-0">
                    {formatMoney(s.revenue)}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400">No paid service transactions in this period.</p>
            )}
          </div>

          {(data.charts?.paymentMethods || []).length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Payment Methods
              </p>
              {(data.charts?.paymentMethods || []).map((pm) => (
                <div key={pm.method} className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 dark:text-slate-200">
                    {pm.method} ({pm.count})
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">{formatMoney(pm.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Barber Performance & Availability */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {copy.staffSectionTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {copy.staffSectionSub}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const rows = [
                  ["Staff Name", "Role", "Completed", `Revenue (${currency})`, "Commission %", `Commission (${currency})`, `Tips (${currency})`, `Total Payout (${currency})`],
                  ...(data.barbers || []).map((b) => [
                    `"${b.name.replace(/"/g, '""')}"`,
                    `"${b.jobTitle.replace(/"/g, '""')}"`,
                    String(b.completedPeriod),
                    String(b.revenuePeriod),
                    String(b.commissionRate),
                    String(b.commissionEarned),
                    String(b.tipsPeriod),
                    String(b.commissionEarned + b.tipsPeriod),
                  ]),
                ];
                const csv = rows.map((r) => r.join(",")).join("\n");
                const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `${effectiveSlug}-payout-sheet-${period}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 transition"
            >
              Export Payout Sheet ({formatMoney((metrics.totalCommissionPeriod ?? 0) + (metrics.totalTipsPeriod ?? 0))})
            </button>
            <Link
              href={`/admin/${effectiveSlug}/staff-schedules`}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
            >
              Manage Schedules
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/staff-members`}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
            >
              {copy.manageStaffLabel}
            </Link>
          </div>
        </div>

        {(data.barbers || []).length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(data.barbers || []).map((barber) => {
              const statusInfo = BARBER_STATUS_BADGE[barber.liveStatus] || BARBER_STATUS_BADGE.AVAILABLE;
              const statusLabel =
                barber.liveStatus === "IN_CHAIR" ? copy.inSessionBadge : statusInfo.label;
              return (
                <div
                  key={barber.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{barber.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{barber.jobTitle}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusInfo.cls}`}>
                      {statusLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1">
                    <div>
                      <p className="text-[10px] text-slate-400">Today</p>
                      <p className="font-bold text-slate-800 dark:text-slate-100">
                        {barber.todayBookings} appts · {barber.utilizationPct ?? 0}% util
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">Revenue</p>
                      <p className="font-bold text-emerald-600 dark:text-emerald-400">
                        {formatMoney(barber.revenuePeriod)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">Comm ({barber.commissionRate}%)</p>
                      <p className="font-bold text-amber-600 dark:text-amber-400">
                        {formatMoney(barber.commissionEarned)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">Tips</p>
                      <p className="font-bold text-slate-800 dark:text-slate-100">
                        {formatMoney(barber.tipsPeriod)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      {barber.shiftStart && barber.shiftEnd
                        ? `Shift: ${barber.shiftStart} – ${barber.shiftEnd}`
                        : "Not scheduled today"}
                    </span>
                    <Link
                      href={`/admin/${effectiveSlug}/staff-schedules?staffId=${barber.id}`}
                      className="font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      Schedule &rarr;
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {copy.noStaffEmpty}
          </p>
        )}
      </section>

      {/* Services, Customers & Retail Inventory */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1.5">
            {[
              { key: "services", label: "Services & Pricing", icon: SparklesIcon },
              { key: "customers", label: "Customer Insights", icon: UsersIcon },
              { key: "inventory", label: "Retail & Inventory", icon: ShoppingBagIcon },
              {
                key: "reviews",
                label: `Reviews (${metrics.reviewsCount ?? 0})`,
                icon: StarIcon,
              },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setBottomTab(tab.key as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                  bottomTab === tab.key
                    ? "bg-amber-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </button>
            ))}
          </div>
          <Link
            href={
              bottomTab === "services"
                ? `/admin/${effectiveSlug}/services`
                : bottomTab === "customers"
                ? `/admin/${effectiveSlug}/consumers`
                : bottomTab === "reviews"
                ? `/admin/${effectiveSlug}/reviews`
                : `/admin/${effectiveSlug}/inventory`
            }
            className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
          >
            Open Full Management &rarr;
          </Link>
        </div>

        {bottomTab === "services" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">Service</th>
                  <th className="py-2.5 px-4 font-semibold">Duration</th>
                  <th className="py-2.5 px-4 font-semibold">Price</th>
                  <th className="py-2.5 px-4 font-semibold">Bookings</th>
                  <th className="py-2.5 px-4 font-semibold">Realized Revenue</th>
                  <th className="py-2.5 pl-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.services || []).slice(0, 10).map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-white">
                      <span>{s.name}</span>
                      {s.category && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {s.category}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{s.durationMinutes} min</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{formatMoney(s.price)}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{s.bookingsCount}</td>
                    <td className="py-2.5 px-4 font-semibold text-emerald-600 dark:text-emerald-400">{formatMoney(s.revenue)}</td>
                    <td className="py-2.5 pl-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          s.isAvailable
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {s.isAvailable ? "Active" : "Inactive"}
                      </span>
                    </td>
                  </tr>
                ))}
                {(data.services || []).length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      {copy.servicesEmpty}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {bottomTab === "customers" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">Client</th>
                  <th className="py-2.5 px-4 font-semibold">Contact</th>
                  <th className="py-2.5 px-4 font-semibold">Visits</th>
                  <th className="py-2.5 px-4 font-semibold">Total Spent</th>
                  <th className="py-2.5 pl-4 font-semibold">Last Visit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.customers || []).map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-white">{c.name}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{c.phone || c.email || "—"}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{c.bookingsCount}</td>
                    <td className="py-2.5 px-4 font-semibold text-emerald-600 dark:text-emerald-400">{formatMoney(c.totalSpent)}</td>
                    <td className="py-2.5 pl-4 text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-2">
                        <span>{c.lastVisit || "—"}</span>
                        {c.isOverdueRebook && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewCustomerName(c.name);
                              setNewCustomerPhone(c.phone);
                              setNewCustomerEmail(c.email);
                              setShowNewModal(true);
                            }}
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 hover:bg-amber-200 transition"
                            title={`Last visited ${c.daysSinceLastVisit} days ago — click to rebook`}
                          >
                            Rebook ({c.daysSinceLastVisit}d)
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {(data.customers || []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No customer records yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {bottomTab === "inventory" && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Integrated with SalesmanPro shared inventory ({metrics.retailProductsCount} products · {metrics.outOfStockCount ?? 0} out of stock · {metrics.lowStockCount} low-stock · Est. valuation {formatMoney(metrics.inventoryValuation ?? 0)}).
            </p>
            {(data.lowStockProducts || []).length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(data.lowStockProducts || []).map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{item.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatMoney(item.sellingPrice)} · Reorder at {item.reorderThreshold}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300">
                      {item.quantity <= 0 ? "Out of stock" : `${item.quantity} left`}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                {copy.inventoryEmpty}
              </p>
            )}
          </div>
        )}

        {bottomTab === "reviews" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Average rating:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {metrics.reviewsCount ? `${metrics.averageRating} / 5.0` : "No ratings yet"}
                </strong>{" "}
                ({metrics.reviewsCount ?? 0} verified reviews)
              </p>
            </div>
            {(data.recentReviews || []).length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(data.recentReviews || []).map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">{rev.authorName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-bold">
                        ★ {rev.rating}/5
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{rev.itemName}</p>
                    {rev.title && <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{rev.title}</p>}
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{rev.body}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                No customer reviews recorded yet. Reviews submitted on your storefront will appear here.
              </p>
            )}
          </div>
        )}
      </section>

      {/* New Appointment Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Book New Appointment</h3>
              <button type="button" onClick={() => setShowNewModal(false)} className="text-slate-400 hover:text-slate-600">
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateAppointment} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Client Name *</label>
                  <input
                    required
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    placeholder="e.g. John Kamau"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Phone *</label>
                  <input
                    required
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    placeholder="e.g. 0712345678"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Services &amp; Combos ({selectedComboServices.length} selected · {comboTotalDuration}m · {formatMoney(comboTotalPrice)})
                  </label>
                  <div className="max-h-36 overflow-y-auto rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2 space-y-1">
                    {(data.services || []).map((s) => {
                      const checked = newSelectedServiceIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className="flex items-center justify-between px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700/60 cursor-pointer"
                        >
                          <span className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setNewSelectedServiceIds((prev) =>
                                  checked ? prev.filter((id) => id !== s.id) : [...prev, s.id],
                                )
                              }
                              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                            />
                            {s.name}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatMoney(s.price)} · {s.durationMinutes}m
                          </span>
                        </label>
                      );
                    })}
                    {(data.services || []).length === 0 && (
                      <p className="text-[11px] text-slate-400 px-2 py-1">
                        {isSalonSpa ? "General Salon / Spa Treatment" : "General Grooming"}
                      </p>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">{copy.staffSingular}</label>
                  <select
                    value={newStaffId}
                    onChange={(e) => setNewStaffId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    <option value="">{copy.anyStaffOption}</option>
                    {(data.barbers || []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(data.resources || []).length > 0 && (
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Treatment Room / Chair (Optional)
                  </label>
                  <select
                    aria-label="Treatment room or chair"
                    value={newResourceId}
                    onChange={(e) => setNewResourceId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    <option value="">Auto-assign / Any Available Station</option>
                    {(data.resources || []).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.resourceType})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Date *</label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Time Slot * {loadingSlots ? "(Checking...)" : ""}
                  </label>
                  {availableSlots.length > 0 ? (
                    <select
                      value={newStartTime}
                      onChange={(e) => setNewStartTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    >
                      {availableSlots.map((slot) => (
                        <option key={slot.startTime} value={slot.startTime} disabled={!slot.available}>
                          {slot.startTime} – {slot.endTime} {!slot.available ? "(Booked)" : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="time"
                      required
                      value={newStartTime}
                      onChange={(e) => setNewStartTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={newIsWalkIn}
                    onChange={(e) => setNewIsWalkIn(e.target.checked)}
                    className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  <span>Walk-In Client</span>
                </label>
                {!newIsWalkIn && (
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">Repeat:</span>
                    <select
                      aria-label="Repeat frequency"
                      value={newRecurrence}
                      onChange={(e) => setNewRecurrence(e.target.value as any)}
                      className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                    >
                      <option value="NONE">One-time</option>
                      <option value="WEEKLY">Weekly</option>
                      <option value="BI_WEEKLY">Every 2 Weeks</option>
                      <option value="MONTHLY">Monthly</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Notes</label>
                <input
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Style preferences, beard trim notes..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingNew}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold disabled:opacity-50"
                >
                  {submittingNew ? "Booking..." : "Confirm Booking"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Reschedule: {rescheduleTarget.customerName}
              </h3>
              <button type="button" onClick={() => setRescheduleTarget(null)} className="text-slate-400">
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRescheduleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">{copy.staffSingular}</label>
                <select
                  value={reschedStaffId}
                  onChange={(e) => setReschedStaffId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="">{copy.anyStaffOption}</option>
                  {(data.barbers || []).map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">New Date</label>
                <input
                  type="date"
                  required
                  value={reschedDate}
                  onChange={(e) => setReschedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  New Time {loadingReschedSlots ? "(Checking...)" : ""}
                </label>
                {reschedSlots.length > 0 ? (
                  <select
                    value={reschedTime}
                    onChange={(e) => setReschedTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {reschedSlots.map((slot) => (
                      <option key={slot.startTime} value={slot.startTime} disabled={!slot.available}>
                        {slot.startTime} – {slot.endTime} {!slot.available ? "(Booked)" : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="time"
                    required
                    value={reschedTime}
                    onChange={(e) => setReschedTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingResched}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold disabled:opacity-50"
                >
                  {submittingResched ? "Saving..." : "Save New Slot"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {paymentTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Record Payment</h3>
              <button type="button" onClick={() => setPaymentTarget(null)} className="text-slate-400">
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {paymentTarget.customerName} · {paymentTarget.serviceName} ·{" "}
              <strong className="text-slate-900 dark:text-white">{formatMoney(paymentTarget.totalAmount)}</strong>
            </p>
            <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="MPESA">M-Pesa</option>
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card / POS</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  {copy.tipLabel} ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={paymentTip}
                  onChange={(e) => setPaymentTip(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
                >
                  {submittingPayment ? "Recording..." : "Mark Paid"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Client Cut Card Modal */}
      {cutCardBooking && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {copy.notesLabel} · {cutCardBooking.customerName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {cutCardBooking.customerPhone}
                  {cutCardCustomer?.preferredBarber ? ` · Prefers ${cutCardCustomer.preferredBarber}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCutCardBooking(null);
                  setCutCardCustomer(null);
                }}
                className="text-slate-400"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {cutCardCustomer && (
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[10px] text-slate-400">Visits</p>
                  <p className="font-bold text-slate-900 dark:text-white">{cutCardCustomer.bookingsCount}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[10px] text-slate-400">Total Spent</p>
                  <p className="font-bold text-emerald-600 dark:text-emerald-400">
                    {formatMoney(cutCardCustomer.totalSpent)}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[10px] text-slate-400">No-Shows</p>
                  <p className={`font-bold ${cutCardCustomer.noShowCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"}`}>
                    {cutCardCustomer.noShowCount}
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveCutNotes} className="space-y-3 text-xs">
              {isSalonSpa && (
                <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Beauty &amp; Formula Profile
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={beautyProfileDraft.hairOrSkinType}
                      onChange={(e) =>
                        setBeautyProfileDraft((p) => ({ ...p, hairOrSkinType: e.target.value }))
                      }
                      placeholder="Hair / Skin Type (e.g. 4C, Dry)"
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={beautyProfileDraft.allergies}
                      onChange={(e) =>
                        setBeautyProfileDraft((p) => ({ ...p, allergies: e.target.value }))
                      }
                      placeholder="Allergies / Sensitivities"
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={beautyProfileDraft.formulaBrand}
                      onChange={(e) =>
                        setBeautyProfileDraft((p) => ({ ...p, formulaBrand: e.target.value }))
                      }
                      placeholder="Color Brand (e.g. Wella)"
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={beautyProfileDraft.formulaShade}
                      onChange={(e) =>
                        setBeautyProfileDraft((p) => ({ ...p, formulaShade: e.target.value }))
                      }
                      placeholder="Shade / Mix (e.g. 7/1 + 8/0)"
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={beautyProfileDraft.developerVolume}
                      onChange={(e) =>
                        setBeautyProfileDraft((p) => ({ ...p, developerVolume: e.target.value }))
                      }
                      placeholder="Developer Vol (e.g. 20 vol)"
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                    <input
                      type="number"
                      min="0"
                      value={beautyProfileDraft.processingMinutes}
                      onChange={(e) =>
                        setBeautyProfileDraft((p) => ({ ...p, processingMinutes: e.target.value }))
                      }
                      placeholder="Process mins (e.g. 35)"
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                    <div className="space-y-1">
                      <input
                        type="url"
                        value={beautyProfileDraft.beforePhotoUrl}
                        onChange={(e) =>
                          setBeautyProfileDraft((p) => ({ ...p, beforePhotoUrl: e.target.value }))
                        }
                        placeholder="Before Photo URL"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                      <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400 cursor-pointer hover:underline">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleUploadTreatmentPhoto(e.target.files?.[0], "beforePhotoUrl")}
                        />
                        {uploadingPhotoField === "beforePhotoUrl" ? "Uploading..." : "Upload Before Photo"}
                      </label>
                    </div>
                    <div className="space-y-1">
                      <input
                        type="url"
                        value={beautyProfileDraft.afterPhotoUrl}
                        onChange={(e) =>
                          setBeautyProfileDraft((p) => ({ ...p, afterPhotoUrl: e.target.value }))
                        }
                        placeholder="After Photo URL"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                      <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400 cursor-pointer hover:underline">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleUploadTreatmentPhoto(e.target.files?.[0], "afterPhotoUrl")}
                        />
                        {uploadingPhotoField === "afterPhotoUrl" ? "Uploading..." : "Upload After Photo"}
                      </label>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  {isSalonSpa ? "Saved Formula / Treatment Preferences" : "Saved Cut / Clipper Notes"}
                </label>
                <textarea
                  rows={3}
                  value={cutNotesDraft}
                  onChange={(e) => setCutNotesDraft(e.target.value)}
                  placeholder={
                    isSalonSpa
                      ? "e.g. Balayage 20vol developer, sensitive scalp, lavender oil massage"
                      : "e.g. #1.5 mid-skin fade, razor line-up, beard trim with hot towel"
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCutCardBooking(null);
                    setCutCardCustomer(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingCutNotes}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold disabled:opacity-50"
                >
                  {savingCutNotes ? "Saving..." : copy.saveNotesLabel}
                </button>
              </div>
            </form>

            {cutCardCustomer && cutCardCustomer.recentVisits.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Recent Visits
                </p>
                <div className="space-y-1.5 text-xs">
                  {cutCardCustomer.recentVisits.map((v) => (
                    <div key={v.id} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-200">{v.serviceName}</p>
                        <p className="text-[11px] text-slate-400">
                          {v.date} · {v.barberName || copy.anyStaffOption} {v.cutNotes ? `· ${v.cutNotes}` : ""}
                        </p>
                      </div>
                      <span className="font-bold text-slate-700 dark:text-slate-200">{formatMoney(v.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cancel / No-Show Confirmation Modal */}
      {statusConfirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {statusConfirmTarget.nextStatus === "CANCELLED"
                  ? "Cancel Appointment?"
                  : "Mark as No-Show?"}
              </h3>
              <button
                type="button"
                onClick={() => setStatusConfirmTarget(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Are you sure you want to mark{" "}
              <strong className="text-slate-900 dark:text-white">
                {statusConfirmTarget.booking.customerName}
              </strong>{" "}
              ({statusConfirmTarget.booking.serviceName} at{" "}
              {statusConfirmTarget.booking.startTime}) as{" "}
              <strong>
                {statusConfirmTarget.nextStatus === "CANCELLED" ? "Cancelled" : "No-Show"}
              </strong>
              ? This will release the slot.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusConfirmTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold"
              >
                Keep Booking
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { booking, nextStatus } = statusConfirmTarget;
                  setStatusConfirmTarget(null);
                  await handleBookingTransition(
                    booking.id,
                    nextStatus,
                    nextStatus === "CANCELLED" ? "Cancelled by admin" : "Marked no-show by admin",
                  );
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                {statusConfirmTarget.nextStatus === "CANCELLED" ? "Confirm Cancel" : "Confirm No-Show"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
