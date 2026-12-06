// app/[slug]/appointments/AdminAppointmentsClient.tsx
"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircleIcon,
  XMarkIcon,
  ClockIcon,
  PencilSquareIcon,
  CalendarDaysIcon,
  ShoppingCartIcon,
  UserCircleIcon,
  ArrowPathIcon,
  InformationCircleIcon,
  LinkIcon,
  WrenchScrewdriverIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import POSCustomerSelector, { type POSCustomerRecord } from "@/components/pos/POSCustomerSelector";
import { useStoreContext } from "@/contexts/StoreContext";
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import { EventInput } from '@fullcalendar/core'; // Import EventInput type
import toast from 'react-hot-toast'; // Import react-hot-toast


const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";;//process.env.NEXT_PUBLIC_API_URL || "/api";

// --- Type Definitions (Centralized & Unified) ---
// Ensure these match your backend and the data passed from the server component
export interface AppointmentItem {
  id: string;
  bookingReference?: string;
  trackingToken?: string;
  marketplaceListingId?: string;
  marketplaceListingName?: string;
  consumerId?: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  jobCard?: { id: string; jobNumber: string; stage: string } | null;
  service: string; // For direct appointments
  date: string; // YYYY-MM-DD
  timeSlot: string; // e.g. "10:00 AM"
  client: {
    name: string;
    email: string;
    phone: string;
  };
  status: "Scheduled" | "Completed" | "Cancelled";
  rawStatus?: string;
  notes?: string;
}

export interface OrderItem {
  id: string;
  price: number; // Total price of the order item
  name?: string; // Name of the product/service in the order item
  email?: string; // Client email from order
  phone?: string; // Client phone from order
  quantity: number;
  status?: string; // Order item status (e.g., "PENDING", "PROCESSING", "DELIVERED")
  date?: string; // Date of service/delivery if applicable
  timeSlot?: string; // Time slot of service/delivery if applicable
  marketplaceListing?: {
    id?: string;
    title?: string;
    name?: string; // Often 'name' is used as well as 'title'
  };
  order?: { // Parent order details
    id?: string;
    status?: string; // Overall order status
    rider?: string; // Rider ID/Name
    createdAt?: string;
    name?: string; // Order client name
    title?: string; // Order title
    email?: string; // Order client email
    phone?: string; // Order client phone
    consumer?: { // Consumer details within the order
      name?: string;
      email?: string;
      phone?: string;
    };
  };
}

// Unified type for display in the grid
type UnifiedItem = AppointmentItem | OrderItem;

interface Props {
  companyId?: string;
  companySlug?: string;
  staffMembers?: { id: string; name: string; jobTitle: string }[];
  services?: { id: string; name: string; price: number; durationMinutes: number }[];
  initialAppointments: AppointmentItem[];
  initialOrderItems: OrderItem[];
}

function parseSlotTimes(dateStr: string, timeSlot?: string): { start: string; end: string } {
  const safeDate = dateStr || new Date().toISOString().split("T")[0];
  const raw = String(timeSlot || "09:00").trim();
  const parts = raw.split(/\s*-\s*/);

  const to24h = (t: string): string => {
    const m = t.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (!m) return "09:00:00";
    let h = parseInt(m[1], 10);
    const min = m[2];
    const ampm = m[3]?.toUpperCase();
    if (ampm === "PM" && h < 12) h += 12;
    if (ampm === "AM" && h === 12) h = 0;
    return `${String(h).padStart(2, "0")}:${min}:00`;
  };

  const start24 = to24h(parts[0]);
  const end24 = parts[1] ? to24h(parts[1]) : start24;
  return {
    start: `${safeDate}T${start24}`,
    end: `${safeDate}T${end24}`,
  };
}

