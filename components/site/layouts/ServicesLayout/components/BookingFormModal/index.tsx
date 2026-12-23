"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { ArrowRightIcon, SparklesIcon } from "@heroicons/react/24/outline";
import SlotPicker from "@/components/site/services/SlotPicker";
import { formatDay, localDate, useStoreUrl } from "@/components/site/services/useServiceBooking";
import { useStoreContext } from "@/contexts/StoreContext";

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

export default function BookingFormModal({
  service,
  primaryColor = "#10b981",
  embedded = false,
}: BookingFormModalProps) {
  const router = useRouter();

  const storeUrl = useStoreUrl();
  const { storeFormData } = useStoreContext();
  const [slot, setSlot] = useState({ date: localDate(), time: "", staffId: "" });
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setSlot({ date: localDate(), time: "", staffId: "" });
    setNotes("");
    setLoading(false);
  }, [service?.id]);

  const displayPrice = service?.finalPrice || service?.sellingPrice || 0;
  const currency = service?.currency || "KES";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slot.date || !slot.time) return;
    setLoading(true);
    router.push(
      storeUrl("/service-provider/checkout", {
        listingId: service.id,
        date: slot.date,
        timeSlot: slot.time,
        ...(slot.staffId ? { staffId: slot.staffId } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      })
    );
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
                {currency}{" "}
                {Number(displayPrice).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className={embedded ? "space-y-6" : "p-6 space-y-6"}>
        <SlotPicker
          companyId={storeFormData?.id}
          serviceId={service.id}
          date={slot.date}
          time={slot.time}
          staffId={slot.staffId}
          allowStaff
          primaryColor={primaryColor}
          onChange={(next) => setSlot((s) => ({ ...s, ...next }))}
        />

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-gray-800 dark:text-gray-200">
            Anything we should know? (optional)
          </span>
          <textarea
            rows={2}
            value={notes}
            maxLength={500}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100"
          />
        </label>

        <div className="sticky bottom-0 space-y-2 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 pt-3 pb-1">
          {slot.time && (
            <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
              {formatDay(slot.date)}, {slot.time}
            </p>
          )}
          <button
            type="submit"
            disabled={loading || !slot.time}
            style={{ backgroundColor: primaryColor }}
            className="flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 font-semibold text-white disabled:opacity-50"
          >
            {loading ? "Opening checkout…" : slot.time ? "Continue to checkout" : "Choose a time"}
            {slot.time && !loading && <ArrowRightIcon className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </form>
    </div>
  );
}