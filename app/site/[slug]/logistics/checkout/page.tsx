"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import toast, { Toaster } from "react-hot-toast";
import {
  TruckIcon,
  CheckCircleIcon,
  CreditCardIcon,
  MapPinIcon,
  ClockIcon,
  ArrowRightIcon,
  ExclamationCircleIcon,
  DevicePhoneMobileIcon,
  BanknotesIcon,
} from "@heroicons/react/24/outline";

export default function LogisticsCheckoutPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const slug = (params?.slug as string) || "";
  const tracking = (searchParams.get("tracking") || "").trim();
  const paymentFailed = searchParams.get("payment") === "failed";

  const [loading, setLoading] = useState(Boolean(tracking));
  const [booking, setBooking] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"MPESA" | "PAYSTACK" | "CASH_ON_DELIVERY">("MPESA");
  const [mpesaPhone, setMpesaPhone] = useState("");
  const [processingPayment, setProcessingPayment] = useState(false);
  const [awaitingMpesaPin, setAwaitingMpesaPin] = useState(false);

  const loadBooking = async () => {
    if (!tracking) return;
    try {
      setLoading(true);
      const res = await fetch(
        `/api/logistics/track/${encodeURIComponent(tracking)}?companySlug=${encodeURIComponent(slug)}`
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Unable to load booking details");
      }
      setBooking(json.data);
      setError(null);
    } catch (err: any) {
      setError(err.message || "Failed to load booking");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!tracking) {
      setLoading(false);
      return;
    }
    loadBooking();
  }, [tracking, slug]);

  const handlePayNow = async () => {
    if (!tracking) return;
    if (paymentMethod === "MPESA" && mpesaPhone.replace(/\D/g, "").length < 9) {
      toast.error("Please enter a valid M-Pesa phone number");
      return;
    }
    setProcessingPayment(true);
    try {
      const res = await fetch("/api/logistics/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trackingNumber: tracking,
          method: paymentMethod,
          phoneNumber: mpesaPhone,
          companySlug: slug,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Payment initiation failed");
      }

      if (paymentMethod === "PAYSTACK" && json.authorizationUrl) {
        window.location.href = json.authorizationUrl;
        return;
      }

      if (paymentMethod === "MPESA") {
        setAwaitingMpesaPin(true);
        toast.success(json.message || "Check your phone for the M-Pesa PIN prompt");
        return;
      }

      toast.success("Booking confirmed!");
      await loadBooking();
    } catch (err: any) {
      toast.error(err.message || "Failed to process payment");
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleVerifyMpesa = async () => {
    setProcessingPayment(true);
    try {
      const res = await fetch(
        `/api/logistics/pay/verify?provider=mpesa&reference=${encodeURIComponent(tracking)}&slug=${encodeURIComponent(slug)}`
      );
      const json = await res.json();
      if (json.paid) {
        toast.success("Payment verified! Booking confirmed.");
        setAwaitingMpesaPin(false);
        router.push(`/site/${slug}/logistics/trackorder?tracking=${encodeURIComponent(tracking)}`);
      } else {
        toast("Payment not yet confirmed. Please complete the M-Pesa prompt and retry.");
      }
    } catch {
      toast.error("Unable to verify M-Pesa payment right now");
    } finally {
      setProcessingPayment(false);
    }
  };

  if (!tracking) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#07090E] text-slate-900 dark:text-slate-200 flex items-center justify-center p-6 transition-colors">
        <div className="max-w-md w-full bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-white/10 rounded-3xl p-8 text-center space-y-5 shadow-sm dark:shadow-none">
          <TruckIcon className="w-14 h-14 text-cyan-600 dark:text-cyan-400 mx-auto" />
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Logistics Checkout</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Start a parcel, freight, or moving booking to generate an instant server-verified quote and tracking reference.
          </p>
          <Link
            href={`/site/${slug}/logistics/book`}
            className="inline-flex items-center justify-center gap-2 w-full py-4 bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs uppercase tracking-wider rounded-2xl transition-all"
          >
            Book a Shipment or Move <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#07090E] text-slate-900 dark:text-slate-200 py-16 px-4 sm:px-6 lg:px-8 font-sans transition-colors">
      <Toaster position="top-center" />
      <div className="max-w-2xl mx-auto space-y-8">
        <div className="text-center space-y-2">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-700 dark:text-cyan-400 text-xs font-bold uppercase tracking-widest">
            <CreditCardIcon className="w-4 h-4" /> Booking Checkout
          </span>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white">
            Consignment {tracking}
          </h1>
        </div>

        {paymentFailed && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-3">
            <ExclamationCircleIcon className="w-5 h-5 shrink-0" />
            <span>Payment verification failed or was cancelled. You can retry below.</span>
          </div>
        )}

        {loading && (
          <div className="p-10 rounded-3xl bg-slate-900/60 border border-white/10 text-center text-sm text-slate-400">
            Loading booking & quotation details...
          </div>
        )}

        {error && (
          <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-sm flex items-center gap-3">
            <ExclamationCircleIcon className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {booking && (
          <div className="bg-slate-900/60 border border-white/10 rounded-3xl p-8 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Current Status
                </p>
                <p className="text-lg font-black text-cyan-400">{booking.status}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Estimated Distance
                </p>
                <p className="text-lg font-black text-white">
                  {booking.totalDistanceKm ?? "—"} km
                </p>
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <MapPinIcon className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[10px] font-black uppercase text-slate-500 block">Pickup</span>
                  <span className="text-white font-semibold">{booking.pickupAddress}</span>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPinIcon className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[10px] font-black uppercase text-slate-500 block">Destination</span>
                  <span className="text-white font-semibold">{booking.deliveryAddress}</span>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ClockIcon className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[10px] font-black uppercase text-slate-500 block">Cargo / Move</span>
                  <span className="text-slate-300">{booking.packageDescription || "Standard Shipment"}</span>
                </div>
              </div>
            </div>

            {booking.orders?.[0] && (
              <div className="p-4 rounded-2xl bg-slate-950 border border-white/10 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase text-slate-400 block">
                    Total Quoted Amount ({booking.orders[0].paymentOption || "COD"})
                  </span>
                  <span className="text-2xl font-black text-white">
                    {Number(booking.orders[0].totalPrice || 0).toLocaleString()}
                  </span>
                </div>
                <CheckCircleIcon className="w-8 h-8 text-emerald-400" />
              </div>
            )}

            {booking.status === "PENDING_PAYMENT" && (
              <div className="p-5 rounded-2xl bg-slate-950 border border-cyan-500/20 space-y-4">
                <p className="text-xs font-black uppercase tracking-widest text-cyan-400">
                  Complete Payment to Confirm Dispatch
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: "MPESA", label: "M-Pesa STK", icon: DevicePhoneMobileIcon },
                    { id: "PAYSTACK", label: "Paystack / Card", icon: CreditCardIcon },
                    { id: "CASH_ON_DELIVERY", label: "Cash on Delivery", icon: BanknotesIcon },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id as any)}
                      className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all ${paymentMethod === m.id
                        ? "bg-cyan-500/20 border-cyan-500 text-white"
                        : "bg-slate-900 border-white/10 text-slate-400 hover:text-white"
                        }`}
                    >
                      <m.icon className="w-4 h-4 shrink-0" />
                      {m.label}
                    </button>
                  ))}
                </div>

                {paymentMethod === "MPESA" && (
                  <input
                    type="tel"
                    value={mpesaPhone}
                    onChange={(e) => setMpesaPhone(e.target.value)}
                    placeholder="M-Pesa Phone (e.g. 0712345678)"
                    className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-cyan-500"
                  />
                )}

                {awaitingMpesaPin ? (
                  <button
                    type="button"
                    disabled={processingPayment}
                    onClick={handleVerifyMpesa}
                    className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-black text-xs uppercase tracking-wider rounded-xl transition-all"
                  >
                    {processingPayment ? "Checking..." : "I Have Entered My M-Pesa PIN — Verify"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={processingPayment}
                    onClick={handlePayNow}
                    className="w-full py-3.5 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-black font-black text-xs uppercase tracking-wider rounded-xl transition-all"
                  >
                    {processingPayment
                      ? "Processing..."
                      : paymentMethod === "CASH_ON_DELIVERY"
                        ? "Confirm Cash on Delivery"
                        : "Pay Now & Confirm Booking"}
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href={`/site/${slug}/logistics/trackorder?tracking=${encodeURIComponent(tracking)}`}
                className="flex-1 py-4 bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs uppercase tracking-wider rounded-2xl text-center transition-all"
              >
                Track Shipment Live
              </Link>
              <Link
                href={`/site/${slug}/logistics/profile`}
                className="flex-1 py-4 bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold text-xs uppercase tracking-wider rounded-2xl text-center transition-all"
              >
                My Logistics Portal
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
