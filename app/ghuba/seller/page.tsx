"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BuildingStorefrontIcon,
  PlusIcon,
  SparklesIcon,
  ArrowTopRightOnSquareIcon,
  ExclamationTriangleIcon,
  ShieldCheckIcon,
  CheckBadgeIcon,
  TrashIcon,
  EyeIcon,
  ArrowRightIcon,
  CubeIcon,
  ChevronRightIcon,
  PencilSquareIcon,
  ReceiptPercentIcon,
  ShoppingBagIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import GhubaQuickListingModal from "@/components/ghuba/seller/GhubaQuickListingModal";
import GhubaSellerOnboardingView from "@/components/ghuba/seller/GhubaSellerOnboardingView";
import GhubaCapacityUpgradeModal from "@/components/ghuba/seller/GhubaCapacityUpgradeModal";
import GhubaSellerPaymentsPanel from "@/components/ghuba/seller/GhubaSellerPaymentsPanel";

interface SellerStatus {
  authenticated: boolean;
  hasStore?: boolean;
  store?: {
    id: string;
    name: string;
    slug: string;
    category?: string;
    variant?: string;
    logoUrl?: string;
    address?: string;
    storeOrigin?: string;
  };
  user?: {
    id: string;
    name?: string;
    email?: string;
  };
  activeListingCount: number;
  limit: number;
  remainingSlots: number;
  baseSlots?: number;
  purchasedSlots?: number;
  subscriptionSlots?: number;
  usagePercent?: number;
  thresholdState: "normal" | "warning_8" | "warning_9" | "warning_80" | "limit_reached";
  isGrandfathered: boolean;
  isUnlimited?: boolean;
  canPublish?: boolean;
  planName?: string;
  purchases?: Array<{
    id: string;
    packageName?: string;
    slotsGranted: number;
    amountPaid: number;
    currency: string;
    reference: string;
    createdAt: string;
    receiptNumber?: string | null;
  }>;
}

interface ListingItem {
  id: string;
  productId?: string;
  name: string;
  description?: string;
  sellingPrice: number;
  quantity: number;
  images: string[];
  status: string;
  isAvailable: boolean;
  category?: string;
  createdAt: string;
}