// Helper to map unified items to FullCalendar events
const mapToFullCalendarEvents = (unifiedItems: UnifiedItem[], primaryColor: string, secondaryColor: string, textColor: string): EventInput[] => {
  return unifiedItems.map(item => {
    const title = 'service' in item
      ? `${item.service} (${item.client.name})`
      : `${item.marketplaceListing?.name || item.name || 'Order'} (${item.order?.consumer?.name || item.order?.name || 'N/A'})`;
    const { start, end } = parseSlotTimes(item.date || "", item.timeSlot);
    const className = 'service' in item ? 'event-appointment' : 'event-order';

    let backgroundColor = '';
    let borderColor = '';
    let eventTextColor = textColor; // Default event text color

    // Dynamic colors based on status
    if ('service' in item) { // Appointment
      if (item.status === 'Scheduled') {
        backgroundColor = '#FEF3C7'; // yellow-100
        borderColor = '#D97706'; // yellow-700
      } else if (item.status === 'Completed') {
        backgroundColor = '#D1FAE5'; // emerald-100
        borderColor = '#059669'; // emerald-700
      } else if (item.status === 'Cancelled') {
        backgroundColor = '#FEE2E2'; // red-100
        borderColor = '#DC2626'; // red-700
      }
    } else { // Order
        if (item.status === 'PENDING' || item.status === 'PROCESSING') {
            backgroundColor = '#FEF3C7'; // yellow-100
            borderColor = '#D97706'; // yellow-700
        } else if (item.status === 'DELIVERED') {
            backgroundColor = '#D1FAE5'; // emerald-100
            borderColor = '#059669'; // emerald-700
        } else if (item.status === 'REJECTED' || item.status === 'CANCELLED') {
            backgroundColor = '#FEE2E2'; // red-100
            borderColor = '#DC2626'; // red-700
        }
    }

    // You might want to adjust text color for better contrast on light backgrounds
    if (['#FEF3C7', '#D1FAE5', '#FEE2E2'].includes(backgroundColor)) {
      eventTextColor = '#1f2937'; // Dark text for light backgrounds
    }


    return {
      id: item.id,
      title,
      start,
      end,
      classNames: [className],
      backgroundColor: backgroundColor,
      borderColor: borderColor,
      textColor: eventTextColor,
      extendedProps: {
        originalItem: item, // Store the full item for modal display
      },
    };
  });
};


