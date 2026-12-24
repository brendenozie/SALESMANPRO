"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  TruckIcon,
  PlusCircleIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  TrashIcon,
  MapPinIcon,
  PhotoIcon,
  XMarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
  GlobeAltIcon,
  WrenchScrewdriverIcon,
  SparklesIcon,
  BellAlertIcon,
  PrinterIcon,
} from "@heroicons/react/24/outline";

import AddToProductMarketModal from "@/components/AddToProductMarketModal";
import { getVehicleStage, readMileage } from "@/lib/automotive/vehicleStatus";
import { IStoreCategory, ILocation, MarketListingForm } from "@/types/typings";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface VehicleManagementClientProps {
  companyId: string;
}

type VehicleListing = MarketListingForm & {
  year?: number | null;
  mileage?: string | null;
  fuelType?: string | null;
  transmission?: string | null;
  fulfillmentStatus?: string | null;
  isAvailable?: boolean;
  showOnGhuba?: boolean;
  ghubaStatus?: string | null;
  reconCost?: number | null;
  inspectionVerified?: boolean | null;
  inspectionSummary?: string | null;
  createdAt?: string | null;
  stage?: string;
  isFeatured?: boolean;
};

const STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft (hidden)" },
  { value: "AVAILABLE", label: "On sale" },
  { value: "RESERVED", label: "Reserved" },
  { value: "UNDER_INSPECTION", label: "Under Inspection" },
  { value: "SOLD", label: "Sold" },
  { value: "ARCHIVED", label: "Archived" },
];

