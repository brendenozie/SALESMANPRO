"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  TruckIcon,
  CheckCircleIcon,
  ClockIcon,
  MapPinIcon,
  ShieldCheckIcon,
  ArrowPathIcon,
  PhoneIcon,
  ShoppingBagIcon,
  CreditCardIcon,
  BuildingStorefrontIcon,
  DocumentDuplicateIcon,
  ShareIcon,
  PrinterIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  ExclamationCircleIcon,
  SparklesIcon,
  DocumentTextIcon,
  ArrowDownTrayIcon,
  ChatBubbleLeftRightIcon,
} from "@heroicons/react/24/outline";
import OrderReceiptModal from "./OrderReceiptModal";
import { extractSelectedVariantMeta } from "@/lib/products/variant-engine";
import PaymentRecoveryWidget from "@/components/pay/PaymentRecoveryWidget";
import {
  WhatsAppReceiptInput,
  formatWhatsAppReceiptText,
  buildWhatsAppShareUrl,
} from "@/lib/receipts/whatsappReceiptFormatter";
import DeliveryRouteMap from "@/components/admin/deliveries/DeliveryRouteMap";

export interface TrackingEnrichedItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  totalPrice: number;
  image?: string | null;
  selectedOptions?: any;
}

export interface TrackingTimelineStep {
  title: string;
  description: string;
  completed: boolean;
  current: boolean;
  date?: string | null;
}

export interface TrackingRiderInfo {
  id: string;
  name: string;
  phone?: string | null;
  image?: string | null;
  rating?: number;
  vehicle?: string | null;
  plateNumber?: string | null;
  vehicleType?: string | null;
  currentLat?: number | null;
  currentLng?: number | null;
}

export interface TrackingEscrowFinancials {
  paymentType: string;
  escrowStatus: string;
  escrowAmount: number;
  platformFeePercent?: number;
  offeredFee?: number;
  isEscrowSecured: boolean;
}

