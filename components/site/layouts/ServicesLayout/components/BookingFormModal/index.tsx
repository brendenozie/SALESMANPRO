"use client";

import { useRouter } from "next/navigation";
import { useState, useMemo, useEffect } from "react";
import {
  CalendarDaysIcon,
  ClockIcon,
  ArrowRightIcon,
  SparklesIcon,
  CheckCircleIcon,
  ShieldCheckIcon,
  SunIcon,
  MoonIcon,
  ChatBubbleBottomCenterTextIcon,
} from "@heroicons/react/24/outline";

interface ServiceProps {
  id: string;
  name?: string;
  description?: string;
  duration?: string;
  finalPrice?: number | string;
  sellingPrice?: number | string;
  currency?: string;
  category?: string;
}

interface BookingFormModalProps {
  service: ServiceProps;
  primaryColor?: string;
  embedded?: boolean;
}

const TIME_SLOTS = {
  Morning: ["09:00", "10:00", "11:00"],
  Afternoon: ["12:30", "14:00", "15:30"],
  Evening: ["17:00", "18:30", "20:00"],
};

function toLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function BookingFormModal({
  service,
  primaryColor = "#10b981",
  embedded = false,
}: BookingFormModalProps) {
  const router = useRouter();

  const upcomingDays = useMemo(() => {
    const days = [];
    const today = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      days.push({
        iso: toLocalISODate(d),
        dayName:
          i === 0
            ? "Today"
            : i === 1
              ? "Tmrw"
              : d.toLocaleDateString("en-US", { weekday: "short" }),
        dayNum: d.getDate(),
        month: d.toLocaleDateString("en-US", { month: "short" }),
      });
    }
    return days;
  }, []);

  const [date, setDate] = useState<string>(upcomingDays[0]?.iso || "");
  const [timeSlot, setTimeSlot] = useState<string>("");
  const [useCustomTime, setUseCustomTime] = useState<boolean>(false);
  const [showNotes, setShowNotes] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    setDate(upcomingDays[0]?.iso || "");
    setTimeSlot("");
    setUseCustomTime(false);
    setShowNotes(false);
    setNotes("");
    setLoading(false);
  }, [service?.id, upcomingDays]);

  const displayPrice =
    service?.finalPrice?.toString() || service?.sellingPrice?.toString() || "0";
  const currency = service?.currency || "$";

  const formatTime12h = (time24: string) => {
    if (!time24) return "";
    const [h, m] = time24.split(":");
    const hour = parseInt(h, 10);
    const ampm = hour >= 12 ? "PM" : "AM";
    const hour12 = hour % 12 || 12;
    return `${hour12}:${m} ${ampm}`;
  };

  const formattedSelectedDate = useMemo(() => {
    if (!date) return "";
    const parsed = new Date(`${date}T00:00:00`);
    return parsed.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }, [date]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !timeSlot) return;

    setLoading(true);
    const params = new URLSearchParams({
      listingId: service.id,
      name: service.name ?? "",
      price: displayPrice,
      date,
      timeSlot,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    router.push(`/service-provider/checkout?${params.toString()}`);
  };

  return (
    <div
      className={
        embedded
          ? "w-full"
          : "w-full max-w-lg mx-auto bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl shadow-2xl overflow-hidden"
      }
    >
      {!embedded && (
        <div className="px-6 pt-6 pb-5 bg-gray-950 text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <span
                className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/10"
                style={{ color: primaryColor }}
              >
                <SparklesIcon className="w-3.5 h-3.5" />
                {service?.category || "Service Booking"}
              </span>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white line-clamp-1">
                {service?.name || "Schedule Appointment"}
              </h2>
            </div>

            <div className="text-right shrink-0 bg-white/10 border border-white/15 px-3.5 py-2 rounded-2xl">
              <span className="block text-[10px] uppercase tracking-wider text-gray-300 font-medium">
                Total
              </span>
              <span className="text-lg sm:text-xl font-extrabold text-white">
                {currency}
                {Number(displayPrice).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className={embedded ? "space-y-6" : "p-6 space-y-6"}>
        {/* Step 1: Date Selection */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wider">
              <span
                className="flex items-center justify-center w-5 h-5 rounded-full text-white text-[11px]"
                style={{ backgroundColor: primaryColor }}
              >
                1
              </span>
              Select Date
            </label>

            <label
              className="relative inline-flex items-center gap-1.5 text-xs font-bold hover:opacity-80 cursor-pointer transition-opacity"
              style={{ color: primaryColor }}
            >
              <CalendarDaysIcon className="w-4 h-4" />
              <span>Pick Custom Date</span>
              <input
                type="date"
                min={upcomingDays[0]?.iso}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                aria-label="Choose custom date"
              />
            </label>
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-2 pt-1 snap-x [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            {upcomingDays.map((item) => {
              const isSelected = date === item.iso;
              return (
                <button
                  key={item.iso}
                  type="button"
                  onClick={() => setDate(item.iso)}
                  style={
                    isSelected
                      ? { backgroundColor: primaryColor, borderColor: primaryColor }
                      : undefined
                  }
                  className={`snap-start shrink-0 w-16 py-2.5 rounded-2xl border text-center transition-all duration-200 flex flex-col items-center justify-center gap-0.5 ${isSelected
                      ? "text-white shadow-sm scale-[1.03]"
                      : "bg-gray-50 dark:bg-gray-800/60 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-gray-400 dark:hover:border-gray-500"
                    }`}
                >
                  <span
                    className={`text-[10px] font-semibold uppercase tracking-wider ${isSelected ? "text-white/90" : "text-gray-400"
                      }`}
                  >
                    {item.dayName}
                  </span>
                  <span className="text-lg font-extrabold leading-tight">{item.dayNum}</span>
                  <span
                    className={`text-[10px] font-medium ${isSelected ? "text-white/80" : "text-gray-400 dark:text-gray-500"
                      }`}
                  >
                    {item.month}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Time Selection */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wider">
              <span
                className="flex items-center justify-center w-5 h-5 rounded-full text-white text-[11px]"
                style={{ backgroundColor: primaryColor }}
              >
                2
              </span>
              Preferred Time
            </label>

            <button
              type="button"
              onClick={() => setUseCustomTime(!useCustomTime)}
              className="text-xs font-bold hover:underline"
              style={{ color: primaryColor }}
            >
              {useCustomTime ? "Use Preset Slots" : "Custom Time"}
            </button>
          </div>

          {useCustomTime ? (
            <div className="relative">
              <ClockIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="time"
                required
                value={timeSlot}
                onChange={(e) => setTimeSlot(e.target.value)}
                className="w-full pl-12 pr-4 py-3.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-gray-900 dark:text-white font-semibold focus:ring-2 focus:ring-gray-900 dark:focus:ring-white outline-none transition-all"
              />
            </div>
          ) : (
            <div className="space-y-3.5 bg-gray-50 dark:bg-gray-800/40 p-4 rounded-2xl border border-gray-200/70 dark:border-gray-800">
              {Object.entries(TIME_SLOTS).map(([period, slots]) => (
                <div key={period} className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                    {period === "Evening" ? (
                      <MoonIcon className="w-3.5 h-3.5 text-gray-400" />
                    ) : (
                      <SunIcon className="w-3.5 h-3.5 text-amber-500" />
                    )}
                    {period}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {slots.map((slot) => {
                      const active = timeSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setTimeSlot(slot)}
                          style={
                            active
                              ? { backgroundColor: primaryColor, borderColor: primaryColor }
                              : undefined
                          }
                          className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold border transition-all duration-150 ${active
                              ? "text-white shadow-sm"
                              : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-gray-400 dark:hover:border-gray-500"
                            }`}
                        >
                          {formatTime12h(slot)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Optional Step 3: Special Instructions */}
        <div>
          {!showNotes ? (
            <button
              type="button"
              onClick={() => setShowNotes(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
            >
              <ChatBubbleBottomCenterTextIcon className="w-4 h-4" />
              <span>+ Add special requests or location notes (optional)</span>
            </button>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                  Special Notes
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotes(false);
                    setNotes("");
                  }}
                  className="text-xs text-gray-400 hover:text-gray-600"
                >
                  Remove
                </button>
              </div>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share preferred address, access instructions, or project specifics..."
                className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white placeholder:text-gray-400 focus:ring-2 focus:ring-gray-900 dark:focus:ring-white outline-none resize-none"
              />
            </div>
          )}
        </div>

        {/* Sticky Bottom Summary & CTA */}
        <div className="sticky bottom-0 pt-3 pb-1 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-t border-gray-100 dark:border-gray-800 space-y-3">
          {date && timeSlot && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/80 border border-gray-200/80 dark:border-gray-700">
              <div className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 shrink-0" style={{ color: primaryColor }} />
                <span className="text-xs font-bold text-gray-900 dark:text-white">
                  {formattedSelectedDate} • {formatTime12h(timeSlot)}
                </span>
              </div>
              <span className="text-xs font-black text-gray-900 dark:text-white">
                {currency}
                {Number(displayPrice).toLocaleString()}
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !date || !timeSlot}
            style={date && timeSlot && !loading ? { backgroundColor: primaryColor } : undefined}
            className="group w-full py-4 px-6 rounded-2xl font-bold text-sm sm:text-base text-white bg-gray-900 dark:bg-gray-800 disabled:bg-gray-200 dark:disabled:bg-gray-800 disabled:text-gray-400 dark:disabled:text-gray-600 disabled:cursor-not-allowed shadow-md hover:opacity-95 transition-all active:scale-[0.98]"
          >
            <div className="flex items-center justify-center gap-2">
              {loading ? (
                <>
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Securing Slot...</span>
                </>
              ) : (
                <>
                  <span>
                    {!date || !timeSlot ? "Select a Date & Time" : "Continue to Checkout"}
                  </span>
                  {date && timeSlot && (
                    <ArrowRightIcon className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  )}
                </>
              )}
            </div>
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-400 text-center">
            <ShieldCheckIcon className="w-3.5 h-3.5 shrink-0" />
            <span>Free rescheduling up to 24h prior • Instant confirmation</span>
          </div>
        </div>
      </form>
    </div>
  );
}