export default function GhubaSellerHubPage() {
  const [status, setStatus] = useState<SellerStatus | null>(null);
  const [listings, setListings] = useState<ListingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCapacityModalOpen, setIsCapacityModalOpen] = useState(false);
  const [editingListing, setEditingListing] = useState<ListingItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    if (searchParams.get("capacity_success") === "true") {
      const slots = searchParams.get("slots") || "50";
      setSuccessBanner(`Payment Verified! +${slots} listing slots have been permanently added to your store.`);
      // Clear query params without full reload
      router.replace("/ghuba/seller");
    }
  }, [searchParams, router]);

  const fetchStatusAndListings = useCallback(async () => {
    try {
      const [statusRes, listingsRes] = await Promise.all([
        fetch("/api/ghuba/seller/status", { credentials: "include" }),
        fetch("/api/ghuba/seller/listings", { credentials: "include" }),
      ]);

      if (statusRes.ok) {
        const statusData = await statusRes.json().catch(() => null);
        if (statusData) setStatus(statusData);
      }

      if (listingsRes.ok) {
        const listingsData = await listingsRes.json().catch(() => null);
        setListings(listingsData?.listings || []);
      }
    } catch (err) {
      console.error("Failed to load seller status:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatusAndListings();
  }, [fetchStatusAndListings]);

  const handleDeleteListing = async (listingId: string) => {
    if (!confirm("Are you sure you want to remove this item? It will be unpublished from Ghuba and free up a listing slot.")) {
      return;
    }
    setDeletingId(listingId);
    try {
      const res = await fetch(`/api/ghuba/seller/listings/${listingId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await fetchStatusAndListings();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to delete listing");
      }
    } catch (err) {
      console.error("Delete error:", err);
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleAvailability = async (listing: ListingItem) => {
    try {
      const res = await fetch(`/api/ghuba/seller/listings/${listing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable: !listing.isAvailable }),
      });
      if (res.ok) {
        await fetchStatusAndListings();
      }
    } catch (err) {
      console.error("Toggle error:", err);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 space-y-4">
        <div className="w-12 h-12 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium text-zinc-500 animate-pulse">Loading Ghuba Seller Hub...</p>
      </div>
    );
  }

  // 1. Unauthenticated State
  if (!status || !status.authenticated) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center p-8 rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-6">
          <div className="w-16 h-16 rounded-3xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <BuildingStorefrontIcon className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-zinc-900 dark:text-white">
              Ghuba Merchant Portal
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Sign in to manage your marketplace items, track customer orders, and publish new products on Ghuba.
            </p>
          </div>
          <div className="space-y-3 pt-2">
            <button
              type="button"
              id="ghuba-seller-google-signin"
              onClick={() => signIn("google", { callbackUrl: "/ghuba/seller" })}
              className="w-full flex items-center justify-center gap-3 py-3.5 px-6 rounded-2xl bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-750 text-zinc-900 dark:text-white font-bold text-sm shadow-sm transition-all active:scale-[0.98]"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <span>Continue with Google</span>
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-zinc-200 dark:border-zinc-800" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="px-3 bg-white dark:bg-zinc-900 text-zinc-400">or sign in with email</span>
              </div>
            </div>

            <Link
              href="/signin?callbackUrl=/ghuba/seller"
              className="block w-full py-3 px-6 rounded-2xl bg-amber-500 hover:bg-amber-600 text-zinc-950 font-bold text-sm shadow-md transition-all active:scale-[0.98]"
            >
              Sign In with Password
            </Link>
            <Link
              href="/signup?callbackUrl=/ghuba/seller"
              className="block w-full py-3 px-6 rounded-2xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-semibold text-sm transition-colors border border-zinc-200 dark:border-zinc-700"
            >
              Create Free Seller Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 2. Authenticated but Needs Onboarding
  if (!status.hasStore || !status.store) {
    return (
      <GhubaSellerOnboardingView
        user={status.user!}
        onStoreCreated={() => fetchStatusAndListings()}
      />
    );
  }

  const {
    store,
    activeListingCount,
    limit,
    remainingSlots,
    thresholdState,
    isGrandfathered,
    purchasedSlots = 0,
    baseSlots = 10,
    isUnlimited = false,
    usagePercent = 0,
    purchases = [],
  } = status;

  const progressPercent = isUnlimited ? 0 : usagePercent || Math.min(100, Math.round((activeListingCount / limit) * 100));

  return (
    <div className="min-h-screen bg-zinc-50/60 dark:bg-zinc-950/40 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Payment Success Toast */}
        {successBanner && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-4 rounded-2xl bg-emerald-500 text-white shadow-lg flex items-center justify-between gap-3 text-sm font-bold"
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheckIcon className="w-6 h-6 shrink-0" />
              <span>{successBanner}</span>
            </div>
            <button
              onClick={() => setSuccessBanner(null)}
              className="p-1 rounded-lg hover:bg-emerald-600 transition-colors"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </motion.div>
        )}

        {/* Top Header Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 overflow-hidden flex items-center justify-center shrink-0">
              {store.logoUrl ? (
                <img src={store.logoUrl} alt={store.name} className="w-full h-full object-cover" />
              ) : (
                <BuildingStorefrontIcon className="w-8 h-8 text-amber-500" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
                  {store.name}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold uppercase tracking-wider">
                  Verified Merchant
                </span>
                {purchasedSlots > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-black uppercase tracking-wider border border-amber-500/30">
                    +{purchasedSlots} Slots Active
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 mt-0.5">
                {store.category || "General Retail"} • {store.address || "Nairobi, KE"} • Plan: {status.planName || "Ghuba Marketplace Free Tier"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/ghuba/store/${store.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-semibold transition-colors"
            >
              <EyeIcon className="w-4 h-4" />
              View Public Store
              <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5" />
            </Link>

            <button
              onClick={() => setIsCapacityModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold transition-all"
            >
              <CubeIcon className="w-4 h-4 text-amber-500" />
              Buy Capacity
            </button>

            <button
              onClick={() => {
                setEditingListing(null);
                setIsModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 text-zinc-950 text-sm font-bold shadow-md transition-all active:scale-95"
            >
              <PlusIcon className="w-4 h-4 stroke-[3]" />
              Add Marketplace Item
            </button>
          </div>
        </div>

        {/* Listing Capacity Meter & Upgrades */}
        <div className="p-6 rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                <CubeIcon className="w-5 h-5 text-amber-500" />
                Ghuba Marketplace Listing Capacity
              </h2>
              <p className="text-xs text-zinc-500">
                {isUnlimited ? (
                  "Unlimited listings active on your subscribed business plan."
                ) : (
                  <>
                    Capacity allowance: <strong>{limit} slots</strong> ({baseSlots} base free
                    {purchasedSlots > 0 ? ` + ${purchasedSlots} purchased capacity` : ""})
                  </>
                )}
              </p>
            </div>
            <div className="text-right">
              <span className="text-2xl font-black text-zinc-900 dark:text-white">
                {activeListingCount}
              </span>
              <span className="text-sm text-zinc-500">
                {" "}
                / {isUnlimited ? "Unlimited" : `${limit} slots used`}
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          {!isUnlimited && (
            <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-3 rounded-full overflow-hidden p-0.5">
              <div
                className={`h-full rounded-full transition-all duration-500 ${activeListingCount >= limit
                    ? "bg-red-500"
                    : progressPercent >= 80
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                  }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}

          {/* 80% Capacity Notification */}
          {(thresholdState === "warning_8" || thresholdState === "warning_9" || thresholdState === "warning_80") && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-amber-800 dark:text-amber-300 font-medium">
                <SparklesIcon className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  <strong>Your shop is expanding fast!</strong> You are at {progressPercent}% capacity ({activeListingCount}/{limit} listings). Add 50 permanent slots to keep publishing smoothly.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setIsCapacityModalOpen(true)}
                  className="px-4 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-zinc-950 font-bold shadow-sm transition-all text-center"
                >
                  Buy 50 Slots (KES 1,500)
                </button>
              </div>
            </div>
          )}

          {/* 100% Capacity Reached Notification */}
          {thresholdState === "limit_reached" && (
            <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-red-800 dark:text-red-300 font-medium">
                <ExclamationTriangleIcon className="w-5 h-5 shrink-0 text-red-600 dark:text-red-400" />
                <span>
                  <strong>Listing Capacity Reached ({activeListingCount}/{limit} items).</strong> Purchase an additional 50 or 100 slots directly in Ghuba, or upgrade to SalesmanPro Starter for POS and a dedicated website.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setIsCapacityModalOpen(true)}
                  className="px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-zinc-950 font-bold shadow-md transition-all flex items-center gap-1.5"
                >
                  <CubeIcon className="w-4 h-4" />
                  <span>Buy More Slots</span>
                </button>
                <a
                  href={`/api/auth/handover?target=https://salesmanpro.store/admin/${store.slug}/`}
                  className="px-4 py-2 rounded-full bg-zinc-900 dark:bg-zinc-800 text-white font-bold hover:bg-zinc-800 transition-colors"
                >
                  Continue on SalesmanPro Web
                </a>
              </div>
            </div>
          )}

          {isGrandfathered && (
            <div className="p-3.5 rounded-2xl bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-400 flex items-center gap-2">
              <CheckBadgeIcon className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                <strong>Grandfathered Store:</strong> You currently have {activeListingCount} active listings. All your existing listings remain active and visible on Ghuba.
              </span>
            </div>
          )}
        </div>

        {/* Purchase History & Receipts (If any exist) */}
        {purchases && purchases.length > 0 && (
          <div className="p-6 rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
              <ReceiptPercentIcon className="w-5 h-5 text-amber-500" />
              Capacity Purchase History ({purchases.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 dark:bg-zinc-800/50 text-zinc-500 font-semibold border-b border-zinc-100 dark:border-zinc-800">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Package</th>
                    <th className="p-3">Slots Granted</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Receipt / Ref</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {purchases.map((p) => (
                    <tr key={p.id}>
                      <td className="p-3 text-zinc-500">
                        {new Date(p.createdAt).toLocaleDateString()}
                      </td>
                      <td className="p-3 font-bold text-zinc-900 dark:text-white">
                        {p.packageName || "Listing Capacity"}
                      </td>
                      <td className="p-3 text-emerald-600 font-bold">
                        +{p.slotsGranted} slots
                      </td>
                      <td className="p-3 font-semibold">
                        {p.currency} {p.amountPaid.toLocaleString()}
                      </td>
                      <td className="p-3 text-zinc-400 font-mono text-[11px]">
                        {p.receiptNumber || p.reference}
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 font-bold text-[10px]">
                          ACTIVE
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Store Payments & Disbursements */}
        <GhubaSellerPaymentsPanel />

        {/* Listings Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
              My Active Listings ({listings.length})
            </h2>
            <span className="text-xs text-zinc-500">
              {isUnlimited ? "Unlimited capacity" : `${remainingSlots} slots remaining`}
            </span>
          </div>

          {listings.length === 0 ? (
            <div className="p-12 text-center rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-4 shadow-sm">
              <div className="w-16 h-16 rounded-3xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                <CubeIcon className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                  No items listed yet
                </h3>
                <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                  Add your first product to start showing up on Ghuba feeds, category pages, and search results.
                </p>
              </div>
              <button
                onClick={() => {
                  setEditingListing(null);
                  setIsModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 text-zinc-950 font-bold text-sm shadow-md transition-all active:scale-95"
              >
                <PlusIcon className="w-4 h-4 stroke-[3]" />
                Add Your First Item
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {listings.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-sm flex flex-col justify-between group hover:border-amber-500/50 transition-colors"
                >
                  <div className="relative aspect-[4/3] bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    {item.images?.[0] ? (
                      <img
                        src={item.images[0]}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-400">
                        <CubeIcon className="w-10 h-10" />
                      </div>
                    )}
                    <div className="absolute top-2.5 left-2.5">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm ${item.isAvailable
                            ? "bg-emerald-500 text-white"
                            : "bg-zinc-700 text-zinc-200"
                          }`}
                      >
                        {item.isAvailable ? "Available" : "Hidden"}
                      </span>
                    </div>
                    <div className="absolute top-2.5 right-2.5 bg-black/60 backdrop-blur-sm text-white text-xs font-bold px-2.5 py-1 rounded-lg">
                      KES {item.sellingPrice.toLocaleString()}
                    </div>
                  </div>

                  <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-bold text-sm text-zinc-900 dark:text-white line-clamp-1">
                        {item.name}
                      </h3>
                      <p className="text-xs text-zinc-500 line-clamp-2 mt-1">
                        {item.description || "No description provided."}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs">
                      <span className="text-zinc-500">
                        Qty: <strong className="text-zinc-900 dark:text-white">{item.quantity}</strong>
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setEditingListing(item);
                            setIsModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
                          title="Edit Listing Details"
                        >
                          <PencilSquareIcon className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleToggleAvailability(item)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${item.isAvailable
                              ? "bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300"
                              : "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-200"
                            }`}
                        >
                          {item.isAvailable ? "Hide" : "Show"}
                        </button>
                        <button
                          onClick={() => handleDeleteListing(item.id)}
                          disabled={deletingId === item.id}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                          title="Delete Listing"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Milestone 5: Powered by SalesmanPro Card (aligned with Ghuba Flutter SalesmanProHandoff) */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 text-white p-8 sm:p-10 border border-zinc-800 shadow-2xl">
          <div className="relative z-10 max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-400 text-xs font-bold uppercase tracking-wider">
              <SparklesIcon className="w-4 h-4" />
              Powered by SalesmanPro
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Advanced ERP, Accounting, Website Builder &amp; POS
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Ghuba handles your marketplace listings, capacity slots, and orders. For full website customization (e.g. <code>{store.slug}.co.ke</code>), accounting, financial reports, staff permissions, multi-branch inventory, and counter POS, continue on SalesmanPro.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs text-zinc-300">
              <div className="flex items-center gap-2">
                <CheckBadgeIcon className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Full Website Customization &amp; Domain</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckBadgeIcon className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Accounting &amp; Financial Reports</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckBadgeIcon className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Counter POS &amp; Multi-Branch Inventory</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckBadgeIcon className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Staff Management &amp; Permissions</span>
              </div>
            </div>

            <div className="pt-4 flex flex-wrap items-center gap-3">
              <a
                href={`/api/auth/handover?target=https://salesmanpro.store/admin/${store.slug}/`}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm shadow-lg shadow-amber-500/20 transition-all active:scale-95"
              >
                Continue on SalesmanPro Web
                <ChevronRightIcon className="w-4 h-4 stroke-[3]" />
              </a>
              <a
                href="https://salesmanpro.store/signin"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white font-semibold text-sm transition-colors"
              >
                Sign In
              </a>
              <a
                href="https://salesmanpro.store/download-mobile/app-release.apk"
                download="SalesmanPro.apk"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-zinc-800/80 hover:bg-zinc-700 text-amber-300 border border-amber-500/30 font-semibold text-sm transition-colors"
              >
                Get App (.apk)
              </a>
            </div>
          </div>

          {/* Decorative Background Blob */}
          <div className="absolute -right-20 -bottom-20 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        </div>
      </div>

      {/* Quick Listing Modal */}
      <GhubaQuickListingModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingListing(null);
        }}
        onSuccess={() => fetchStatusAndListings()}
        editingListing={editingListing}
        companyId={store.id}
        storeCategory={store.category}
        currentActiveCount={activeListingCount}
        listingLimit={limit}
        onOpenCapacityUpgrade={() => setIsCapacityModalOpen(true)}
      />

      {/* Capacity Upgrade Modal */}
      <GhubaCapacityUpgradeModal
        isOpen={isCapacityModalOpen}
        onClose={() => setIsCapacityModalOpen(false)}
        onSuccess={() => fetchStatusAndListings()}
        storeSlug={store.slug}
        currentSlots={limit}
        activeCount={activeListingCount}
        purchasedSlots={purchasedSlots}
      />
    </div>
  );
}
