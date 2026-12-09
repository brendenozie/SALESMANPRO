"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import toast, { Toaster } from "react-hot-toast";
import {
  BuildingStorefrontIcon,
  CheckCircleIcon,
  XCircleIcon,
  MagnifyingGlassIcon,
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
  Cog6ToothIcon,
  ShieldCheckIcon,
  ArrowLeftIcon,
  GlobeAltIcon,
  ShoppingBagIcon,
  TagIcon,
  UserIcon,
} from "@heroicons/react/24/outline";

interface StoreItem {
  id: string;
  name: string;
  slug: string;
  domain?: string | null;
  category?: string | null;
  variant?: string | null;
  tagline?: string | null;
  description?: string | null;
  address?: string | null;
  contactEmail?: string;
  contactPhone?: string | null;
  showOnGhuba?: boolean | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    name?: string | null;
    email: string;
  } | null;
  _count?: {
    marketplaceListings: number;
    Product: number;
  };
}

interface Counts {
  total: number;
  approved: number;
  pending: number;
}

export default function SuperAdminStoresPage() {
  const [stores, setStores] = useState<StoreItem[]>([]);
  const [counts, setCounts] = useState<Counts>({ total: 0, approved: 0, pending: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "approved" | "pending">("all");
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchStores = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (filter !== "all") params.set("filter", filter);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/super-admin/stores/showcase?${params.toString()}`);
      const data = await res.json();

      if (data.success) {
        setStores(data.stores || []);
        if (data.counts) setCounts(data.counts);
      } else {
        toast.error(data.message || "Failed to load stores");
      }
    } catch (err: any) {
      toast.error(err.message || "Network error loading stores");
    } finally {
      setLoading(false);
    }
  }, [filter, search]);

  useEffect(() => {
    fetchStores();
  }, [fetchStores]);

  const handleToggleShowcase = async (store: StoreItem) => {
    const nextStatus = !store.showOnGhuba;
    setProcessingId(store.id);

    try {
      const res = await fetch("/api/super-admin/stores/showcase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: store.id,
          showOnGhuba: nextStatus,
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast.success(
          nextStatus
            ? `Approved "${store.name}" for Ghuba showcase`
            : `Revoked Ghuba showcase for "${store.name}"`
        );
        setStores((prev) =>
          prev.map((s) => (s.id === store.id ? { ...s, showOnGhuba: nextStatus } : s))
        );
        setCounts((prev) => ({
          ...prev,
          approved: nextStatus ? prev.approved + 1 : Math.max(0, prev.approved - 1),
          pending: nextStatus ? Math.max(0, prev.pending - 1) : prev.pending + 1,
        }));
      } else {
        toast.error(data.message || "Failed to update showcase status");
      }
    } catch (err: any) {
      toast.error(err.message || "An error occurred");
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50 font-sans transition-colors duration-200">
      <Toaster
        position="top-right"
        toastOptions={{
          className:
            "!bg-white !text-zinc-900 !border !border-zinc-200 dark:!bg-zinc-900 dark:!text-zinc-100 dark:!border-zinc-800 !text-xs !font-semibold !rounded-xl !shadow-md",
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-16 space-y-6 sm:space-y-8">
        {/* --- TOP HEADER & NAVIGATION --- */}
        <header className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2.5">
              <Link
                href="/dashboards"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-500 dark:text-zinc-400 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
              >
                <ArrowLeftIcon className="w-3.5 h-3.5" />
                <span>Back to Dashboards</span>
              </Link>

              <div className="flex items-start sm:items-center gap-3.5">
                <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-500/10 border border-orange-200/80 dark:border-orange-500/20 text-orange-600 dark:text-orange-400 shrink-0">
                  <BuildingStorefrontIcon className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                      Store Showcase Approvals
                    </h1>
                    <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
                      Ghuba Marketplace
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
                    Review and authorize merchant stores featured across{" "}
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                      ghuba.shop
                    </span>
                    .
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/dashboards"
                className="flex-1 sm:flex-initial justify-center inline-flex items-center px-4 py-2 text-xs font-bold rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 transition-colors"
              >
                My Stores Dashboard
              </Link>
              <button
                type="button"
                onClick={fetchStores}
                disabled={loading}
                className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white transition-colors disabled:opacity-60"
              >
                <ArrowPathIcon className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </header>

        {/* --- KPI SUMMARY STRIP --- */}
        <section
          aria-label="Showcase Summary Metrics"
          className="grid grid-cols-1 sm:grid-cols-3 gap-4"
        >
          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Total Merchant Stores
              </span>
              <span className="w-2 h-2 rounded-full bg-zinc-400" />
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 dark:text-white mt-2 tabular-nums">
              {counts.total}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Active businesses on SalesmanPro
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Showcased on Ghuba
              </span>
              <CheckCircleIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 dark:text-white mt-2 tabular-nums">
              {counts.approved}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Visible in directory & featured spotlight
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Pending / Unapproved
              </span>
              <XCircleIcon className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 dark:text-white mt-2 tabular-nums">
              {counts.pending}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Not currently listed on public showcase
            </p>
          </div>
        </section>

        {/* --- FILTER & SEARCH TOOLBAR --- */}
        <section
          aria-label="Filter and Search Stores"
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3.5"
        >
          <div className="grid grid-cols-3 sm:flex items-center gap-1.5 bg-zinc-100 dark:bg-zinc-800/80 p-1 rounded-xl border border-zinc-200/80 dark:border-zinc-700/80">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors text-center tabular-nums ${
                filter === "all"
                  ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white border border-zinc-200/80 dark:border-zinc-700"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              All ({counts.total})
            </button>
            <button
              type="button"
              onClick={() => setFilter("approved")}
              className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors text-center tabular-nums ${
                filter === "approved"
                  ? "bg-emerald-600 text-white"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              Showcased ({counts.approved})
            </button>
            <button
              type="button"
              onClick={() => setFilter("pending")}
              className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors text-center tabular-nums ${
                filter === "pending"
                  ? "bg-orange-600 text-white"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              Pending ({counts.pending})
            </button>
          </div>

          <div className="relative flex-1 md:max-w-sm">
            <MagnifyingGlassIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by store name, slug, or email..."
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-9 pr-16 py-2 text-xs sm:text-sm text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-orange-500 transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 px-1.5 py-0.5 rounded"
              >
                Clear
              </button>
            )}
          </div>
        </section>

        {/* --- STORES LIST --- */}
        {loading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="h-24 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 animate-pulse flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                  <div className="space-y-2">
                    <div className="h-4 w-44 bg-zinc-200 dark:bg-zinc-800 rounded" />
                    <div className="h-3 w-64 bg-zinc-100 dark:bg-zinc-800/70 rounded" />
                  </div>
                </div>
                <div className="hidden sm:flex gap-2">
                  <div className="h-9 w-28 bg-zinc-200 dark:bg-zinc-800 rounded-xl" />
                  <div className="h-9 w-28 bg-zinc-100 dark:bg-zinc-800/70 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : stores.length === 0 ? (
          <div className="py-16 px-6 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto">
              <BuildingStorefrontIcon className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
              No Matching Stores Found
            </h3>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
              {search
                ? `No merchant stores matched "${search}". Try clearing your search query.`
                : "There are no stores under this filter right now."}
            </p>
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="mt-2 inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
              >
                Reset Search
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {stores.map((store) => {
              const isApproved = Boolean(store.showOnGhuba);
              const isProcessing = processingId === store.id;

              return (
                <article
                  key={store.id}
                  className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col xl:flex-row xl:items-center justify-between gap-4"
                >
                  {/* Store Identity & Metadata */}
                  <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center overflow-hidden shrink-0">
                      {store.logoUrl ? (
                        <img
                          src={store.logoUrl}
                          alt={store.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-base font-extrabold text-orange-600 dark:text-orange-400">
                          {store.name?.charAt(0)?.toUpperCase() || "S"}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm sm:text-base font-extrabold text-zinc-900 dark:text-white truncate">
                          {store.name}
                        </h2>

                        {store.category && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-700">
                            <TagIcon className="w-3 h-3 text-zinc-400" />
                            <span>{store.category}</span>
                          </span>
                        )}

                        {store.domain && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200/80 dark:border-blue-500/20">
                            <GlobeAltIcon className="w-3 h-3" />
                            <span className="truncate max-w-[180px]">{store.domain}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                        <span>
                          Slug:{" "}
                          <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                            /{store.slug}
                          </strong>
                        </span>

                        {store.user && (
                          <span className="inline-flex items-center gap-1 truncate max-w-full">
                            <UserIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            <span className="truncate">
                              {store.user.name
                                ? `${store.user.name} (${store.user.email})`
                                : store.user.email}
                            </span>
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <ShoppingBagIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <span>{store._count?.marketplaceListings || 0} active listings</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Status Pill & Action Controls */}
                  <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0 pt-3 xl:pt-0 border-t xl:border-t-0 border-zinc-200 dark:border-zinc-800">
                    {/* Showcase Status Pill */}
                    <div
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                        isApproved
                          ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700"
                      }`}
                    >
                      {isApproved ? (
                        <>
                          <CheckCircleIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>Showcased</span>
                        </>
                      ) : (
                        <>
                          <XCircleIcon className="w-4 h-4 text-zinc-400 shrink-0" />
                          <span>Hidden</span>
                        </>
                      )}
                    </div>

                    {/* Approve / Revoke Action */}
                    <button
                      type="button"
                      onClick={() => handleToggleShowcase(store)}
                      disabled={isProcessing}
                      className={`flex-1 sm:flex-initial justify-center px-3.5 py-2 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 active:scale-[0.99] disabled:opacity-50 ${
                        isApproved
                          ? "bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30"
                          : "bg-emerald-600 hover:bg-emerald-500 text-white"
                      }`}
                    >
                      {isProcessing ? (
                        <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
                      ) : isApproved ? (
                        <XCircleIcon className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldCheckIcon className="w-3.5 h-3.5" />
                      )}
                      <span>{isApproved ? "Revoke" : "Approve"}</span>
                    </button>

                    {/* Manage Store Admin */}
                    <Link
                      href={`/admin/${store.slug}`}
                      className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200/80 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-bold transition-colors border border-zinc-200 dark:border-zinc-700"
                      title={`Manage ${store.name} Admin Dashboard`}
                    >
                      <Cog6ToothIcon className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                      <span>Admin</span>
                    </Link>

                    {/* Preview on Ghuba */}
                    <Link
                      href={`/ghuba/store/${store.slug}`}
                      target="_blank"
                      className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-bold transition-colors border border-zinc-200 dark:border-zinc-700"
                      title={`Preview ${store.name} on Ghuba`}
                    >
                      <span>Preview</span>
                      <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5 text-zinc-400" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}