export default function AdminAppointmentsClient({ companyId, companySlug, staffMembers = [], services = [], initialAppointments, initialOrderItems }: Props) {
  const [unifiedItems, setUnifiedItems] = useState<UnifiedItem[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<UnifiedItem | null>(null);
  const [newStatus, setNewStatus] = useState<string>("");
  const [rider, setRider] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);

  // Quick New Booking & Live Availability State
  const [availDate, setAvailDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [availSlots, setAvailSlots] = useState<any[]>([]);
  const [showNewBooking, setShowNewBooking] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<POSCustomerRecord | null>(null);
  const [bookingForm, setBookingForm] = useState({
    consumerId: "",
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    serviceId: services[0]?.id || "",
    staffId: "",
    bookingDate: new Date().toISOString().split("T")[0],
    startTime: "09:00",
    notes: "",
    isWalkIn: false,
  });

  const handleSelectCustomer = (customer: POSCustomerRecord | null) => {
    setSelectedCustomer(customer);
    if (customer) {
      setBookingForm((prev) => ({
        ...prev,
        consumerId: customer.consumerId || customer.id || "",
        customerName: customer.name || prev.customerName,
        customerPhone: customer.phone || prev.customerPhone,
        customerEmail: customer.email || prev.customerEmail,
      }));
    } else {
      setBookingForm((prev) => ({ ...prev, consumerId: "" }));
    }
  };

  const handleCopyCustomerLink = async (item: AppointmentItem) => {
    const slug = companySlug || "";
    const url = item.trackingToken
      ? `${window.location.origin}/site/${slug}/service-provider/trackorder?token=${encodeURIComponent(item.trackingToken)}`
      : `${window.location.origin}/site/${slug}/service-provider/trackorder?ref=${encodeURIComponent(item.bookingReference || item.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Customer tracking link copied!");
    } catch {
      toast.error("Could not copy customer link");
    }
  };

  useEffect(() => {
    if (!companyId || !availDate) return;
    const params = new URLSearchParams({ companyId, date: availDate });
    if (bookingForm.serviceId) params.set("serviceId", bookingForm.serviceId);
    if (bookingForm.staffId) params.set("staffId", bookingForm.staffId);
    fetch(`/api/services/availability?${params.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        if (res.success && Array.isArray(res.slots)) {
          setAvailSlots(res.slots);
        }
      })
      .catch(() => {});
  }, [companyId, availDate, bookingForm.serviceId, bookingForm.staffId]);

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    setIsLoading(true);
    try {
      const selectedSvc = services.find((s) => s.id === bookingForm.serviceId);
      const selectedStaff = staffMembers.find((st) => st.id === bookingForm.staffId);
      const res = await fetch("/api/services/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          consumerId: bookingForm.consumerId || undefined,
          marketplaceListingId: bookingForm.serviceId || null,
          assignedStaffId: bookingForm.staffId || null,
          customerName: bookingForm.customerName,
          customerPhone: bookingForm.customerPhone,
          customerEmail: bookingForm.customerEmail || undefined,
          bookingDate: bookingForm.bookingDate,
          startTime: bookingForm.startTime,
          durationMinutes: selectedSvc?.durationMinutes || 60,
          basePrice: selectedSvc?.price || 0,
          totalAmount: selectedSvc?.price || 0,
          isWalkIn: bookingForm.isWalkIn,
          channel: "POS",
          notes: bookingForm.notes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to create booking");
      }
      const created = json.data?.booking || json.booking || json.data;
      if (created?.id) {
        setUnifiedItems((prev) => [
          {
            id: created.id,
            bookingReference: created.bookingReference || undefined,
            trackingToken: json.data?.trackingToken || created.trackingToken || undefined,
            marketplaceListingId: bookingForm.serviceId || undefined,
            marketplaceListingName: selectedSvc?.name || undefined,
            consumerId: created.consumerId || bookingForm.consumerId || undefined,
            assignedStaffId: bookingForm.staffId || undefined,
            assignedStaffName: selectedStaff?.name || undefined,
            jobCard: json.data?.jobCard || null,
            service: selectedSvc?.name || bookingForm.notes || "Service Booking",
            date: bookingForm.bookingDate,
            timeSlot: `${bookingForm.startTime}${created.endTime ? ` - ${created.endTime}` : ""}`,
            client: { name: bookingForm.customerName, email: bookingForm.customerEmail || "", phone: bookingForm.customerPhone },
            status: "Scheduled",
            rawStatus: created.status,
            notes: created.bookingReference ? `Ref: ${created.bookingReference}` : undefined,
          },
          ...prev,
        ]);
      }
      toast.success("Booking scheduled!");
      setShowNewBooking(false);
      setSelectedCustomer(null);
    } catch (err: any) {
      toast.error(err.message || "Could not create booking");
    } finally {
      setIsLoading(false);
    }
  };

  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#0d9488'; // Teal fallback
  const secondaryColor = storeFormData?.themeSettings?.secondaryColor || '#f97316'; // Orange fallback
  const textColor = storeFormData?.themeSettings?.textColor || '#1f2937'; // Default text color

  const calendarRef = useRef<FullCalendar>(null); // Ref for FullCalendar component

  // Combine and sort initial data
  useEffect(() => {
    const combined = [...initialAppointments, ...initialOrderItems].sort((a, b) => {
      const dateA = a.date && a.timeSlot ? new Date(`${a.date}T${a.timeSlot.replace(' AM', 'AM').replace(' PM', 'PM')}`) : new Date(0);
      const dateB = b.date && b.timeSlot ? new Date(`${b.date}T${b.timeSlot.replace(' AM', 'AM').replace(' PM', 'PM')}`) : new Date(0);

      if (isNaN(dateA.getTime())) return 1;
      if (isNaN(dateB.getTime())) return -1;

      return dateB.getTime() - dateA.getTime();
    });
    setUnifiedItems(combined);
  }, [initialAppointments, initialOrderItems]);

  // Handle drag-and-drop rescheduling on FullCalendar
  const handleEventDrop = async (info: any) => {
    const originalItem = info.event?.extendedProps?.originalItem as UnifiedItem | undefined;
    if (!originalItem || !("service" in originalItem)) {
      info.revert();
      toast.error("Only service appointments can be rescheduled via drag-and-drop.");
      return;
    }

    const rawStatus = (originalItem.rawStatus || "").toUpperCase();
    if (["COMPLETED", "CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(rawStatus)) {
      info.revert();
      toast.error("Completed or cancelled appointments cannot be rescheduled.");
      return;
    }

    const startDt: Date | null = info.event.start;
    if (!startDt) {
      info.revert();
      return;
    }

    const pad = (n: number) => String(n).padStart(2, "0");
    const newDate = `${startDt.getFullYear()}-${pad(startDt.getMonth() + 1)}-${pad(startDt.getDate())}`;
    const originalStart = String(originalItem.timeSlot || "09:00").split(/\s*-\s*/)[0].trim();
    const newStartTime = info.event.allDay
      ? originalStart
      : `${pad(startDt.getHours())}:${pad(startDt.getMinutes())}`;

    try {
      const targetStatus = rawStatus || "CONFIRMED";
      const res = await fetch("/api/services/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: originalItem.id,
          status: targetStatus,
          newDate,
          newStartTime,
          reason: "Rescheduled via calendar drag-and-drop",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.error || "Slot conflict or invalid reschedule");
      }

      const updatedBooking = json.data;
      setUnifiedItems((prev) =>
        prev.map((item) =>
          item.id === originalItem.id && "service" in item
            ? {
                ...item,
                date: newDate,
                timeSlot: `${newStartTime}${updatedBooking?.endTime ? ` - ${updatedBooking.endTime}` : ""}`,
              }
            : item
        )
      );
      toast.success(`Rescheduled "${originalItem.service}" to ${newDate} at ${newStartTime}`);
    } catch (err: any) {
      info.revert();
      toast.error(err?.message || "Could not reschedule — slot reverted");
    }
  };

  // Memoize events for FullCalendar to prevent unnecessary re-renders
  const fullCalendarEvents = useMemo(() => {
    return mapToFullCalendarEvents(unifiedItems, primaryColor, secondaryColor, textColor);
  }, [unifiedItems, primaryColor, secondaryColor, textColor]);

  // Handle opening the modal
  const openModal = (item: UnifiedItem) => {
    setSelectedItem(item);
    if ('service' in item) {
      setNewStatus(item.rawStatus || (item.status === "Completed" ? "COMPLETED" : item.status === "Cancelled" ? "CANCELLED" : "CONFIRMED"));
    } else {
      setNewStatus(item.status || item.order?.status || "PENDING");
      setRider(item.order?.rider || "");
    }
    setIsModalOpen(true);
  };

  // Handle closing the modal
  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedItem(null);
    setNewStatus("");
    setRider("");
  };

  // Handle updating status for both appointments and orders
  const handleUpdateStatus = async () => {
    if (!selectedItem) return;

    setIsLoading(true);

    try {
      if ('service' in selectedItem) { // It's an AppointmentItem (ServiceBooking)
        const targetRawStatus =
          newStatus === "Completed"
            ? "COMPLETED"
            : newStatus === "Cancelled"
            ? "CANCELLED"
            : newStatus === "Scheduled"
            ? "CONFIRMED"
            : newStatus;

        const res = await fetch(`/api/services/bookings`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookingId: selectedItem.id,
            status: targetRawStatus,
          }),
        });

        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.success === false) {
          throw new Error(json.error || `Failed to transition booking to ${targetRawStatus}`);
        }

        const mappedDisplayStatus: AppointmentItem["status"] =
          targetRawStatus === "COMPLETED"
            ? "Completed"
            : ["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(targetRawStatus)
            ? "Cancelled"
            : "Scheduled";

        setUnifiedItems(prev =>
          prev.map(item =>
            item.id === selectedItem.id
              ? { ...item, rawStatus: targetRawStatus, status: mappedDisplayStatus }
              : item
          )
        );
        toast.success(`Appointment "${selectedItem.service}" updated to "${targetRawStatus}"!`);
      } else { // It's an OrderItem
        const res = await fetch(`/api/admin/calendar-services`, {
          method: "PATCH",
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderItemId: selectedItem.id,
            status: newStatus,
            riderId: rider || undefined,
          }),
        });

        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Failed to update status on server");
        }

        setUnifiedItems(prev =>
          prev.map(item => {
            if (item.id === selectedItem.id && "order" in item) {
              return {
                ...item,
                status: newStatus,
                order: item.order ? { ...item.order, status: newStatus, rider: rider || item.order.rider } : undefined,
              };
            }
            return item;
          })
        );

        toast.success(`Service "${selectedItem.marketplaceListing?.name || selectedItem.name}" updated to "${newStatus}"!`);
      }
      closeModal();
    } catch (error: any) {
      console.error("Failed to update status:", error);
      toast.error(`Error: ${error.message || "Failed to update status. Please try again."}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Status badge component (enhanced for visual appeal)
  const StatusBadge = ({ status }: { status: string }) => {
    let colorClass = "";
    let icon = null;
    let text = status;

    switch (status) {
      case "Scheduled":
      case "PENDING":
      case "PROCESSING":
        colorClass = "bg-yellow-100 text-yellow-700 dark:bg-yellow-800 dark:text-yellow-200";
        icon = <ClockIcon className="w-4 h-4" />;
        break;
      case "Completed":
      case "DELIVERED":
        colorClass = "bg-emerald-100 text-emerald-700 dark:bg-emerald-800 dark:text-emerald-200";
        icon = <CheckCircleIcon className="w-4 h-4" />;
        break;
      case "Cancelled":
      case "REJECTED":
      case "FAILED":
        colorClass = "bg-red-100 text-red-700 dark:bg-red-800 dark:text-red-200";
        icon = <XMarkIcon className="w-4 h-4" />;
        break;
      default:
        colorClass = "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300";
        icon = <InformationCircleIcon className="w-4 h-4" />;
        break;
    }

    return (
      <motion.span
        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold transition-all duration-200 ${colorClass}`}
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 10 }}
      >
        {icon} {text}
      </motion.span>
    );
  };

  const modalVariants = {
    hidden: { opacity: 0, scale: 0.9 },
    visible: { opacity: 1, scale: 1, transition: { duration: 0.3, ease: "easeOut" } },
    exit: { opacity: 0, scale: 0.9, transition: { duration: 0.2, ease: "easeIn" } },
  };

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-100 py-12 px-4 sm:px-6 lg:px-8">
      {/* react-hot-toast Toaster */}
      {/* Place this at a high level, e.g., in your main layout or app.tsx */}
      {/* <Toaster position="top-right" reverseOrder={false} /> */}

      <div className="max-w-7xl mx-auto">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row justify-between items-center mb-6 gap-4">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-center sm:text-left">
            Manage <span className="bg-clip-text text-transparent" style={{ backgroundImage: `linear-gradient(to right, ${primaryColor}, ${secondaryColor})` }}>Schedule &amp; Bookings</span>
          </h1>
          <div className="flex flex-wrap items-center gap-2.5">
            {companySlug && (
              <Link
                href={`/admin/${companySlug}/appointments`}
                className="px-4 py-2.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-semibold text-sm hover:bg-gray-50 dark:hover:bg-gray-700 transition"
              >
                List View
              </Link>
            )}
            {companyId && (
              <button
                onClick={() => setShowNewBooking(true)}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm shadow-sm transition"
              >
                + New Booking / Walk-In
              </button>
            )}
          </div>
        </div>

        {/* Live Availability Strip */}
        {companyId && (
          <div className="mb-6 bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-200 dark:border-gray-700 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 text-sm font-bold">
                <ClockIcon className="w-4 h-4 text-teal-600" />
                <span>Live Open Slots</span>
              </div>
              <input
                type="date"
                value={availDate}
                onChange={(e) => setAvailDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent text-xs font-medium"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {availSlots.filter((s) => s.available).slice(0, 12).map((s) => (
                <button
                  key={s.startTime}
                  type="button"
                  onClick={() => {
                    setBookingForm((prev) => ({ ...prev, bookingDate: availDate, startTime: s.startTime, staffId: s.staffId || "" }));
                    setShowNewBooking(true);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-50 text-teal-700 hover:bg-teal-100 dark:bg-teal-900/40 dark:text-teal-300 border border-teal-200 dark:border-teal-800 transition"
                >
                  {s.startTime} ({s.remainingCapacity} open)
                </button>
              ))}
              {availSlots.filter((s) => s.available).length === 0 && (
                <span className="text-xs text-gray-500">No open slots found for {availDate}.</span>
              )}
            </div>
          </div>
        )}

        {/* Quick New Booking Modal */}
        {showNewBooking && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 max-w-md w-full shadow-xl border border-gray-200 dark:border-gray-700">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold">Schedule Booking / Walk-In</h2>
                <button onClick={() => setShowNewBooking(false)} className="p-1 text-gray-500 hover:text-gray-800">
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateBooking} className="space-y-3 text-sm">
                {companyId && (
                  <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
                    <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                      1. Customer Record (Search existing or create new)
                    </label>
                    <POSCustomerSelector
                      companyId={companyId}
                      selectedCustomer={selectedCustomer}
                      onSelectCustomer={handleSelectCustomer}
                    />
                  </div>
                )}
                <input
                  required
                  placeholder="Customer Name"
                  value={bookingForm.customerName}
                  onChange={(e) => setBookingForm((p) => ({ ...p, customerName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent"
                />
                <input
                  required
                  placeholder="Customer Phone"
                  value={bookingForm.customerPhone}
                  onChange={(e) => setBookingForm((p) => ({ ...p, customerPhone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent"
                />
                {services.length > 0 ? (
                  <select
                    value={bookingForm.serviceId}
                    onChange={(e) => setBookingForm((p) => ({ ...p, serviceId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} (KES {s.price.toLocaleString()})</option>
                    ))}
                  </select>
                ) : (
                  <div className="text-xs text-amber-600 bg-amber-50 dark:bg-amber-950/30 p-2 rounded-lg">
                    No active SERVICE marketplace listings found.{" "}
                    {companySlug && (
                      <Link href={`/admin/${companySlug}/services`} className="underline font-semibold">
                        Add a service listing
                      </Link>
                    )}
                  </div>
                )}
                {staffMembers.length > 0 && (
                  <select
                    value={bookingForm.staffId}
                    onChange={(e) => setBookingForm((p) => ({ ...p, staffId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800"
                  >
                    <option value="">Any Available Staff</option>
                    {staffMembers.map((st) => (
                      <option key={st.id} value={st.id}>{st.name} ({st.jobTitle})</option>
                    ))}
                  </select>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    required
                    value={bookingForm.bookingDate}
                    onChange={(e) => setBookingForm((p) => ({ ...p, bookingDate: e.target.value }))}
                    className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent"
                  />
                  <input
                    type="time"
                    required
                    value={bookingForm.startTime}
                    onChange={(e) => setBookingForm((p) => ({ ...p, startTime: e.target.value }))}
                    className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={bookingForm.isWalkIn}
                    onChange={(e) => setBookingForm((p) => ({ ...p, isWalkIn: e.target.checked }))}
                  />
                  Walk-In Customer
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowNewBooking(false)} className="px-4 py-2 rounded-lg border text-xs font-semibold">
                    Cancel
                  </button>
                  <button type="submit" disabled={isLoading} className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 disabled:opacity-50">
                    {isLoading ? "Saving..." : "Confirm Booking"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* FullCalendar Component */}
        <motion.div
          className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 lg:p-8 border border-gray-200 dark:border-gray-700"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <FullCalendar
            ref={calendarRef}
            plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek'
            }}
            initialView="dayGridMonth"
            editable={true}
            eventDurationEditable={false}
            eventDrop={handleEventDrop}
            events={fullCalendarEvents}
            eventColor={primaryColor} // Default event color, can be overridden by individual event properties
            eventTextColor={textColor}
            height="auto" // Calendar height adjusts to content
            dayMaxEvents={true} // Shows "more" link if too many events
            eventClick={(info) => {
              // Open modal with the original item stored in extendedProps
              openModal(info.event.extendedProps.originalItem as UnifiedItem);
            }}
            eventClassNames={({ event }) => {
              // Add specific classes to events for custom styling in global.css
              const originalItem = event.extendedProps.originalItem as UnifiedItem;
              if ('service' in originalItem) return ['event-appointment'];
              return ['event-order'];
            }}
            noEventsContent={() => (
              <div className="flex flex-col items-center justify-center p-10 text-center text-gray-500 dark:text-gray-400">
                <CalendarDaysIcon className="w-16 h-16 mb-3" />
                <p className="text-lg font-semibold">No events scheduled for this view.</p>
                <p className="text-sm">Try navigating to a different date or changing the view.</p>
              </div>
            )}
            loading={(isLoadingFullCalendar) => {
                if (isLoadingFullCalendar) {
                    return (
                        <div className="flex items-center justify-center text-gray-500 dark:text-gray-400 absolute inset-0 bg-white dark:bg-gray-800 bg-opacity-80 dark:bg-opacity-80 z-10">
                            <ArrowPathIcon className="w-8 h-8 animate-spin mr-2" />
                            Loading calendar events...
                        </div>
                    );
                }
                return null;
            }}
          />
        </motion.div>

        {/* Appointment/Order Detail Modal */}
        <AnimatePresence>
          {isModalOpen && selectedItem && (
            <motion.div
              className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center p-4 z-50 overflow-auto"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-lg p-8 relative max-h-[95vh] flex flex-col transform-gpu"
                variants={modalVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                {/* Close Button */}
                <button
                  onClick={closeModal}
                  className="absolute top-6 right-6 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors duration-200 z-10 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700"
                  aria-label="Close modal"
                >
                  <XMarkIcon className="w-8 h-8" />
                </button>

                {/* Modal Header */}
                <h3 className="text-3xl font-extrabold mb-4 text-gray-900 dark:text-gray-100 leading-tight">
                  {'service' in selectedItem ? selectedItem.service : (selectedItem.marketplaceListing?.name || selectedItem.marketplaceListing?.title || selectedItem.name || "Order Details")}
                </h3>
                <div className="mb-6">
                     <StatusBadge status={newStatus} />
                </div>

                {/* Modal Details */}
                <div className="space-y-3 text-gray-700 dark:text-gray-300 mb-6 flex-grow overflow-y-auto custom-scrollbar">
                  <p>
                    <span className="font-semibold">Type:</span> {'service' in selectedItem ? 'Appointment' : 'Order'}
                  </p>
                  <p>
                    <span className="font-semibold">Scheduled:</span> {selectedItem.date} @ {selectedItem.timeSlot}
                  </p>
                  <p>
                    <span className="font-semibold">Client Name:</span> {'service' in selectedItem ? selectedItem.client.name : (selectedItem.name || selectedItem.order?.consumer?.name || selectedItem.order?.name || "N/A")}
                  </p>
                  <p>
                    <span className="font-semibold">Client Email:</span> {'service' in selectedItem ? selectedItem.client.email : (selectedItem.email || selectedItem.order?.consumer?.email || selectedItem.order?.email || "N/A")}
                  </p>
                  <p>
                    <span className="font-semibold">Client Phone:</span> {'service' in selectedItem ? selectedItem.client.phone : (selectedItem.phone || selectedItem.order?.consumer?.phone || selectedItem.order?.phone || "N/A")}
                  </p>

                  {'price' in selectedItem && (
                    <p>
                      <span className="font-semibold">Price:</span> ${selectedItem.price?.toFixed(2) || '0.00'}
                    </p>
                  )}
                  {'quantity' in selectedItem && (
                    <p>
                      <span className="font-semibold">Quantity:</span> {selectedItem.quantity}
                    </p>
                  )}
                  {'notes' in selectedItem && selectedItem.notes && (
                    <p>
                      <span className="font-semibold">Notes:</span> {selectedItem.notes}
                    </p>
                  )}
                  {'service' in selectedItem && (
                    <div className="pt-2 space-y-2 border-t border-gray-200 dark:border-gray-700 text-sm">
                      {selectedItem.bookingReference && (
                        <p>
                          <span className="font-semibold">Booking Ref:</span>{" "}
                          <span className="font-mono text-teal-600 dark:text-teal-400">{selectedItem.bookingReference}</span>
                        </p>
                      )}
                      {selectedItem.assignedStaffName && (
                        <p>
                          <span className="font-semibold">Assigned Staff:</span> {selectedItem.assignedStaffName}
                        </p>
                      )}
                      {selectedItem.marketplaceListingId && (
                        <p>
                          <span className="font-semibold">Marketplace Service:</span>{" "}
                          {companySlug ? (
                            <Link
                              href={`/admin/${companySlug}/marketplace`}
                              className="text-indigo-600 dark:text-indigo-400 underline"
                            >
                              {selectedItem.marketplaceListingName || selectedItem.service}
                            </Link>
                          ) : (
                            selectedItem.marketplaceListingName || selectedItem.service
                          )}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {companySlug && (selectedItem.trackingToken || selectedItem.bookingReference) && (
                          <button
                            type="button"
                            onClick={() => handleCopyCustomerLink(selectedItem)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                          >
                            <LinkIcon className="w-4 h-4" />
                            Copy Customer Link
                          </button>
                        )}
                        {companySlug && (
                          <Link
                            href={`/admin/${companySlug}/job-cards`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100"
                          >
                            <WrenchScrewdriverIcon className="w-4 h-4" />
                            {selectedItem.jobCard ? `Job Card #${selectedItem.jobCard.jobNumber} (${selectedItem.jobCard.stage})` : "Open Job Cards"}
                          </Link>
                        )}
                      </div>
                    </div>
                  )}
                  {'order' in selectedItem && selectedItem.order && (
                    <>
                      <p>
                        <span className="font-semibold">Order ID:</span> {selectedItem.order.id || 'N/A'}
                      </p>
                      <p>
                        <span className="font-semibold">Order Status:</span> {selectedItem.order.status || 'N/A'}
                      </p>
                      <p>
                        <span className="font-semibold">Order Date:</span> {selectedItem.order.createdAt ? new Date(selectedItem.order.createdAt).toLocaleDateString() : 'N/A'}
                      </p>
                      <p>
                        <span className="font-semibold">Rider:</span> {selectedItem.order.rider || 'N/A'}
                      </p>
                    </>
                  )}
                </div>

                {/* Status Update Section */}
                <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Update Status
                  </label>
                  <div className="flex flex-wrap gap-3 mb-4">
                    {/* Options for Appointment Status (ServiceBooking Lifecycle) */}
                    {'service' in selectedItem && [
                      { label: "Confirm", value: "CONFIRMED" },
                      { label: "Check In", value: "CHECKED_IN" },
                      { label: "Start", value: "IN_PROGRESS" },
                      { label: "Complete", value: "COMPLETED" },
                      { label: "No-Show", value: "NO_SHOW" },
                      { label: "Cancel", value: "CANCELLED" },
                    ].map((s) => (
                      <motion.button
                        key={s.value}
                        onClick={() => setNewStatus(s.value)}
                        className={`flex-1 min-w-[110px] py-2 px-3 rounded-lg font-medium text-sm transition-all duration-200 ${
                          newStatus === s.value
                            ? `text-white`
                            : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                        }`}
                        style={{ backgroundColor: newStatus === s.value ? primaryColor : '' }}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        disabled={isLoading}
                      >
                        <PencilSquareIcon className="w-4 h-4 inline-block mr-1.5" />
                        {s.label}
                      </motion.button>
                    ))}

                    {/* Options for Order Status (more general) */}
                    {'price' in selectedItem && ["PENDING", "PROCESSING", "DELIVERED", "REJECTED", "CANCELLED"].map((s) => (
                      <motion.button
                        key={s}
                        onClick={() => setNewStatus(s)}
                        className={`flex-1 py-2 px-4 rounded-lg font-medium transition-all duration-200 ${
                          newStatus === s
                            ? `text-white`
                            : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                        }`}
                        style={{ backgroundColor: newStatus === s ? primaryColor : '' }}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        disabled={isLoading}
                      >
                        <PencilSquareIcon className="w-5 h-5 inline-block mr-2" />
                        {s}
                      </motion.button>
                    ))}
                  </div>

                  {/* Rider Input for Orders */}
                  {'price' in selectedItem && (
                    <label className="block mb-4">
                      <span className="text-gray-700 dark:text-gray-300 text-sm font-medium">Assign Rider (ID/Name)</span>
                      <input
                        type="text"
                        value={rider}
                        onChange={(e) => setRider(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-gray-300 dark:border-gray-600 p-3 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2"
                        style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                        placeholder="e.g., Rider ID or Name"
                        disabled={isLoading}
                      />
                    </label>
                  )}

                  {/* Modal Action Buttons */}
                  <div className="flex justify-end gap-4 mt-6">
                    <button
                      onClick={closeModal}
                      className="px-6 py-3 rounded-lg text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                      disabled={isLoading}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleUpdateStatus}
                      className="px-6 py-3 rounded-lg text-white font-semibold transition-colors shadow-md flex items-center justify-center"
                      style={{ backgroundColor: primaryColor }}
                      disabled={isLoading}
                    >
                      {isLoading && (
                        <ArrowPathIcon className="w-5 h-5 text-white mr-3 animate-spin" />
                      )}
                      Save Changes
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}