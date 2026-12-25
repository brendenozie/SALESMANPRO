"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  CalendarDaysIcon,
  CheckCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { PropertyVariant } from "@/lib/properties/variantBooking";

interface QuickPropertyBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  property: {
    id: string;
    name: string;
    locationName?: string | null;
    finalPrice?: number | null;
    sellingPrice?: number | null;
  };
  variants: PropertyVariant[];
  initialVariantKey?: string;
}

export default function QuickPropertyBookModal({
  isOpen,
  onClose,
  property,
  variants,
  initialVariantKey = "",
}: QuickPropertyBookModalProps) {
  const router = useRouter();
  const params = useParams();
  const { data: session } = useSession();

  const [selectedVariantKey, setSelectedVariantKey] = useState(
    initialVariantKey || variants[0]?.key || ""
  );
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState(1);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [notes, setNotes] = useState("");

  const [availabilityQuote, setAvailabilityQuote] = useState<any>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [bookingResult, setBookingResult] = useState<any>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedVariantKey(initialVariantKey || variants[0]?.key || "");
      setError("");
      setBookingResult(null);
    }
  }, [isOpen, initialVariantKey, variants]);

  useEffect(() => {
    if (session?.user) {
      setGuestName((prev) => prev || session.user?.name || "");
      setGuestEmail((prev) => prev || session.user?.email || "");
    }
  }, [session]);

  useEffect(() => {
    if (!isOpen || !checkIn || !checkOut) {
      setAvailabilityQuote(null);
      return;
    }

    let active = true;
    async function checkAvailability() {
      setIsChecking(true);
      setError("");
      try {
        const variantQs = selectedVariantKey
          ? `&variant=${encodeURIComponent(selectedVariantKey)}`
          : "";
        const res = await fetch(
          `/api/properties/${property.id}/availability?checkIn=${encodeURIComponent(
            checkIn
          )}&checkOut=${encodeURIComponent(checkOut)}${variantQs}`
        );
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(json.message || json.error || "Unable to check availability");
          setAvailabilityQuote(null);
        } else {
          setAvailabilityQuote(json);
        }
      } catch {
        if (active) setError("Failed to check availability");
      } finally {
        if (active) setIsChecking(false);
      }
    }

    checkAvailability();
    return () => {
      active = false;
    };
  }, [isOpen, checkIn, checkOut, selectedVariantKey, property.id]);

  if (!isOpen) return null;

  const todayStr = new Date().toISOString().split("T")[0];
  const selectedVariant = variants.find((v) => v.key === selectedVariantKey) || null;
  const slug = params?.slug ? String(params.slug) : "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const res = await fetch(`/api/properties/${property.id}/book`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkIn,
          checkOut,
          variant: selectedVariantKey || undefined,
          guests: Number(guests) || 1,
          guestName,
          guestEmail,
          guestPhone,
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok || (!json.success && !json.booking)) {
        throw new Error(json.message || json.error || "Booking failed");
      }
      setBookingResult(json);
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProceedToCheckout = () => {
    const bookingId = bookingResult?.booking?.id;
    if (!bookingId) return;
    // The booking says which site it belongs to; `slug` is in the address only when the site is opened by path.
    const path = bookingResult.checkoutUrl || `/propertymanagement/checkout?bookingId=${encodeURIComponent(bookingId)}`;
    const target = window.location.pathname.startsWith(`/site/${slug}`) ? `/site/${encodeURIComponent(slug)}${path}` : path;
    onClose();
    router.push(target);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between p-5 border-b border-gray-100 dark:border-gray-800">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <CalendarDaysIcon className="w-4 h-4" /> Direct Booking
            </span>
            <h3 className="text-lg font-black text-gray-900 dark:text-white mt-0.5">
              {property.name}
            </h3>
            {property.locationName && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {property.locationName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            aria-label="Close booking modal"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {bookingResult ? (
            <div className="text-center py-6 space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <CheckCircleIcon className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-xl font-black text-gray-900 dark:text-white">
                  Dates held for 30 minutes
                </h4>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                  {selectedVariant ? `${selectedVariant.type} • ` : ""}
                  {checkIn} to {checkOut}
                </p>
                {bookingResult.pricing?.totalPrice != null && (
                  <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-2">
                    Total Due: {bookingResult.pricing.currency} {Number(bookingResult.pricing.totalPrice).toLocaleString()}
                  </p>
                )}
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleProceedToCheckout}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-md"
                >
                  Pay and Confirm
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {variants.length > 0 && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                    Unit / Variant
                  </label>
                  <select
                    value={selectedVariantKey}
                    onChange={(e) => setSelectedVariantKey(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2.5 text-sm font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  >
                    {variants.map((v) => (
                      <option key={v.key} value={v.key}>
                        {v.type}
                        {v.price > 0 ? ` — ${v.price.toLocaleString()}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                    Check-in
                  </label>
                  <input
                    type="date"
                    required
                    min={todayStr}
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2 text-sm font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                    Check-out
                  </label>
                  <input
                    type="date"
                    required
                    min={checkIn || todayStr}
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2 text-sm font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {isChecking && (
                <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 animate-pulse">
                  Checking availability & pricing...
                </p>
              )}

              {availabilityQuote && (
                availabilityQuote.isAvailable ? (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs space-y-1">
                    <div className="flex justify-between text-gray-600 dark:text-gray-300">
                      <span>
                        {availabilityQuote.pricing?.nights} nights × {availabilityQuote.pricing?.currency}{" "}
                        {Number(availabilityQuote.pricing?.nightlyRate || 0).toLocaleString()}
                      </span>
                      <span>
                        {availabilityQuote.pricing?.currency} {Number(availabilityQuote.pricing?.subtotal || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between text-gray-600 dark:text-gray-300">
                      <span>Cleaning, service & taxes</span>
                      <span>
                        {availabilityQuote.pricing?.currency}{" "}
                        {Number(
                          (availabilityQuote.pricing?.cleaningFee || 0) +
                            (availabilityQuote.pricing?.serviceFee || 0) +
                            (availabilityQuote.pricing?.taxes || 0)
                        ).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between font-black text-sm text-emerald-700 dark:text-emerald-400 pt-1.5 border-t border-emerald-200 dark:border-emerald-800">
                      <span>Total Due</span>
                      <span>
                        {availabilityQuote.pricing?.currency} {Number(availabilityQuote.pricing?.total || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-bold">
                    Selected dates are already booked for this unit. Please choose different dates.
                  </div>
                )
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2 text-sm font-medium text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="+254 700 000000"
                    className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2 text-sm font-medium text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2 text-sm font-medium text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                    Guests
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={guests}
                    onChange={(e) => setGuests(Number(e.target.value) || 1)}
                    className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2 text-sm font-medium text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Check-in time, special requests..."
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2 text-sm font-medium text-gray-900 dark:text-white outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              {error && (
                <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  isChecking ||
                  !checkIn ||
                  !checkOut ||
                  (availabilityQuote && !availabilityQuote.isAvailable)
                }
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black text-sm shadow-lg transition-colors"
              >
                {isSubmitting ? "Reserving..." : "Hold These Dates"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
