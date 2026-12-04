"use client";

import { useRouter } from "next/navigation";
import { useState, useMemo } from "react";
import {
  CalendarDaysIcon,
  ClockIcon,
  ArrowRightIcon,
  SparklesIcon,
  CheckCircleIcon,
  ShieldCheckIcon,
  SunIcon,
  MoonIcon,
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

const TIME_SLOTS = {
  Morning: ["09:00", "10:00", "11:00"],
  Afternoon: ["12:30", "14:00", "15:30"],
  Evening: ["17:00", "18:30", "20:00"],
};

export default function BookingFormModal({ service }: { service: ServiceProps }) {
  const router = useRouter();

  // Generate next 14 days for quick-select pills
  const upcomingDays = useMemo(() => {
    const days = [];
    const today = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const iso = d.toISOString().split("T")[0];
      days.push({
        iso,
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
  const [loading, setLoading] = useState<boolean>(false);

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
      year: "numeric",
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
    });
    router.push(`/service-provider/checkout?${params.toString()}`);
  };

  return (
    <div className="w-full max-w-lg mx-auto bg-white dark:bg-gray-900/95 backdrop-blur-xl border border-gray-200/80 dark:border-gray-800 rounded-3xl shadow-2xl shadow-indigo-500/10 overflow-hidden transition-all">
      {/* Top Service Header Banner */}
      <div className="relative px-6 pt-6 pb-5 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white overflow-hidden">
        <div className="absolute -right-10 -top-10 w-40 h-40 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-300 bg-indigo-500/15 border border-indigo-400/20 px-2.5 py-0.5 rounded-full">
              <SparklesIcon className="w-3.5 h-3.5" />
              {service?.category || "Service Booking"}
            </span>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white line-clamp-1">
              {service?.name || "Schedule Appointment"}
            </h2>
            {service?.duration && (
              <p className="text-xs text-slate-300 flex items-center gap-1.5">
                <ClockIcon className="w-3.5 h-3.5 text-indigo-400" />
                Est. Duration: {service.duration}
              </p>
            )}
          </div>

          <div className="text-right shrink-0 bg-white/10 backdrop-blur-md border border-white/15 px-3.5 py-2 rounded-2xl">
            <span className="block text-[10px] uppercase tracking-wider text-indigo-200 font-medium">
              Total
            </span>
            <span className="text-lg sm:text-xl font-extrabold text-white">
              {currency}
              {Number(displayPrice).toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Main Form */}
      <form onSubmit={handleSubmit} className="p-6 space-y-6">
        {/* Step 1: Date Selection */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-200 uppercase tracking-wider">
              <span className="flex items-center justify-center w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px]">
                1
              </span>
              Select Date
            </label>

            {/* Compact Custom Date Picker Trigger for dates > 14 days out */}
            <label className="relative inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 cursor-pointer transition-colors">
              <CalendarDaysIcon className="w-4 h-4" />
              <span>Full Calendar</span>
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

          {/* Horizontal Scrollable Date Strip */}
          <div className="flex gap-2.5 overflow-x-auto pb-2 pt-1 snap-x scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-gray-700">
            {upcomingDays.map((item) => {
              const isSelected = date === item.iso;
              return (
                <button
                  key={item.iso}
                  type="button"
                  onClick={() => setDate(item.iso)}
                  className={`snap-start shrink-0 w-16 py-2.5 rounded-2xl border text-center transition-all duration-200 flex flex-col items-center justify-center gap-0.5 ${
                    isSelected
                      ? "bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-600/25 scale-[1.03]"
                      : "bg-gray-50/80 dark:bg-gray-800/60 border-gray-200/80 dark:border-gray-700/80 text-gray-700 dark:text-gray-300 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-gray-800"
                  }`}
                >
                  <span
                    className={`text-[10px] font-semibold uppercase tracking-wider ${
                      isSelected
                        ? "text-indigo-100"
                        : "text-gray-400 dark:text-gray-400"
                    }`}
                  >
                    {item.dayName}
                  </span>
                  <span className="text-lg font-extrabold leading-tight">
                    {item.dayNum}
                  </span>
                  <span
                    className={`text-[10px] font-medium ${
                      isSelected
                        ? "text-indigo-200"
                        : "text-gray-400 dark:text-gray-500"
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
            <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-200 uppercase tracking-wider">
              <span className="flex items-center justify-center w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px]">
                2
              </span>
              Preferred Time
            </label>

            <button
              type="button"
              onClick={() => setUseCustomTime(!useCustomTime)}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              {useCustomTime ? "Choose Preset Slot" : "Enter Custom Time"}
            </button>
          </div>

          {useCustomTime ? (
            <div className="relative group">
              <ClockIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 group-focus-within:text-indigo-500 transition-colors" />
              <input
                type="time"
                required
                value={timeSlot}
                onChange={(e) => setTimeSlot(e.target.value)}
                className="w-full pl-12 pr-4 py-3.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-2xl text-gray-900 dark:text-white font-medium focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
              />
            </div>
          ) : (
            <div className="space-y-3 bg-gray-50/70 dark:bg-gray-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-gray-800">
              {Object.entries(TIME_SLOTS).map(([period, slots]) => (
                <div key={period} className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                    {period === "Evening" ? (
                      <MoonIcon className="w-3.5 h-3.5 text-indigo-400" />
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
                          className={`py-2 px-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all duration-150 ${
                            active
                              ? "bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-600/20"
                              : "bg-white dark:bg-gray-900 border-gray-200/90 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400"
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

        {/* Live Selection Summary Pill */}
        <div
          className={`transition-all duration-300 overflow-hidden ${
            date && timeSlot
              ? "max-h-24 opacity-100"
              : "max-h-0 opacity-0 pointer-events-none"
          }`}
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200">
            <div className="flex items-center gap-2.5">
              <CheckCircleIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="text-xs">
                <p className="font-bold">Ready to reserve</p>
                <p className="text-emerald-700 dark:text-emerald-300">
                  {formattedSelectedDate} at {formatTime12h(timeSlot)}
                </p>
              </div>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-600/10 text-emerald-700 dark:text-emerald-300">
              Available
            </span>
          </div>
        </div>

        {/* Submit CTA */}
        <div className="space-y-3 pt-1">
          <button
            type="submit"
            disabled={loading || !date || !timeSlot}
            className="group relative w-full py-4 px-6 rounded-2xl font-bold text-base sm:text-lg text-white bg-gray-900 dark:bg-indigo-600 disabled:bg-gray-300 dark:disabled:bg-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed overflow-hidden shadow-lg shadow-indigo-500/20 hover:shadow-xl hover:shadow-indigo-500/30 transition-all active:scale-[0.98]"
          >
            <div className="relative z-10 flex items-center justify-center gap-2">
              {loading ? (
                <>
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Securing Slot...</span>
                </>
              ) : (
                <>
                  <span>
                    {!date || !timeSlot
                      ? "Select Date & Time"
                      : "Continue to Checkout"}
                  </span>
                  {date && timeSlot && (
                    <ArrowRightIcon className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  )}
                </>
              )}
            </div>
            {date && timeSlot && !loading && (
              <div className="absolute inset-0 bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            )}
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-400 dark:text-gray-500 text-center px-2">
            <ShieldCheckIcon className="w-4 h-4 text-gray-400 shrink-0" />
            <span>
              Free cancellation up to 24h before appointment. Instant confirmation.
            </span>
          </div>
        </div>
      </form>
    </div>
  );
}