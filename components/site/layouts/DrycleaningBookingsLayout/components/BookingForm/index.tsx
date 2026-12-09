"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { EditableElement } from "@/components/site/EditableElement";
import { useStoreContext } from "@/contexts/StoreContext";
import {
  CalendarDaysIcon,
  ClockIcon,
  ArrowRightIcon,
  ExclamationCircleIcon,
  CheckCircleIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";

interface BookingFormProps {
  service: any;
  slug: string;
  themeSettings?: {
    primaryColor?: string;
  };
}

const TIME_SLOTS = [
  { label: "Morning", range: "08:00 AM - 11:00 AM" },
  { label: "Midday", range: "11:00 AM - 02:00 PM" },
  { label: "Afternoon", range: "02:00 PM - 05:00 PM" },
  { label: "Evening", range: "05:00 PM - 08:00 PM" },
];

export default function BookingForm({
  service,
  slug,
  themeSettings,
}: BookingFormProps) {
  const router = useRouter();
  const { storeFormData } = useStoreContext();

  const primaryColor =
    themeSettings?.primaryColor ||
    storeFormData?.themeSettings?.primaryColor ||
    "#00A880";

  const todayISO = useMemo(() => new Date().toISOString().split("T")[0], []);
  const tomorrowISO = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split("T")[0];
  }, []);

  const [date, setDate] = useState<string>(todayISO);
  const [timeSlot, setTimeSlot] = useState<string>(TIME_SLOTS[0].range);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const rawPrice = Number(service?.finalPrice ?? service?.sellingPrice ?? 0);
  const formattedPrice = Number.isNaN(rawPrice) ? "0.00" : rawPrice.toFixed(2);

  const formattedDateLabel = useMemo(() => {
    if (!date) return "Not selected";
    const parsed = new Date(`${date}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }, [date]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!service?.id) {
      setError("Service details are unavailable. Please refresh and try again.");
      return;
    }

    if (!date || !timeSlot) {
      setError("Please select both a pickup date and arrival window.");
      return;
    }

    setLoading(true);

    const params = new URLSearchParams({
      listingId: String(service.id),
      name: service.name ?? "",
      price: formattedPrice,
      date,
      timeSlot,
      ...(slug ? { slug } : {}),
    });

    router.push(`/bookings/checkout?${params.toString()}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="relative bg-white dark:bg-[#0e1420] p-6 sm:p-8 rounded-3xl shadow-[0_20px_50px_-15px_rgba(15,23,42,0.08)] dark:shadow-[0_25px_65px_-15px_rgba(0,0,0,0.7)] border border-slate-200/90 dark:border-slate-800/90 transition-colors duration-300 overflow-hidden"
    >
      {/* Top Brand Accent Bar */}
      <div
        className="absolute top-0 inset-x-8 h-1 rounded-b-full opacity-90"
        style={{ backgroundColor: primaryColor }}
      />

      {/* Form Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-1.5 mb-1">
            <SparklesIcon
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: primaryColor }}
            />
            <span
              className="text-[11px] font-extrabold uppercase tracking-widest"
              style={{ color: primaryColor }}
            >
              Instant Reservation
            </span>
          </div>

          <EditableElement
            targetId="home.bookingForm.title"
            label="Form Title"
            defaultValue="Secure your spot"
            inline
          >
            <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Secure your spot
            </h3>
          </EditableElement>

          <EditableElement
            targetId="home.bookingForm.subtitle"
            label="Form Subtitle"
            defaultValue="Select your preferred window below."
            inline
          >
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Select your preferred window below.
            </p>
          </EditableElement>
        </div>

        {/* Service Rate Pill */}
        <div className="text-right shrink-0 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Rate
          </span>
          <span
            className="text-base sm:text-lg font-extrabold"
            style={{ color: primaryColor }}
          >
            ${formattedPrice}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Validation Alert */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="flex items-center gap-2.5 p-3.5 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-800/60"
            >
              <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 1. Date Input + Quick Pills */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label
              htmlFor="booking-form-date"
              className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              1. Pick a Date
            </label>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDate(todayISO);
                  setError("");
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${date === todayISO
                    ? "text-white shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                style={
                  date === todayISO
                    ? { backgroundColor: primaryColor }
                    : undefined
                }
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setDate(tomorrowISO);
                  setError("");
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${date === tomorrowISO
                    ? "text-white shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                style={
                  date === tomorrowISO
                    ? { backgroundColor: primaryColor }
                    : undefined
                }
              >
                Tomorrow
              </button>
            </div>
          </div>

          <div className="relative">
            <CalendarDaysIcon
              className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 pointer-events-none"
              style={{ color: primaryColor }}
            />
            <input
              id="booking-form-date"
              type="date"
              required
              min={todayISO}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setError("");
              }}
              className="w-full bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 focus:border-slate-400 dark:focus:border-slate-600 rounded-xl pl-12 pr-4 py-3.5 text-sm text-slate-900 dark:text-white font-semibold outline-none transition dark:[color-scheme:dark] cursor-pointer"
            />
          </div>
        </div>

        {/* 2. Arrival Window Selection */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
            2. Select Arrival Window
          </label>

          <div className="grid grid-cols-2 gap-2">
            {TIME_SLOTS.map((slot) => {
              const isSelected = timeSlot === slot.range;
              return (
                <button
                  key={slot.range}
                  type="button"
                  onClick={() => {
                    setTimeSlot(slot.range);
                    setError("");
                  }}
                  className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${isSelected
                      ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs"
                      : "bg-slate-50 dark:bg-slate-900/80 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] font-bold uppercase tracking-wider opacity-75">
                      {slot.label}
                    </span>
                    <span className="block text-xs font-semibold truncate mt-0.5">
                      {slot.range.split(" - ")[0]} – {slot.range.split(" - ")[1]}
                    </span>
                  </div>

                  {isSelected ? (
                    <CheckCircleIcon
                      className="w-4 h-4 shrink-0"
                      style={{ color: primaryColor }}
                    />
                  ) : (
                    <ClockIcon className="w-4 h-4 shrink-0 text-slate-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Selection Summary */}
        <div className="rounded-xl bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800/80 px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <div className="min-w-0">
            <span className="text-slate-400 dark:text-slate-500 font-semibold block">
              Selected Slot
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-200 truncate block mt-0.5">
              {formattedDateLabel} • {timeSlot || "Choose a window"}
            </span>
          </div>
          {service?.duration && (
            <span className="shrink-0 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 font-bold text-[11px] text-slate-600 dark:text-slate-300">
              {service.duration}
            </span>
          )}
        </div>

        {/* Dynamic Submit CTA */}
        <motion.button
          type="submit"
          disabled={loading}
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.985 }}
          className="w-full relative group flex items-center justify-between p-2 rounded-2xl transition-all duration-300 shadow-lg hover:brightness-110 disabled:opacity-60 cursor-pointer"
          style={{
            backgroundColor: primaryColor,
            boxShadow: `0 14px 30px -8px ${primaryColor}66`,
          }}
        >
          <span className="text-white font-extrabold text-sm tracking-wide pl-4">
            {loading ? "Preparing Checkout..." : "Confirm Booking"}
          </span>

          <div className="bg-black/15 backdrop-blur-md rounded-xl px-4 py-2.5 flex items-center gap-2.5">
            <span className="text-white font-extrabold text-sm">
              ${formattedPrice}
            </span>
            {loading ? (
              <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <ArrowRightIcon className="w-4 h-4 text-white stroke-[2.5] group-hover:translate-x-0.5 transition-transform" />
            )}
          </div>
        </motion.button>

        {/* Reassurance Footer */}
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 pt-0.5">
          <ShieldCheckIcon
            className="w-4 h-4 shrink-0"
            style={{ color: primaryColor }}
          />
          <span>Free cancellation up to 24 hours before pickup</span>
        </div>
      </form>
    </motion.div>
  );
}