"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  CalendarDaysIcon,
  MapPinIcon,
  PrinterIcon,
  DocumentTextIcon,
  XCircleIcon,
  CheckCircleIcon,
  ClockIcon,
  GlobeAltIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import type { TravelBookingDTO } from "@/types/dto";
import toast from "react-hot-toast";

interface CustomerTravelPortalClientProps {
  slug: string;
  isAuthenticated: boolean;
  userName: string | null;
}

const STATUS_BADGE: Record<string, string> = {
  CONFIRMED:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-500/30",
  PENDING:
    "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-500/30",
  COMPLETED:
    "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-500/30",
  CANCELLED:
    "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-500/30",
};

export default function CustomerTravelPortalClient({
  slug,
  isAuthenticated,
  userName,
}: CustomerTravelPortalClientProps) {
  const [bookings, setBookings] = useState<TravelBookingDTO[]>([]);
  const [loading, setLoading] = useState(isAuthenticated);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [voucherBooking, setVoucherBooking] = useState<TravelBookingDTO | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const fetchBookings = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter !== "ALL" ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/travel${qs}`, {
        credentials: "include",
      });
      if (res.status === 401) {
        setError("Please sign in to view your travel bookings.");
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || json?.message || "Failed to load travel bookings");
      }
      setBookings(Array.isArray(json?.items) ? json.items : []);
    } catch (err: any) {
      setError(err?.message || "Could not load your bookings.");
    } finally {
      setLoading(false);
    }
  }, [slug, isAuthenticated, statusFilter]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const handleCancelBooking = async (bookingId: string) => {
    if (!window.confirm("Are you sure you want to cancel this booking?")) return;
    setCancellingId(bookingId);
    try {
      const res = await fetch(
        `/api/site/${encodeURIComponent(slug)}/travel/bookings/${encodeURIComponent(bookingId)}/cancel`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: "Cancelled by traveler via self-service portal" }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Could not cancel booking");
      }
      toast.success("Booking cancelled.");
      await fetchBookings();
    } catch (err: any) {
      toast.error(err?.message || "Cancellation failed");
    } finally {
      setCancellingId(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-8 text-center shadow-sm">
          <GlobeAltIcon className="w-12 h-12 text-sky-600 dark:text-sky-400 mx-auto mb-3" />
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
            Sign in to view your trips
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 mb-6">
            Access your reservations, remaining balances, and printable travel vouchers.
          </p>
          <Link
            href={`/site/${slug}`}
            className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold"
          >
            Back to Storefront
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 py-8 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href={`/site/${slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline mb-2"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              Back to Storefront
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              My Travel Bookings
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
              {userName ? `Welcome back, ${userName}. ` : ""}
              Manage your upcoming trips, balances, and travel vouchers.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-1 rounded-xl">
            {["ALL", "CONFIRMED", "PENDING", "COMPLETED", "CANCELLED"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  statusFilter === st
                    ? "bg-sky-600 text-white"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {st === "ALL" ? "All" : st.charAt(0) + st.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </header>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-36 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 animate-pulse"
              />
            ))}
          </div>
        ) : bookings.length === 0 ? (
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-12 text-center">
            <GlobeAltIcon className="w-12 h-12 text-slate-300 dark:text-zinc-700 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">No bookings found</h2>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 mb-5">
              Explore our tours and destinations to plan your next trip.
            </p>
            <Link
              href={`/site/${slug}`}
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
            >
              Browse Packages
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((b) => {
              const currency = b.currency || "KES";
              const total = Number(b.totalPrice || 0);
              const paid = Number(b.amountPaid || 0);
              const balance = Number(b.balanceDue ?? Math.max(0, total - paid));

              return (
                <div
                  key={b.id}
                  className="bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold text-sky-600 dark:text-sky-400">
                        {b.bookingRef || b.id.slice(-8).toUpperCase()}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ring-1 ring-inset ${
                          STATUS_BADGE[b.status] || STATUS_BADGE.PENDING
                        }`}
                      >
                        {b.status === "CONFIRMED" || b.status === "COMPLETED" ? (
                          <CheckCircleIcon className="w-3.5 h-3.5" />
                        ) : b.status === "CANCELLED" ? (
                          <XCircleIcon className="w-3.5 h-3.5" />
                        ) : (
                          <ClockIcon className="w-3.5 h-3.5" />
                        )}
                        {b.status}
                      </span>
                    </div>

                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white truncate">
                      {b.title || b.tourPackage?.name || "Travel Reservation"}
                    </h2>

                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDaysIcon className="w-4 h-4" />
                        {new Date(b.startDate).toLocaleDateString()}
                        {b.endDate ? ` → ${new Date(b.endDate).toLocaleDateString()}` : ""}
                      </span>
                      {b.destination && (
                        <span className="inline-flex items-center gap-1">
                          <MapPinIcon className="w-4 h-4" />
                          {b.destination.name}, {b.destination.country}
                        </span>
                      )}
                      <span>
                        {(b.adultsCount ?? 1) + (b.childrenCount ?? 0)} traveler(s)
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end gap-2 shrink-0">
                    <div className="text-left sm:text-right">
                      <p className="text-base font-black text-slate-900 dark:text-white">
                        {currency} {total.toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Paid: {currency} {paid.toLocaleString()}
                        {balance > 0 ? (
                          <span className="text-amber-600 dark:text-amber-400 font-semibold ml-1.5">
                            · Balance: {currency} {balance.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold ml-1.5">
                            · Settled
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setVoucherBooking(b)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-xs font-bold hover:bg-sky-100 dark:hover:bg-sky-900/40"
                      >
                        <DocumentTextIcon className="w-4 h-4" />
                        Voucher
                      </button>

                      {(b.status === "PENDING" || b.status === "CONFIRMED") && (
                        <button
                          type="button"
                          disabled={cancellingId === b.id}
                          onClick={() => handleCancelBooking(b.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-100 disabled:opacity-50"
                        >
                          {cancellingId === b.id ? "Cancelling..." : "Cancel"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* PRINTABLE TRAVEL VOUCHER MODAL */}
      {voucherBooking && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl max-w-lg w-full p-6 sm:p-8 text-slate-900 dark:text-zinc-100">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-zinc-800 pb-4 mb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-sky-600 dark:text-sky-400">
                  Traveler Booking Voucher
                </p>
                <h3 className="text-xl font-black mt-1">
                  {voucherBooking.title || voucherBooking.tourPackage?.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Ref: <strong>{voucherBooking.bookingRef || voucherBooking.id.slice(-8).toUpperCase()}</strong> · Status:{" "}
                  <strong>{voucherBooking.status}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVoucherBooking(null)}
                className="text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
              >
                Close
              </button>
            </div>

            <div className="space-y-3 text-xs mb-6">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Travel Dates</span>
                <span className="font-semibold">
                  {new Date(voucherBooking.startDate).toLocaleDateString()}
                  {voucherBooking.endDate ? ` → ${new Date(voucherBooking.endDate).toLocaleDateString()}` : ""}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Travelers</span>
                <span className="font-semibold">
                  {voucherBooking.adultsCount ?? 1} Adult(s), {voucherBooking.childrenCount ?? 0} Child(ren)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Total Price</span>
                <span className="font-bold">
                  {voucherBooking.currency || "KES"} {Number(voucherBooking.totalPrice || 0).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Amount Paid</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {voucherBooking.currency || "KES"} {Number(voucherBooking.amountPaid || 0).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-zinc-800">
                <span className="font-bold">Balance Due</span>
                <span className="font-black text-amber-600 dark:text-amber-400">
                  {voucherBooking.currency || "KES"}{" "}
                  {Number(
                    voucherBooking.balanceDue ??
                      Math.max(0, Number(voucherBooking.totalPrice || 0) - Number(voucherBooking.amountPaid || 0)),
                  ).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
              >
                <PrinterIcon className="w-4 h-4" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setVoucherBooking(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