export interface TrackingResultData {
  orderId: string;
  trackingNumber: string;
  orderNumber?: string;
  status: string;
  paymentStatus: string;
  paymentOption?: string | null;
  paymentMethod?: string | null;
  deliveryStatus: string;
  shippingMethod: string;
  shippingAddress?: any;
  deliveryInstructions?: string | null;
  createdAt: string;
  estimatedDelivery?: string | null;
  deliveredAt?: string | null;
  handoverOtp?: string | null;
  isOwner?: boolean;
  restaurant?: { stage: string; paid: boolean } | null;
  pricing: {
    subtotal: number;
    discount: number;
    shipping: number;
    tax: number;
    total: number;
    currency?: string | null;
  };
  customer?: {
    name?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;
  items: TrackingEnrichedItem[];
  store: {
    name: string;
    slug?: string | null;
    phone?: string | null;
    email?: string | null;
    logoUrl?: string | null;
    address?: string | null;
  };
  steps: TrackingTimelineStep[];
  rider?: TrackingRiderInfo | null;
  escrow?: TrackingEscrowFinancials | null;
  coordinates?: {
    pickup?: { lat: number; lng: number; address?: string };
    dropoff?: { lat: number; lng: number; address?: string };
    rider?: { lat: number; lng: number };
  } | null;
}

export interface CustomerOrderSummary {
  id: string;
  trackingNumber: string;
  status: string;
  paymentStatus: string;
  total: number;
  itemCount: number;
  createdAt: string;
  storeName: string;
  storeSlug?: string | null;
}

interface OrderTrackingViewProps {
  storeSlug?: string;
  storeName?: string;
  initialTrackingNumber?: string;
  /** Replaces the parcel wording under the title. */
  subtitle?: string;
}

const RECENT_SEARCHES_KEY = "ghuba_recent_tracking_numbers";

export default function OrderTrackingView({
  storeSlug,
  storeName,
  initialTrackingNumber = "",
  subtitle,
}: OrderTrackingViewProps) {
  const searchParams = useSearchParams();

  const queryParam =
    searchParams.get("trackingNumber") ||
    searchParams.get("trackingnumber") ||
    searchParams.get("query") ||
    searchParams.get("orderId") ||
    searchParams.get("ref") ||
    initialTrackingNumber ||
    "";

  const [inputQuery, setInputQuery] = useState(queryParam);
  const [activeTrackingNumber, setActiveTrackingNumber] = useState(queryParam);
  const [trackingData, setTrackingData] = useState<TrackingResultData | null>(null);
  const [multipleOrders, setMultipleOrders] = useState<CustomerOrderSummary[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Load recent searches
  useEffect(() => {
    try {
      const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
      if (stored) {
        setRecentSearches(JSON.parse(stored).slice(0, 5));
      }
    } catch {
      // Ignored
    }
  }, []);

  const saveRecentSearch = (val: string) => {
    try {
      const trimmed = val.trim();
      if (!trimmed || trimmed.length < 3) return;
      const updated = [
        trimmed,
        ...recentSearches.filter((s) => s.toLowerCase() !== trimmed.toLowerCase()),
      ].slice(0, 5);
      setRecentSearches(updated);
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
    } catch {
      // Ignored
    }
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // Ignored
    }
  };

  const performSearch = useCallback(
    async (searchTerm: string, isSilentRefresh = false) => {
      const clean = searchTerm.trim();
      if (!clean) return;

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      if (!isSilentRefresh) {
        setIsLoading(true);
        setError(null);
        setMultipleOrders(null);
      } else {
        setIsRefreshing(true);
      }

      try {
        const params = new URLSearchParams();
        params.set("query", clean);
        if (storeSlug) params.set("storeSlug", storeSlug);

        const res = await fetch(`/api/shop/orders/track?${params.toString()}`, {
          cache: "no-store",
          signal: abortControllerRef.current.signal,
        });

        const json = await res.json();

        if (!res.ok || !json.success) {
          throw new Error(json.error || "Order not found. Please verify your tracking number.");
        }

        if (json.multipleOrders && json.multipleOrders.length > 0) {
          setMultipleOrders(json.multipleOrders);
          setTrackingData(null);
        } else if (json.data) {
          setTrackingData(json.data);
          setActiveTrackingNumber(json.data.trackingNumber);
          setMultipleOrders(null);
          saveRecentSearch(json.data.trackingNumber);
        }
      } catch (err: any) {
        if (err.name === "AbortError") return;
        if (!isSilentRefresh) {
          setError(err.message || "Failed to load order details.");
          setTrackingData(null);
          setMultipleOrders(null);
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [storeSlug]
  );

  useEffect(() => {
    if (queryParam) {
      setInputQuery(queryParam);
      performSearch(queryParam);
    }
  }, [queryParam, performSearch]);

  // Real-time refresh interval for live active deliveries
  useEffect(() => {
    if (!trackingData) return;

    const isLiveActive =
      (trackingData.restaurant && !["COMPLETED", "CANCELLED", "REJECTED"].includes(trackingData.restaurant.stage)) ||
      [
        "SEARCHING_FOR_RIDER",
        "OFFERED",
        "RIDER_ASSIGNED",
        "RIDER_EN_ROUTE_TO_PICKUP",
        "ORDER_COLLECTED",
        "IN_TRANSIT",
        "ARRIVED_AT_DROPOFF",
      ].includes(trackingData.status) ||
      trackingData.paymentStatus === "PENDING" ||
      trackingData.paymentStatus === "INITIATED";

    if (!isLiveActive) return;

    const timer = setInterval(() => {
      performSearch(activeTrackingNumber, true);
    }, 12000);

    return () => clearInterval(timer);
  }, [trackingData, activeTrackingNumber, performSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputQuery.trim()) {
      setError("Please enter a valid tracking number or reference.");
      return;
    }
    performSearch(inputQuery);
  };

  const handleCopy = () => {
    if (!trackingData?.trackingNumber) return;
    navigator.clipboard.writeText(trackingData.trackingNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = () => {
    if (typeof window === "undefined" || !trackingData) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?trackingNumber=${encodeURIComponent(
      trackingData.trackingNumber
    )}`;

    if (navigator.share) {
      navigator
        .share({
          title: `Track Order #${trackingData.trackingNumber}`,
          text: `Real-time delivery tracking for Order #${trackingData.trackingNumber}`,
          url: shareUrl,
        })
        .catch(() => {});
    } else {
      navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const isPaid = trackingData?.restaurant ? trackingData.restaurant.paid : Boolean(
    trackingData?.paymentStatus === "COMPLETED" ||
    trackingData?.status === "PAID" ||
    trackingData?.paymentOption === "cash" ||
    trackingData?.paymentOption === "cod" ||
    trackingData?.escrow?.isEscrowSecured
  );

  const paymentStatusUpper = (trackingData?.paymentStatus || "").toUpperCase();
  const statusParam = searchParams?.get("status");
  const isFailedPayment =
    paymentStatusUpper === "FAILED" ||
    paymentStatusUpper === "CANCELLED" ||
    paymentStatusUpper === "EXPIRED" ||
    statusParam === "cancel";
  const isCODPayment =
    (trackingData?.paymentOption || "").toLowerCase() === "cod" ||
    (trackingData?.paymentMethod || "").toLowerCase().includes("cash") ||
    paymentStatusUpper.includes("CASH");

  const receiptPayload: WhatsAppReceiptInput | null = trackingData
    ? {
        storeName: trackingData.store?.name || storeName || "Store",
        storePhone: trackingData.store?.phone || null,
        storeAddress: trackingData.store?.address || null,
        trackingNumber: trackingData.trackingNumber,
        orderNumber: trackingData.orderNumber || null,
        createdAt: trackingData.createdAt,
        isPaid,
        paymentStatus: trackingData.paymentStatus,
        paymentMethod: trackingData.paymentMethod || trackingData.paymentOption || null,
        paymentOption: trackingData.paymentOption || null,
        escrowStatus: trackingData.escrow?.escrowStatus || null,
        isEscrowSecured: trackingData.escrow?.isEscrowSecured || false,
        pricing: {
          subtotal: trackingData.pricing.subtotal,
          discount: trackingData.pricing.discount,
          shipping: trackingData.pricing.shipping,
          tax: trackingData.pricing.tax,
          total: trackingData.pricing.total,
        },
        items: trackingData.items.map((it) => ({
          name: it.name,
          quantity: it.quantity,
          price: it.price,
          totalPrice: it.totalPrice,
          selectedOptions: it.selectedOptions,
        })),
        destinationAddress: trackingData.shippingAddress?.display_name || null,
        trackingUrl:
          typeof window !== "undefined"
            ? `${window.location.origin}${window.location.pathname}?trackingNumber=${encodeURIComponent(
                trackingData.trackingNumber
              )}`
            : null,
      }
    : null;

  const handleWhatsAppReceiptShare = () => {
    if (!receiptPayload) return;
    const text = formatWhatsAppReceiptText(receiptPayload);
    const url = buildWhatsAppShareUrl(receiptPayload.storePhone, text);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-8">
      {/* Hero Header & Search Section */}
      <section className="text-center space-y-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="space-y-2"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-500/10 dark:bg-indigo-400/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-xs backdrop-blur-xs">
            <TruckIcon className="w-4 h-4" />
            <span>{storeName ? `${storeName} Tracking` : "Live Shipment Radar"}</span>
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white">
            Track Your Order
          </h1>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            {subtitle || "Instant live telemetry, rider assignments, escrow status, and estimated arrival time."}
          </p>
        </motion.div>

        {/* Input Bar */}
        <form onSubmit={handleSubmit} className="mt-6 max-w-lg mx-auto">
          <div className="relative flex items-center rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800/80 shadow-lg shadow-indigo-500/5 focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-transparent transition-all backdrop-blur-md">
            <div className="pl-4 text-slate-400">
              <MagnifyingGlassIcon className="w-5 h-5" />
            </div>

            <input
              type="text"
              placeholder="Enter your tracking or order number"
              value={inputQuery}
              onChange={(e) => {
                setInputQuery(e.target.value);
                if (error) setError(null);
              }}
              className="w-full py-3.5 px-3 text-xs sm:text-sm bg-transparent text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            />

            {inputQuery && (
              <button
                type="button"
                onClick={() => setInputQuery("")}
                className="p-1.5 mr-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
              >
                <XMarkIcon className="w-4 h-4" />
              </button>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="mr-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-md shadow-indigo-600/30 disabled:opacity-50 flex items-center gap-1.5 shrink-0"
            >
              {isLoading ? (
                <>
                  <ArrowPathIcon className="w-4 h-4 animate-spin" />
                  <span>Tracking...</span>
                </>
              ) : (
                "Search"
              )}
            </button>
          </div>

          {/* Recent Searches Pills */}
          {recentSearches.length > 0 && !trackingData && !multipleOrders && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3 text-xs">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Recent:</span>
              {recentSearches.map((rec) => (
                <button
                  key={rec}
                  type="button"
                  onClick={() => {
                    setInputQuery(rec);
                    performSearch(rec);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800/80 font-mono text-[11px] transition backdrop-blur-xs"
                >
                  {rec}
                </button>
              ))}
              <button
                type="button"
                onClick={clearRecentSearches}
                className="text-[10px] text-slate-400 hover:text-rose-500 underline ml-1"
              >
                Clear
              </button>
            </div>
          )}
        </form>

        {/* Error Callout */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="max-w-lg mx-auto mt-4 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2 justify-center font-medium"
            >
              <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Multiple Search Options Found */}
      <AnimatePresence>
        {multipleOrders && multipleOrders.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Orders Found ({multipleOrders.length})
              </h3>
              <span className="text-[11px] text-slate-500">Tap to inspect tracking details</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {multipleOrders.map((ord) => (
                <div
                  key={ord.id}
                  onClick={() => performSearch(ord.trackingNumber || ord.id)}
                  className="p-4 rounded-2xl bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 dark:hover:border-indigo-500 shadow-xs hover:shadow-md cursor-pointer transition-all flex items-center justify-between gap-4 backdrop-blur-md"
                >
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      {ord.storeName}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">#{ord.trackingNumber}</h4>
                    <p className="text-xs text-slate-500">
                      {new Date(ord.createdAt).toLocaleDateString()} • {ord.itemCount} items
                    </p>
                  </div>

                  <div className="text-right space-y-1">
                    <p className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                      KES {ord.total.toLocaleString()}
                    </p>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        ord.paymentStatus === "COMPLETED"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {ord.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Order Details View */}
      <AnimatePresence mode="wait">
        {trackingData && (
          <motion.div
            key={trackingData.trackingNumber}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            {/* Top Status Header */}
            <div className="p-5 sm:p-6 rounded-3xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-xl shadow-slate-950/5 backdrop-blur-md space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                      {trackingData.restaurant ? "Your order" : "Live Telemetry"}
                    </span>
                    {isRefreshing && (
                      <span className="text-[11px] text-indigo-500 flex items-center gap-1 animate-pulse font-medium">
                        <ArrowPathIcon className="w-3 h-3 animate-spin" /> Syncing...
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                      #{trackingData.trackingNumber}
                    </h2>
                    <button
                      onClick={handleCopy}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                      title="Copy Tracking Number"
                    >
                      <DocumentDuplicateIcon className="w-4 h-4" />
                    </button>
                    {copied && <span className="text-[10px] font-bold text-emerald-500">Copied!</span>}
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-1">
                    <span className="inline-flex items-center gap-1">
                      <BuildingStorefrontIcon className="w-3.5 h-3.5 text-slate-400" />
                      <strong className="text-slate-800 dark:text-slate-200">{trackingData.store.name}</strong>
                    </span>
                    {trackingData.estimatedDelivery && (
                      <>
                        <span>•</span>
                        <span>ETA: {trackingData.estimatedDelivery}</span>
                      </>
                    )}
                  </p>
                </div>

                {/* Status Badges & Quick Action Controls */}
                <div className="flex items-center justify-between sm:justify-end gap-2 border-t sm:border-t-0 border-slate-100 dark:border-slate-800/80 pt-3 sm:pt-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider ${
                        isPaid
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                          : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                      }`}
                    >
                      {isPaid ? "Payment Secured" : "Payment Awaiting"}
                    </span>

                    <span className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/50">
                      {trackingData.deliveryStatus}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      onClick={() => setIsReceiptOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 font-bold text-xs transition"
                      title="View & Download Commercial Receipt"
                    >
                      <DocumentTextIcon className="w-4 h-4" />
                      <span>Receipt</span>
                    </button>
                    <button
                      onClick={handleWhatsAppReceiptShare}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 font-bold text-xs transition"
                      title="Send Receipt & Order Summary via WhatsApp"
                    >
                      <ChatBubbleLeftRightIcon className="w-4 h-4" />
                      <span className="hidden sm:inline">WhatsApp</span>
                    </button>
                    <button
                      onClick={handleShare}
                      className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                      title="Share Tracking"
                    >
                      <ShareIcon className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => window.print()}
                      className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                      title="Print Tracking"
                    >
                      <PrinterIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Prominent Payment Completion or Incomplete Notice Banner */}
            {isPaid ? (
              <div className="p-3.5 sm:p-4 rounded-2xl border bg-emerald-500/10 border-emerald-500/25 text-emerald-950 dark:text-emerald-300 flex items-center justify-between gap-3 backdrop-blur-xs">
                <div className="flex items-center gap-2.5">
                  <CheckCircleIcon className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div className="text-xs">
                    <p className="font-bold">Payment Verified & Settled</p>
                    <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                      Settled via {trackingData.paymentMethod || trackingData.paymentOption || "Gateway"}. Commercial receipt ready.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsReceiptOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider shrink-0 transition shadow-xs"
                >
                  Get Receipt
                </button>
              </div>
            ) : isFailedPayment ? (
              <div className="space-y-4">
                <PaymentRecoveryWidget
                  orderId={trackingData.orderId}
                  trackingNumber={trackingData.trackingNumber}
                  initialPaymentStatus={
                    statusParam === "cancel"
                      ? "CANCELLED"
                      : trackingData.paymentStatus || "FAILED"
                  }
                  totalAmount={trackingData.pricing.total}
                  currency={trackingData.pricing.currency || "KES"}
                  customerPhone={trackingData.customer?.phone || ""}
                  customerEmail={trackingData.customer?.email || ""}
                  storeSlug={storeSlug || trackingData.store?.slug}
                  storeName={trackingData.store?.name || storeName}
                  onPaymentSuccess={() => {
                    performSearch(trackingData.trackingNumber, true);
                  }}
                />
                <div className="flex justify-end">
                  <button
                    onClick={() => setIsReceiptOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold text-xs uppercase tracking-wider transition shadow-xs"
                  >
                    View Order Details / Proforma
                  </button>
                </div>
              </div>
            ) : isCODPayment ? (
              <div className="p-3.5 sm:p-4 rounded-2xl border bg-amber-500/10 border-amber-500/30 text-amber-950 dark:text-amber-300 flex items-center justify-between gap-3 backdrop-blur-xs">
                <div className="flex items-center gap-2.5">
                  <ClockIcon className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="text-xs">
                    <p className="font-black uppercase tracking-wide">Cash on Delivery (Payment Pending)</p>
                    <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                      Amount to be collected upon arrival: <strong className="text-slate-900 dark:text-white">KES {trackingData.pricing.total.toLocaleString()}</strong>. Please prepare exact payment for your courier rider.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => setIsReceiptOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs uppercase tracking-wider transition shadow-xs"
                  >
                    Receipt
                  </button>
                  <button
                    onClick={handleWhatsAppReceiptShare}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider transition shadow-xs hidden sm:inline-flex"
                  >
                    Send to WA
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3.5 sm:p-4 rounded-2xl border bg-amber-500/10 border-amber-500/30 text-amber-950 dark:text-amber-300 flex items-center justify-between gap-3 backdrop-blur-xs">
                <div className="flex items-center gap-2.5">
                  <ArrowPathIcon className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400 animate-spin" />
                  <div className="text-xs">
                    <p className="font-black uppercase tracking-wide">Awaiting Payment Confirmation</p>
                    <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                      Waiting for M-Pesa PIN prompt or gateway verification for KES {trackingData.pricing.total.toLocaleString()}. Receipt reflects pending status.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsReceiptOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs uppercase tracking-wider shrink-0 transition shadow-xs"
                >
                  Receipt
                </button>
              </div>
            )}

            {/* Escrow Banner Notification */}
            {trackingData.escrow && (
              <div
                className={`p-4 rounded-2xl border ${
                  trackingData.escrow.paymentType === "GHUBA_ESCROW"
                    ? "bg-emerald-500/5 border-emerald-500/25 text-emerald-900 dark:text-emerald-300"
                    : trackingData.escrow.paymentType === "CASH_ON_PICKUP"
                    ? "bg-amber-500/5 border-amber-500/25 text-amber-900 dark:text-amber-300"
                    : "bg-indigo-500/5 border-indigo-500/25 text-indigo-900 dark:text-indigo-300"
                } flex items-start gap-3 backdrop-blur-xs`}
              >
                <ShieldCheckIcon className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <div className="text-xs space-y-1">
                  <div className="flex items-center gap-2">
                    <strong className="text-xs font-bold uppercase tracking-wider">
                      {trackingData.escrow.paymentType === "GHUBA_ESCROW"
                        ? "Ghuba Escrow Protection Active"
                        : trackingData.escrow.paymentType === "CASH_ON_PICKUP"
                        ? "Cash On Pickup"
                        : "Cash On Delivery"}
                    </strong>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-white/60 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/50">
                      {trackingData.escrow.escrowStatus}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {trackingData.escrow.paymentType === "GHUBA_ESCROW"
                      ? `Prepaid payment of KES ${trackingData.escrow.escrowAmount.toLocaleString()} is held in Ghuba Escrow. Funds release to merchant upon confirmed dropoff.`
                      : `Payment collection is configured for local handoff.`}
                  </p>
                </div>
              </div>
            )}

            {/* Handover Security PIN Card (Presented to customer to give to rider) */}
            {trackingData.handoverOtp && trackingData.restaurant?.stage !== "COMPLETED" && trackingData.deliveryStatus !== "DELIVERED" && trackingData.deliveryStatus !== "COMPLETED" && (
              <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-indigo-900/90 via-indigo-950 to-slate-900 border border-indigo-500/40 text-white shadow-xl shadow-indigo-950/30 backdrop-blur-md space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      <ShieldCheckIcon className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Delivery Handover Protection</span>
                    </div>
                    <h3 className="text-base font-bold text-white">Your Delivery Handover PIN</h3>
                    <p className="text-xs text-slate-300 max-w-md">
                      {trackingData.restaurant ? "Give this code to the rider when your food arrives." : "Share this 4-digit security code with your courier upon arrival to confirm package receipt and release escrow."}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 self-start sm:self-center bg-black/40 border border-indigo-500/30 px-5 py-3 rounded-2xl shadow-inner">
                    <span className="font-mono text-2xl sm:text-3xl font-black tracking-widest text-emerald-400">
                      {trackingData.handoverOtp}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {trackingData.isOwner === false && (
              <p className="px-1 text-xs text-slate-500 dark:text-slate-400">
                Contact details, the full address and the handover code are hidden. Sign in with the account that placed the order to see them. The code is also in the message sent when your order left the store.
              </p>
            )}

            {/* Delivery Stepper Roadmap */}
            <div className="p-6 sm:p-8 rounded-3xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-sm backdrop-blur-md space-y-6">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Order Milestones</h3>

              <div className="grid grid-cols-1 md:grid-cols-5 gap-6 md:gap-4 relative">
                {trackingData.steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="flex md:flex-col items-start md:items-center text-left md:text-center gap-3.5 md:gap-2 relative"
                  >
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-all ${
                        step.completed
                          ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/30"
                          : step.current
                          ? "bg-amber-500 text-white ring-4 ring-amber-500/20 animate-pulse"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                      }`}
                    >
                      {step.completed ? (
                        <CheckCircleIcon className="w-5 h-5" />
                      ) : step.current ? (
                        <ClockIcon className="w-5 h-5 animate-spin" />
                      ) : (
                        <span className="text-xs font-bold">{idx + 1}</span>
                      )}
                    </div>

                    <div className="space-y-0.5">
                      <p
                        className={`text-xs font-bold ${
                          step.completed || step.current ? "text-slate-900 dark:text-white" : "text-slate-400"
                        }`}
                      >
                        {step.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                        {step.description}
                      </p>
                      {step.date && (
                        <p className="text-[10px] text-indigo-500 font-mono font-medium">
                          {new Date(step.date).toLocaleDateString([], { month: "short", day: "numeric" })}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Courier Rider Card */}
            {trackingData.rider && (
              <div className="p-6 rounded-3xl bg-slate-900 text-white border border-slate-800 shadow-xl space-y-4 relative overflow-hidden">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center shrink-0">
                      <TruckIcon className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400">
                        Assigned Courier
                      </span>
                      <h4 className="text-base font-bold text-white flex items-center gap-2">
                        {trackingData.rider.name}
                        <span className="text-xs text-amber-400 font-semibold">★ {trackingData.rider.rating || 5.0}</span>
                      </h4>
                      <p className="text-xs text-slate-400">
                        {trackingData.rider.vehicle || "Motorbike"} •{" "}
                        <span className="font-mono text-slate-200">{trackingData.rider.plateNumber || "Pending"}</span>
                      </p>
                    </div>
                  </div>

                  {trackingData.rider.phone && (
                    <a
                      href={`tel:${trackingData.rider.phone}`}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30"
                    >
                      <PhoneIcon className="w-4 h-4" /> Call Rider
                    </a>
                  )}
                </div>

                {trackingData.coordinates?.dropoff && (
                  <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs flex items-center justify-between text-slate-300">
                    <div className="flex items-center gap-2 truncate pr-2">
                      <MapPinIcon className="w-4 h-4 text-rose-500 shrink-0" />
                      <span className="truncate">
                        {trackingData.coordinates.dropoff.address || trackingData.shippingAddress?.display_name || "Customer Destination"}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-indigo-400 shrink-0">GPS Connected</span>
                  </div>
                )}

                {/* Live Interactive Telematics Map */}
                {(trackingData.coordinates?.dropoff || trackingData.coordinates?.pickup || trackingData.coordinates?.rider) && (
                  <div className="pt-2">
                    <DeliveryRouteMap
                      pickupCoords={trackingData.coordinates?.pickup ? { lat: trackingData.coordinates.pickup.lat, lng: trackingData.coordinates.pickup.lng } : null}
                      dropoffCoords={trackingData.coordinates?.dropoff ? { lat: trackingData.coordinates.dropoff.lat, lng: trackingData.coordinates.dropoff.lng } : null}
                      riderCoords={trackingData.coordinates?.rider ? { lat: trackingData.coordinates.rider.lat, lng: trackingData.coordinates.rider.lng } : null}
                      pickupAddress={trackingData.coordinates?.pickup?.address || trackingData.store?.address || "Store Hub"}
                      dropoffAddress={trackingData.coordinates?.dropoff?.address || trackingData.shippingAddress?.display_name || "Destination"}
                      riderName={trackingData.rider.name}
                      isLive={Boolean(trackingData.coordinates?.rider)}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Items & Financial Details Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Items Card */}
              <div className="md:col-span-2 p-6 rounded-3xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-sm backdrop-blur-md space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <ShoppingBagIcon className="w-4 h-4" /> Order Summary ({trackingData.items.length})
                  </h3>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {trackingData.items.map((item) => (
                    <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-800 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                            <ShoppingBagIcon className="w-6 h-6" />
                          </div>
                        )}
                        <div>
                          <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                            {item.name}
                          </p>
                          {(() => {
                            const vMeta = extractSelectedVariantMeta(item.selectedOptions);
                            if (!vMeta.label && !vMeta.sku) return null;
                            return (
                              <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                                {vMeta.label}
                                {vMeta.sku ? ` • SKU: ${vMeta.sku}` : ""}
                              </p>
                            );
                          })()}
                          <p className="text-[11px] text-slate-500">
                            Qty: {item.quantity} × KES {item.price.toLocaleString()}
                          </p>
                        </div>
                      </div>
                      <p className="text-xs sm:text-sm font-bold font-mono text-slate-900 dark:text-white shrink-0">
                        KES {item.totalPrice.toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Destination & Pricing Breakdown */}
              <div className="space-y-6">
                <div className="p-6 rounded-3xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-sm backdrop-blur-md space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <MapPinIcon className="w-4 h-4" /> Destination
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                    {trackingData.shippingAddress?.display_name || "Store Direct Delivery"}
                  </p>
                  {trackingData.deliveryInstructions && (
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500">
                      <strong>Notes:</strong> {trackingData.deliveryInstructions}
                    </div>
                  )}
                  <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    Method: {trackingData.shippingMethod}
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-sm backdrop-blur-md space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <CreditCardIcon className="w-4 h-4" /> Pricing Breakdown
                  </h3>

                  <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="font-mono">KES {trackingData.pricing.subtotal.toLocaleString()}</span>
                    </div>

                    {trackingData.pricing.discount > 0 && (
                      <div className="flex justify-between text-emerald-600 font-medium">
                        <span>Discount</span>
                        <span className="font-mono">-KES {trackingData.pricing.discount.toLocaleString()}</span>
                      </div>
                    )}

                    <div className="flex justify-between">
                      <span>Delivery Fee</span>
                      <span className="font-mono">KES {trackingData.pricing.shipping.toLocaleString()}</span>
                    </div>

                    {trackingData.pricing.tax > 0 && (
                      <div className="flex justify-between">
                        <span>Tax</span>
                        <span className="font-mono">KES {trackingData.pricing.tax.toLocaleString()}</span>
                      </div>
                    )}

                    <div className="border-t border-slate-200 dark:border-slate-800 pt-2 mt-2 flex justify-between text-sm font-bold text-slate-900 dark:text-white">
                      <span>Total Amount</span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">
                        KES {trackingData.pricing.total.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Receipt & WhatsApp Dispatch Card */}
                <div className="p-5 rounded-3xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-sm backdrop-blur-md space-y-3">
                  <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                    <DocumentTextIcon className="w-4 h-4 text-indigo-500" />
                    <h3 className="text-xs font-bold uppercase tracking-wider">
                      Commercial Receipt
                    </h3>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Download or print an official itemized sales receipt, or send directly to WhatsApp.
                  </p>
                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsReceiptOpen(true)}
                      className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-xs"
                    >
                      <DocumentTextIcon className="w-4 h-4" />
                      <span>View & Download Receipt</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleWhatsAppReceiptShare}
                      className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-xs"
                    >
                      <ChatBubbleLeftRightIcon className="w-4 h-4" />
                      <span>Send Receipt via WhatsApp</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Commercial Receipt Modal */}
      {receiptPayload && (
        <OrderReceiptModal
          isOpen={isReceiptOpen}
          onClose={() => setIsReceiptOpen(false)}
          receiptData={receiptPayload}
        />
      )}
    </div>
  );
}