export default function VehicleManagementClient({ companyId }: VehicleManagementClientProps) {
  const params = useParams();
  const slug = String(params?.slug || companyId);
  const searchParams = useSearchParams();
  const initialSpecialFilter = searchParams?.get("filter") || "all";

  const [vehicles, setVehicles] = useState<VehicleListing[]>([]);
  const [marginSummary, setMarginSummary] = useState<{
    totalCostValuation: number;
    totalReconCost: number;
    projectedGrossProfit: number;
    averageMarginPct: number;
    ageingAlertCount: number;
  } | null>(null);
  const [reconVehicle, setReconVehicle] = useState<VehicleListing | null>(null);
  const [reconCostInput, setReconCostInput] = useState<number>(0);
  const [inspectionSummaryInput, setInspectionSummaryInput] = useState<string>("");
  const [createJobCardFlag, setCreateJobCardFlag] = useState<boolean>(false);
  const [publishAfterRecon, setPublishAfterRecon] = useState<boolean>(true);
  const [reconSubmitting, setReconSubmitting] = useState<boolean>(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [specSheetVehicle, setSpecSheetVehicle] = useState<VehicleListing | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const wait = setTimeout(() => { setQuery(searchTerm.trim()); setPage(1); }, 300);
    return () => clearTimeout(wait);
  }, [searchTerm]);
  const [filterStatus, setFilterStatus] = useState("All");
  const [filterType, setFilterType] = useState("All");
  const [specialFilter, setSpecialFilter] = useState(initialSpecialFilter);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [categories, setCategories] = useState<IStoreCategory[] | undefined>();
  const [locations, setLocations] = useState<ILocation[] | undefined>();

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleListing | null>(null);
  const [showAddToMarketProductModal, setShowAddToMarketProductModal] = useState(false);

  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch(`${apiBaseUrl}/admin/get-store-categories?companyId=${companyId}`, {
        credentials: "include",
      });
      if (!res.ok) return;
      const resJson = await res.json();
      const data = resJson.results || resJson.data?.results || [];
      const storeCategories = data.map((sc: any) => ({
        id: sc.id,
        companyId: sc.companyId,
        categoryId: sc.categoryId,
        displayName: sc.displayName,
        icon: sc.icon || sc.category?.icon,
        sortOrder: sc.sortOrder,
        visible: sc.visible,
        items: Array.isArray(sc.items)
          ? sc.items.map((sub: any) => ({
              id: sub.id,
              name: sub.name,
              slug: sub.slug,
              sortOrder: sub.sortOrder,
              visible: sub.visible,
            }))
          : Array.isArray(sc.category?.subcategories)
            ? sc.category.subcategories.map((sub: any) => ({
                id: sub._id?.$oid || sub.id,
                name: sub.name,
                slug: sub.slug,
                sortOrder: sub.sortOrder,
                visible: sub.visible,
              }))
            : [],
        allBrands: sc.allBrands || [],
        category: sc.category || {},
      }));
      setCategories(storeCategories);
    } catch {
      // Non-blocking
    }
  }, [companyId]);

  const fetchLocations = useCallback(async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/admin/locations`, { credentials: "include" });
      if (!response.ok) return;
      const data = await response.json();
      setLocations(data.data?.data || data.data || []);
    } catch {
      // Non-blocking
    }
  }, []);

  const fetchVehicles = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `${apiBaseUrl}/admin/my-market-place?companyId=${encodeURIComponent(companyId)}&page=${page}&limit=100&search=${encodeURIComponent(query)}&stage=${filterStatus === "All" ? "" : filterStatus}`,
        { credentials: "include" },
      );
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || errorData.error || `HTTP ${response.status}`);
      }
      const json = await response.json();
      const marketListings = (json.data?.results || []) as VehicleListing[];
      const meta = json.data?.meta;
      setVehicles(marketListings);
      setTotalPages(meta?.totalPages || 1);
      setTotalCount(meta?.total ?? marketListings.length);

      fetch(`${apiBaseUrl}/admin/automotive/margins`, { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((mJson) => {
          if (mJson?.data?.summary) {
            setMarginSummary(mJson.data.summary);
          }
        })
        .catch(() => {});
    } catch (err: any) {
      setError(err.message || "Failed to load vehicles.");
    } finally {
      setIsLoading(false);
    }
  }, [companyId, page, query, filterStatus]);

  useEffect(() => {
    fetchCategories();
    fetchLocations();
  }, [fetchCategories, fetchLocations]);

  useEffect(() => {
    fetchVehicles();
  }, [fetchVehicles]);

  const handleStatusChange = (vehicleId: string, targetStatus: string) => {
    if (targetStatus === "SOLD" && !window.confirm("Mark this vehicle as sold? Open offers and test drives for it will end, and those customers are told. If you know the buyer, complete the sale under Deals instead.")) return;
    return changeVehicle(vehicleId, { targetStatus });
  };

  const changeVehicle = async (vehicleId: string, change: { targetStatus?: string; isFeatured?: boolean; showOnGhuba?: boolean }) => {
    setStatusUpdatingId(vehicleId);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/automotive/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ listingId: vehicleId, ...change }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || "Failed to update vehicle status.");
      }
      await fetchVehicles();
    } catch (err: any) {
      setError(err.message || "Error updating vehicle status.");
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleSaveRecon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconVehicle) return;
    setReconSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/automotive/recon`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          listingId: reconVehicle.id,
          reconCost: Number(reconCostInput) || 0,
          inspectionVerified: publishAfterRecon,
          inspectionSummary: inspectionSummaryInput || null,
          publishNow: publishAfterRecon,
          createJobCard: createJobCardFlag,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || "Failed to update recon/inspection.");
      setActionMessage(json.message || "Recon & inspection updated.");
      setReconVehicle(null);
      await fetchVehicles();
    } catch (err: any) {
      setError(err.message || "Error saving recon details.");
    } finally {
      setReconSubmitting(false);
    }
  };

  const handleScheduleServiceReminder = async (vehicle: VehicleListing) => {
    setStatusUpdatingId(vehicle.id);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/automotive/service-reminder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          listingId: vehicle.id,
          dueDays: 90,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || "Failed to schedule service reminder.");
      setActionMessage(json.message || "90-day service reminder scheduled.");
    } catch (err: any) {
      setError(err.message || "Error scheduling reminder.");
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleDeleteVehicle = useCallback(async (vehicleId: string) => {
    try {
      const res = await fetch(`${apiBaseUrl}/admin/my-market-place/delete/${vehicleId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || errData.error || "Failed to delete vehicle.");
      }
      const done = await res.json().catch(() => ({}));
      if (done?.message) setActionMessage(done.message);
      fetchVehicles();
      setIsDeleteModalOpen(false);
      setSelectedVehicle(null);
    } catch (err: any) {
      setError(err.message || "Error deleting vehicle.");
      setIsDeleteModalOpen(false);
    }
  }, [fetchVehicles]);

  const getEffectiveStatus = (v: VehicleListing): string => v.stage || getVehicleStage(v as any);

  const getDaysInStock = (v: VehicleListing): number => {
    if (!v.createdAt) return 0;
    return Math.max(0, Math.floor((Date.now() - new Date(v.createdAt).getTime()) / (1000 * 60 * 60 * 24)));
  };

  const isListingIncomplete = (v: VehicleListing): boolean => {
    const hasImg = Array.isArray(v.images) && v.images.length > 0;
    const hasPrice = Number(v.finalPrice || v.sellingPrice || 0) > 0;
    const hasMakeModel = Boolean(v.make && v.model);
    return !hasImg || !hasPrice || !hasMakeModel;
  };

  const filteredVehicles = useMemo(() => {
    return vehicles.filter((v) => {
      const effStatus = getEffectiveStatus(v);
      const matchesType = filterType === "All" || v.type === filterType;

      const matchesSpecial =
        specialFilter === "all" ||
        (specialFilter === "ageing" && effStatus === "AVAILABLE" && getDaysInStock(v) > 30) ||
        (specialFilter === "incomplete" && isListingIncomplete(v));

      return matchesType && matchesSpecial;
    });
  }, [vehicles, filterType, specialFilter]);

  const uniqueTypes = useMemo(
    () => Array.from(new Set(vehicles.map((p) => p.type))).filter(Boolean) as string[],
    [vehicles],
  );

  const formatPrice = (price: number) =>
    new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency: "KES",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(price || 0);

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "AVAILABLE":
        return "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300";
      case "RESERVED":
        return "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300";
      case "UNDER_INSPECTION":
        return "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300";
      case "SOLD":
        return "bg-purple-100 text-purple-800 dark:bg-purple-500/15 dark:text-purple-300";
      case "ARCHIVED":
        return "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
      default:
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-screen transition-colors duration-300">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
              <span className="p-2.5 rounded-xl bg-orange-100 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400">
                <TruckIcon className="h-7 w-7" />
              </span>
              Vehicle Inventory & Listings
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Manage dealership stock ({totalCount} total), availability status, specs, and Ghuba Marketplace visibility.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href={`/admin/${slug}/ai-images`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <SparklesIcon className="h-4 w-4 text-purple-500" />
              AI Showroom Staging
            </Link>
            <Link
              href={`/admin/${slug}/ai-videos`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <SparklesIcon className="h-4 w-4 text-indigo-500" />
              AI Walkaround Video
            </Link>
            <button
              onClick={() => {
                setSelectedVehicle(null);
                setShowAddToMarketProductModal(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 shadow-sm transition-colors"
            >
              <PlusCircleIcon className="h-5 w-5" />
              Add Vehicle Listing
            </button>
          </div>
        </div>

        {/* Margin & Holding-Cost Summary */}
        {marginSummary && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-[11px] font-bold uppercase text-slate-400">Acquisition + Recon</p>
              <p className="text-lg font-extrabold mt-1">{formatPrice(marginSummary.totalCostValuation)}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-[11px] font-bold uppercase text-slate-400">Total Recon Cost</p>
              <p className="text-lg font-extrabold mt-1">{formatPrice(marginSummary.totalReconCost)}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-[11px] font-bold uppercase text-slate-400">Projected Gross Profit</p>
              <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {formatPrice(marginSummary.projectedGrossProfit)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-[11px] font-bold uppercase text-slate-400">Avg Gross Margin</p>
              <p className="text-lg font-extrabold mt-1">{marginSummary.averageMarginPct}%</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-[11px] font-bold uppercase text-slate-400">Ageing (&gt;45d) Alerts</p>
              <p className="text-lg font-extrabold text-amber-600 dark:text-amber-400 mt-1">
                {marginSummary.ageingAlertCount}
              </p>
            </div>
          </div>
        )}

        {actionMessage && (
          <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200 px-5 py-3 rounded-2xl flex items-center justify-between text-sm font-medium">
            <span>{actionMessage}</span>
            <button onClick={() => setActionMessage(null)} className="p-1 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-500/20">
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 px-5 py-4 rounded-2xl flex items-center justify-between">
            <span className="text-sm font-medium">{error}</span>
            <button onClick={() => setError(null)} className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-500/20">
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative lg:col-span-2">
              <MagnifyingGlassIcon className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search title, make, model, or location..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <select
              value={filterStatus}
              onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}
              className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="All">All Statuses</option>
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="All">All Body Types</option>
              {uniqueTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>

            <select
              value={specialFilter}
              onChange={(e) => setSpecialFilter(e.target.value)}
              className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="all">All Stock</option>
              <option value="ageing">Ageing (&gt;30 days)</option>
              <option value="incomplete">Incomplete Listings</option>
            </select>
          </div>

          {/* Loading */}
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16">
              <div className="animate-spin h-9 w-9 rounded-full border-4 border-orange-200 border-t-orange-600 mb-3" />
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Loading vehicle inventory...</p>
            </div>
          ) : filteredVehicles.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <TruckIcon className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">No vehicles found</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Try adjusting your filters or add a new vehicle listing.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Vehicle
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Specs
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Price
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Availability
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Shown on
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredVehicles.map((vehicle) => {
                    const effStatus = getEffectiveStatus(vehicle);
                    const days = getDaysInStock(vehicle);
                    const incomplete = isListingIncomplete(vehicle);
                    const firstImg =
                      Array.isArray(vehicle.images) && vehicle.images[0]
                        ? typeof vehicle.images[0] === "string"
                          ? vehicle.images[0]
                          : (vehicle.images[0] as any)?.url
                        : null;

                    return (
                      <tr key={vehicle.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            {firstImg ? (
                              <img
                                className="h-14 w-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700 flex-shrink-0"
                                src={firstImg}
                                alt={vehicle.name}
                              />
                            ) : (
                              <div className="h-14 w-14 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 flex-shrink-0">
                                <PhotoIcon className="h-6 w-6" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-white truncate max-w-[220px]">
                                {vehicle.name}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                                {vehicle.locationName && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPinIcon className="h-3.5 w-3.5" /> {vehicle.locationName}
                                  </span>
                                )}
                                {days > 0 && <span>• {days}d in stock</span>}
                              </div>
                              {days > 45 && effStatus === "AVAILABLE" && (
                                <span className="inline-flex items-center gap-1 mt-1 mr-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">
                                  Price-drop review ({days}d)
                                </span>
                              )}
                              {vehicle.inspectionVerified && (
                                <span className="inline-flex items-center gap-1 mt-1 mr-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                                  Inspected
                                </span>
                              )}
                              {incomplete && (
                                <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                                  <ExclamationTriangleIcon className="h-3 w-3" /> Incomplete specs/media
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {vehicle.make || "—"} {vehicle.model || ""} {vehicle.year ? `(${vehicle.year})` : ""}
                          </div>
                          <div>
                            {vehicle.type || vehicle.category || "Vehicle"}
                            {readMileage(vehicle.mileage) !== null ? ` • ${readMileage(vehicle.mileage)!.toLocaleString("en-US")} km` : ""}
                          </div>
                          {(vehicle.fuelType || vehicle.transmission) && (
                            <div className="text-slate-400 dark:text-slate-500">
                              {[vehicle.fuelType, vehicle.transmission].filter(Boolean).join(" • ")}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-extrabold text-slate-900 dark:text-white">
                            {formatPrice(Number(vehicle.finalPrice || vehicle.sellingPrice || 0))}
                          </div>
                          {(() => {
                            const sell = Number(vehicle.finalPrice || vehicle.sellingPrice || 0);
                            const cost = Number(vehicle.buyingPrice || 0) + Number(vehicle.reconCost || 0);
                            if (sell > 0 && cost > 0) {
                              const gp = sell - cost;
                              const pct = ((gp / sell) * 100).toFixed(1);
                              return (
                                <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                  GP: {formatPrice(gp)} ({pct}%)
                                </div>
                              );
                            }
                            return null;
                          })()}
                        </td>
                        <td className="px-4 py-3.5">
                          <select
                            aria-label={`Status for ${vehicle.name}`}
                            value={effStatus}
                            disabled={statusUpdatingId === vehicle.id}
                            onChange={(e) => handleStatusChange(vehicle.id, e.target.value)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border border-transparent focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer ${getStatusBadgeClass(effStatus)}`}
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="flex flex-col items-start gap-1.5">
                            {([["isFeatured", "Home page", Boolean(vehicle.isFeatured)], ["showOnGhuba", "Ghuba", vehicle.showOnGhuba !== false]] as const).map(([field, label, on]) => (
                              <button
                                key={field}
                                type="button"
                                aria-pressed={on}
                                disabled={statusUpdatingId === vehicle.id}
                                onClick={() => changeVehicle(vehicle.id, { [field]: !on })}
                                title={field === "isFeatured" ? "Feature this vehicle on your home page" : "List this vehicle on the Ghuba marketplace"}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${on ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"}`}
                              >
                                <GlobeAltIcon className="h-3.5 w-3.5" /> {label}: {on ? "yes" : "no"}
                              </button>
                            ))}
                            {vehicle.showOnGhuba !== false && vehicle.ghubaStatus && vehicle.ghubaStatus !== "APPROVED" && (
                              <span className="text-amber-700 dark:text-amber-300">Ghuba review: {vehicle.ghubaStatus.toLowerCase()}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => setSpecSheetVehicle(vehicle)}
                              className="p-2 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors"
                              title="Window Sticker / Spec Sheet PDF"
                            >
                              <PrinterIcon className="h-5 w-5" />
                            </button>
                            <button
                              onClick={() => {
                                setReconVehicle(vehicle);
                                setReconCostInput(Number(vehicle.reconCost || 0));
                                setInspectionSummaryInput(vehicle.inspectionSummary || "");
                                setPublishAfterRecon(effStatus === "UNDER_INSPECTION");
                                setCreateJobCardFlag(false);
                              }}
                              className="p-2 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors"
                              title="Pre-Sale Inspection & Recon"
                            >
                              <WrenchScrewdriverIcon className="h-5 w-5" />
                            </button>
                            {effStatus === "SOLD" && (
                              <button
                                onClick={() => handleScheduleServiceReminder(vehicle)}
                                disabled={statusUpdatingId === vehicle.id}
                                className="p-2 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors"
                                title="Schedule 90-Day Service Reminder"
                              >
                                <BellAlertIcon className="h-5 w-5" />
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setSelectedVehicle(vehicle);
                                setShowAddToMarketProductModal(true);
                              }}
                              className="p-2 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors"
                              title="Edit vehicle"
                            >
                              <PencilSquareIcon className="h-5 w-5" />
                            </button>
                            <button
                              onClick={() => {
                                setSelectedVehicle(vehicle);
                                setIsDeleteModalOpen(true);
                              }}
                              className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                              title="Delete vehicle"
                            >
                              <TrashIcon className="h-5 w-5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Page {page} of {totalPages} ({totalCount} vehicles)
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ChevronLeftIcon className="h-4 w-4" /> Prev
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Next <ChevronRightIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      {showAddToMarketProductModal && (
        <AddToProductMarketModal
          showRequestProductModal={showAddToMarketProductModal}
          setShowRequestProductModal={setShowAddToMarketProductModal}
          categories={categories ?? []}
          companyId={companyId?.toString() || ""}
          locations={locations ?? []}
          marketListItem={selectedVehicle}
          refreshInventory={fetchVehicles}
        />
      )}

      {/* Branded Window Sticker / Spec Sheet PDF Modal */}
      {specSheetVehicle && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 rounded-2xl shadow-2xl max-w-lg w-full space-y-5">
            <div className="flex justify-between items-start border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300 mb-1">
                  Dealership Window Sticker &amp; Spec Sheet
                </span>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {specSheetVehicle.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {specSheetVehicle.make || "—"} {specSheetVehicle.model || ""} {specSheetVehicle.year ? `• ${specSheetVehicle.year}` : ""}
                </p>
              </div>
              <button
                onClick={() => setSpecSheetVehicle(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">Showroom Price</span>
              <span className="text-2xl font-black text-orange-600 dark:text-orange-400">
                {formatPrice(Number(specSheetVehicle.finalPrice || specSheetVehicle.sellingPrice || 0))}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                ["Body Type", specSheetVehicle.type || specSheetVehicle.category || "—"],
                ["Mileage", specSheetVehicle.mileage ? `${specSheetVehicle.mileage} km` : "—"],
                ["Fuel Type", specSheetVehicle.fuelType || "—"],
                ["Transmission", specSheetVehicle.transmission || "—"],
                ["VIN / Plate", (specSheetVehicle as any).vin || "—"],
                ["Inspection", specSheetVehicle.inspectionVerified ? "Verified" : "Standard"],
              ].map(([k, v]) => (
                <div key={String(k)} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                  <div className="text-[10px] font-bold uppercase text-slate-400">{k}</div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">{v}</div>
                </div>
              ))}
            </div>

            {specSheetVehicle.inspectionSummary && (
              <div className="text-xs text-slate-600 dark:text-slate-300 bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 p-3 rounded-xl">
                <span className="font-bold block mb-0.5">Inspection Notes:</span>
                {specSheetVehicle.inspectionSummary}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const summary = `${specSheetVehicle.name}\nPrice: ${formatPrice(Number(specSheetVehicle.finalPrice || specSheetVehicle.sellingPrice || 0))}\nMake/Model: ${specSheetVehicle.make || ""} ${specSheetVehicle.model || ""} ${specSheetVehicle.year || ""}\nFuel: ${specSheetVehicle.fuelType || "N/A"} | Transmission: ${specSheetVehicle.transmission || "N/A"}\nMileage: ${specSheetVehicle.mileage || "N/A"} km`;
                  navigator.clipboard?.writeText(summary).catch(() => {});
                  setActionMessage("Spec sheet copied for WhatsApp sharing.");
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Copy for WhatsApp
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <PrinterIcon className="h-4 w-4" />
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recon & Pre-Sale Inspection Modal */}
      {reconVehicle && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-2xl max-w-md w-full space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <WrenchScrewdriverIcon className="h-5 w-5 text-amber-500" />
                Pre-Sale Inspection &amp; Recon
              </h3>
              <button
                onClick={() => setReconVehicle(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Vehicle: <span className="font-semibold text-slate-800 dark:text-slate-200">{reconVehicle.name}</span>
            </p>
            <form onSubmit={handleSaveRecon} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Recon / Repair Cost
                </label>
                <input
                  type="number"
                  min="0"
                  value={reconCostInput}
                  onChange={(e) => setReconCostInput(parseFloat(e.target.value) || 0)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Inspection Summary
                </label>
                <textarea
                  rows={3}
                  placeholder="Engine, suspension, brakes, paintwork, tyres..."
                  value={inspectionSummaryInput}
                  onChange={(e) => setInspectionSummaryInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={createJobCardFlag}
                  onChange={(e) => setCreateJobCardFlag(e.target.checked)}
                />
                Create Service Bay Job Card (AUTOMOTIVE_REPAIR)
              </label>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishAfterRecon}
                  onChange={(e) => setPublishAfterRecon(e.target.checked)}
                />
                Mark Inspection Verified &amp; Publish as ACTIVE
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReconVehicle(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reconSubmitting}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {reconSubmitting ? "Saving..." : "Save Inspection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && selectedVehicle && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-2xl max-w-md w-full">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Confirm Deletion</h3>
              <button
                onClick={() => {
                  setIsDeleteModalOpen(false);
                  setSelectedVehicle(null);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <XMarkIcon className="h-6 w-6" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
              Are you sure you want to permanently delete{" "}
              <span className="font-bold text-rose-600 dark:text-rose-400">"{selectedVehicle.name}"</span>? This action
              cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => {
                  setIsDeleteModalOpen(false);
                  setSelectedVehicle(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteVehicle(selectedVehicle.id)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold"
              >
                Delete Vehicle
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
