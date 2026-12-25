"use client";

import React, { useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeftIcon, ArrowRightIcon, MapIcon, Squares2X2Icon, ScaleIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { MarketListingForm } from "@/types/typings";
import Link from "next/link";
import Image from "next/image";
import RealEstateCard from "@/components/site/layouts/RealEstateLayout/body/components/PropertyCard";
import PropertyMapView from "@/components/site/PropertyMapView";
import { useStoreContext } from "@/contexts/StoreContext";
import { countBedrooms, isRental } from "@/lib/properties/propertyStatus";

const customLoader = ({ src }: { src: string }) => {
  return src;
};

// Utility to check if a date is within the last 30 days
const isRecent = (dateStr: string | Date | undefined) => {
  if (!dateStr) return false;
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  return diffDays <= 30;
};

// Utility to stringify location from possible JSON structure
const stringifyLocation = (location: any): string | null => {
  if (!location) return null;
  if (typeof location === "string") return location;
  if (typeof location === "object") {
    const parts = [];
    if (location.city) parts.push(location.city);
    if (location.state) parts.push(location.state);
    if (location.country) parts.push(location.country);
    return parts.join(", ");
  }
  return null;
};

/* -------------------------
  Property Card (wired to MarketListingForm)
------------------------- */

const FILTERS: { key: string; label: string; options: [string, string][] }[] = [
  { key: "transaction", label: "Buy or rent", options: [["SALE", "For sale"], ["RENT", "For rent"]] },
  { key: "bedrooms", label: "Bedrooms", options: [["1", "1+"], ["2", "2+"], ["3", "3+"], ["4", "4+"], ["5", "5+"]] },
  { key: "bathrooms", label: "Bathrooms", options: [["1", "1+"], ["2", "2+"], ["3", "3+"], ["4", "4+"]] },
  { key: "amenity", label: "Amenity", options: [["private_parking", "Parking"], ["pool", "Pool"], ["gym", "Gym"], ["security", "Security"], ["backup_generator", "Backup generator"], ["elevator", "Elevator"], ["wifi", "Wi-Fi"]] },
  { key: "sort", label: "Sort", options: [["newest", "Newest first"], ["price-asc", "Price: low to high"], ["price-desc", "Price: high to low"]] },
];
const FIELD = "h-11 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 text-sm text-gray-900 dark:text-gray-100";

function PropertyFilters({ current, onChange }: { current: { get(key: string): string | null } | null; onChange: (key: string, value: string) => void }) {
  const [q, setQ] = useState(current?.get("q") || "");
  const [minArea, setMinArea] = useState(current?.get("minArea") || "");
  return (
    <div className="mb-8 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 text-left">
      <form onSubmit={(e) => { e.preventDefault(); onChange("q", q.trim()); }} className="col-span-2 lg:col-span-1">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => q.trim() !== (current?.get("q") || "") && onChange("q", q.trim())}
          placeholder="Keyword" aria-label="Search by keyword" className={`${FIELD} w-full`} />
      </form>
      {FILTERS.map(({ key, label, options }) => (
        <select key={key} aria-label={label} value={current?.get(key) || ""} onChange={(e) => onChange(key, e.target.value)} className={FIELD}>
          <option value="">{label}</option>
          {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      ))}
      <form onSubmit={(e) => { e.preventDefault(); onChange("minArea", minArea); }}>
        <input type="number" min={0} value={minArea} onChange={(e) => setMinArea(e.target.value)} onBlur={() => minArea !== (current?.get("minArea") || "") && onChange("minArea", minArea)}
          placeholder="Min sq ft" aria-label="Minimum size in square feet" className={`${FIELD} w-full`} />
      </form>
    </div>
  );
}

interface ListingsClientProps {
  initialListings: any[];
  totalCount: number;
  pageSize: number;
  currentPage: number;
  companyId: string;
  /** The Property Management theme shows the same page with its own card. */
  basePath?: "realestate" | "propertymanagement";
  Card?: React.ComponentType<any>;
}

export default function ListingsClient({
  initialListings,
  totalCount,
  pageSize,
  currentPage,
  companyId,
  basePath = "realestate",
  Card = RealEstateCard,
}: ListingsClientProps) {
  const router = useRouter();
  const routeParams = useParams();
  const slug = String(routeParams?.slug || "");
  const searchParams = useSearchParams();
  const currency = useStoreContext()?.storeFormData?.currency || "KES";
  const [viewMode, setViewMode] = useState<"grid" | "map">("grid");
  const [compareItems, setCompareItems] = useState<any[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  const toggleCompare = (item: any) => {
    setCompareItems((prev) => {
      const exists = prev.some((p) => p.id === item.id);
      if (exists) return prev.filter((p) => p.id !== item.id);
      if (prev.length >= 3) return prev;
      return [...prev, item];
    });
  };

  const totalPages = Math.ceil(totalCount / pageSize);

  const handlePageChange = (newPage: number) => {
    const params = new URLSearchParams(searchParams?.toString());
    params.set("page", newPage.toString());
    // Scroll to the listings section ID we defined in the server page
    router.push(`?${params.toString()}#listings-section`);
  };

  const setFilter = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams?.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    params.delete("page");
    router.push(`?${params.toString()}#listings-section`, { scroll: false });
  };
  const filters = <PropertyFilters current={searchParams} onChange={setFilter} />;

  if (initialListings.length === 0) {
    return (
      <div className="max-w-7xl mx-auto py-12 md:py-16 text-center px-4 sm:px-6">
        {filters}
        <h3 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100">
          No properties found
        </h3>
        <p className="text-sm md:text-base text-gray-500 dark:text-gray-400 mt-2">
          Try adjusting your filters to find what you're looking for.
        </p>
        <button
          onClick={() => router.push("?")}
          className="mt-6 px-6 py-2.5 text-sm md:text-base bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 transition"
        >
          Clear Filters
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-16">
      {/* Header section: Stacks on mobile, row on larger screens */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-6 md:mb-8 gap-3 sm:gap-0">
        <div>
          <h2 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">
            Properties
          </h2>
          <p className="text-sm md:text-base text-gray-500 dark:text-gray-400 mt-1">
            {totalCount} {totalCount === 1 ? "property" : "properties"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              viewMode === "grid"
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700"
            }`}
          >
            <Squares2X2Icon className="w-4 h-4" /> Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode("map")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              viewMode === "map"
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700"
            }`}
          >
            <MapIcon className="w-4 h-4" /> Map View
          </button>
        </div>
      </div>

      {filters}

      {viewMode === "map" ? (
        <div className="mb-12">
          <PropertyMapView listings={initialListings} basePath={basePath} slug={slug} />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8 mb-12 md:mb-16">
          {initialListings.map((listing: any, index: number) => {
            const isSelected = compareItems.some((c) => c.id === listing.id);
            return (
              <div key={`${listing.id}-${index}`} className="relative flex flex-col">
                <Card item={listing} companyId={companyId} />
                <button
                  type="button"
                  onClick={() => toggleCompare(listing)}
                  className={`mt-2 self-end inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border transition ${
                    isSelected
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-400"
                  }`}
                >
                  <ScaleIcon className="w-3.5 h-3.5" />
                  {isSelected ? "Added to Compare" : "Compare"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {compareItems.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-4 border border-slate-700">
          <span className="text-xs font-bold">
            {compareItems.length} {compareItems.length === 1 ? "property" : "properties"} selected (max 3)
          </span>
          <button
            type="button"
            disabled={compareItems.length < 2}
            onClick={() => setShowCompareModal(true)}
            className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-xs font-bold"
          >
            Compare Side-by-Side
          </button>
          <button
            type="button"
            onClick={() => setCompareItems([])}
            className="text-xs text-slate-400 hover:text-white"
          >
            Clear
          </button>
        </div>
      )}

      {showCompareModal && compareItems.length >= 2 && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full p-6 max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <ScaleIcon className="w-5 h-5 text-indigo-600" /> Side-by-Side Property Comparison
              </h3>
              <button type="button" onClick={() => setShowCompareModal(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b dark:border-slate-800">
                    <th className="p-3 text-xs uppercase text-slate-500">Attribute</th>
                    {compareItems.map((item) => (
                      <th key={item.id} className="p-3 font-bold text-slate-900 dark:text-white">
                        {item.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y dark:divide-slate-800 text-xs">
                  <tr>
                    <td className="p-3 font-bold text-slate-500">Price</td>
                    {compareItems.map((item) => (
                      <td key={item.id} className="p-3 font-black text-indigo-600">
                        {currency} {Number(item.finalPrice ?? item.sellingPrice ?? 0).toLocaleString()}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-slate-500">Transaction</td>
                    {compareItems.map((item) => (
                      <td key={item.id} className="p-3">{isRental(item) ? "For rent" : "For sale"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-slate-500">Location</td>
                    {compareItems.map((item) => (
                      <td key={item.id} className="p-3">{item.locationName || stringifyLocation(item.location) || "N/A"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-slate-500">Area / Size</td>
                    {compareItems.map((item) => (
                      <td key={item.id} className="p-3">{item.area || "N/A"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-slate-500">Bedrooms</td>
                    {compareItems.map((item) => (
                      <td key={item.id} className="p-3">{countBedrooms(item.bedrooms) ?? "N/A"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-slate-500">Bathrooms</td>
                    {compareItems.map((item) => (
                      <td key={item.id} className="p-3">{item.bathrooms || "N/A"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-slate-500">Amenities</td>
                    {compareItems.map((item) => (
                      <td key={item.id} className="p-3">
                        {Array.isArray(item.amenities) && item.amenities.length > 0 ? item.amenities.slice(0, 4).join(", ") : "N/A"}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-3 md:gap-4">
          <button
            onClick={() => handlePageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            className="p-2.5 md:p-3 rounded-full border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition"
            aria-label="Previous page"
          >
            <ArrowLeftIcon className="w-4 h-4 md:w-5 md:h-5 text-gray-600 dark:text-gray-300" />
          </button>

          <span className="text-sm md:text-base font-semibold text-gray-700 dark:text-gray-300">
            Page {currentPage} of {totalPages}
          </span>

          <button
            onClick={() => handlePageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
            className="p-2.5 md:p-3 rounded-full border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition"
            aria-label="Next page"
          >
            <ArrowRightIcon className="w-4 h-4 md:w-5 md:h-5 text-gray-600 dark:text-gray-300" />
          </button>
        </div>
      )}
    </div>
  );
}