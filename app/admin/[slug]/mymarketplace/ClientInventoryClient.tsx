"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import toast, { Toaster } from "react-hot-toast";
import AddToProductMarketModal from "@/components/AddToProductMarketModal";
import QuickMarketplaceModal from "@/components/QuickMarketplaceModal";
import ProductListingLinkerModal from "@/components/marketplace/ProductListingLinkerModal";
import BulkImportWizard from "@/components/marketplace/BulkImportWizard";
import PromoteListingModal from "@/components/admin/PromoteListingModal";
import { IStoreCategory, MarketListingForm } from "@/types/typings";
import {
  BoltIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CubeTransparentIcon,
  EllipsisVerticalIcon,
  ExclamationTriangleIcon,
  FunnelIcon,
  GiftTopIcon,
  LinkIcon,
  ListBulletIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  PlusIcon,
  RocketLaunchIcon,
  ShoppingBagIcon,
  SparklesIcon,
  Squares2X2Icon,
  TableCellsIcon,
  TrashIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { CheckBadgeIcon } from "@heroicons/react/24/solid";

interface ClientProps {
  companyId: string;
  productsData: MarketListingForm[];
  categoriesData: IStoreCategory[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  slug: string;
  page: number;
  limit: number;
  searchParams?: { page?: string };
}

type QuickFilter = "ALL" | "OFFER" | "FEATURED" | "LOW_STOCK" | "UNLINKED";
type ViewMode = "GRID" | "LIST";

export default function ClientInventoryClient({
  pagination,
  companyId,
  categoriesData,
  productsData,
  slug,
}: ClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Modals & Drawers
  const [showQuickMarketModal, setShowQuickMarketModal] = useState(false);
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [showLinkerModal, setShowLinkerModal] = useState(false);
  const [selectedListingForLink, setSelectedListingForLink] = useState<any | null>(null);
  const [showAddToMarketModal, setShowAddToMarketModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<MarketListingForm | null>(null);
  const [promoteTargetListing, setPromoteTargetListing] = useState<MarketListingForm | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MarketListingForm | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Mobile FAB Speed Dial & Card Menus
  const [fabOpen, setFabOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Filters & Layout State
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("ALL");
  const [viewMode, setViewMode] = useState<ViewMode>("GRID");

  const { page, totalPages } = pagination;

  // Close open card dropdown on outside click
  useEffect(() => {
    const handleClickOutside = () => setOpenMenuId(null);
    if (openMenuId) {
      window.addEventListener("click", handleClickOutside);
      return () => window.removeEventListener("click", handleClickOutside);
    }
  }, [openMenuId]);

  const goToPage = (targetPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", targetPage.toString());
    router.push(`?${params.toString()}`);
  };

  const refreshInventory = () => {
    router.refresh();
  };

  const handleEditProductClick = (product: MarketListingForm) => {
    setSelectedProduct(product);
    setShowAddToMarketModal(true);
  };

  const confirmDeleteProduct = async () => {
    if (!deleteTarget?.id) return;
    setIsDeleting(true);
    const toastId = toast.loading("Deleting marketplace listing...");
    try {
      const res = await fetch(
        `/api/admin/post-market-list?id=${encodeURIComponent(deleteTarget.id)}&companyId=${encodeURIComponent(companyId)}`,
        {
          method: "DELETE",
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to delete listing");
      }
      toast.success(data.message || "Listing removed from marketplace", { id: toastId });
      setDeleteTarget(null);
      refreshInventory();
    } catch (err: any) {
      toast.error(err.message || "Delete failed", { id: toastId });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAddProductClick = () => {
    setSelectedProduct(null);
    setShowAddToMarketModal(true);
  };

  const handleAiMarketingClick = (product: MarketListingForm) => {
    const query = new URLSearchParams({
      productId: product.id || "",
      name: product.name,
      description: product.description || "",
      price: product.sellingPrice.toString(),
      image: product.images?.[0] || "",
      imageUrl: product.images?.[0] || "",
      category:
        (product.category as any)?.name ||
        (product.category as any)?.displayName ||
        product.category ||
        "",
      subcategory: product.subCategory?.name || "",
    }).toString();

    router.push(`/admin/${slug}/ai-studio?${query}`);
  };

  // Derived Metrics
  const stats = useMemo(() => {
    return {
      totalUnits: productsData.reduce((sum, p) => sum + (p.quantity || 0), 0),
      onOffer: productsData.filter((p) => p.isOnOffer).length,
      featured: productsData.filter((p) => p.isFeatured).length,
      lowStock: productsData.filter((p) => (p.quantity || 0) < 5).length,
      unlinked: productsData.filter((p) => !p.productId).length,
    };
  }, [productsData]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return productsData.filter((product) => {
      const matchesSearch =
        !searchTerm.trim() ||
        product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.description?.toLowerCase().includes(searchTerm.toLowerCase());

      const catName =
        (product.category as any)?.displayName ||
        (product.category as any)?.name ||
        product.category;
      const matchesCategory =
        selectedCategory === "ALL" || catName === selectedCategory;

      const matchesQuickFilter =
        quickFilter === "ALL" ||
        (quickFilter === "OFFER" && product.isOnOffer) ||
        (quickFilter === "FEATURED" && product.isFeatured) ||
        (quickFilter === "LOW_STOCK" && (product.quantity || 0) < 5) ||
        (quickFilter === "UNLINKED" && !product.productId);

      return matchesSearch && matchesCategory && matchesQuickFilter;
    });
  }, [productsData, searchTerm, selectedCategory, quickFilter]);

  // Smart Windowed Pagination Numbers
  const visiblePages = useMemo(() => {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
    if (page <= 3) return [1, 2, 3, 4, "...", totalPages];
    if (page >= totalPages - 2)
      return [1, "...", totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    return [1, "...", page - 1, page, page + 1, "...", totalPages];
  }, [page, totalPages]);

  const resetFilters = () => {
    setSearchTerm("");
    setSelectedCategory("ALL");
    setQuickFilter("ALL");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 pb-28 md:pb-16 transition-colors">
      <Toaster position="top-center" />

      {/* 1. TOP HEADER */}
      <header className="bg-white dark:bg-gray-900 border-b border-gray-200/80 dark:border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[11px] font-bold uppercase tracking-wider border border-blue-200/60 dark:border-blue-800/50">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
                  Storefront Catalog
                </span>
                <span className="text-xs text-gray-400 font-medium">
                  Page {page} of {totalPages || 1}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">
                Marketplace Listings
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1">
                Control public visibility, pricing, promotions, and inventory links.
              </p>
            </div>

            {/* Desktop Action Bar (Hidden on mobile in favor of clean mobile header + FAB) */}
            <div className="hidden sm:flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => setShowQuickMarketModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm shadow-blue-500/20 transition-all active:scale-95"
              >
                <BoltIcon className="w-4 h-4 text-amber-300" />
                Quick Add
              </button>

              <button
                onClick={handleAddProductClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-gray-900 dark:bg-gray-800 hover:bg-gray-800 dark:hover:bg-gray-700 text-white rounded-xl text-xs font-bold transition-all active:scale-95"
              >
                <PlusIcon className="w-4 h-4" />
                Full Setup
              </button>

              <button
                onClick={() => setShowBulkImportModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-xl text-xs font-bold transition-all"
              >
                <TableCellsIcon className="w-4 h-4 text-emerald-600" />
                Bulk CSV
              </button>

              <Link
                href={`/admin/${slug}/promotions`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-800/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded-xl text-xs font-bold transition-all"
              >
                <RocketLaunchIcon className="w-4 h-4" />
                Heroes & Promos
              </Link>
            </div>

            {/* Mobile Top Compact Action Row */}
            <div className="flex sm:hidden items-center gap-2 pt-1">
              <button
                onClick={() => setShowQuickMarketModal(true)}
                className="flex-1 inline-flex justify-center items-center gap-1.5 py-2.5 px-3 bg-blue-600 active:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm"
              >
                <BoltIcon className="w-4 h-4 text-amber-300" />
                Quick Add Listing
              </button>
              <Link
                href={`/admin/${slug}/promotions`}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/50 rounded-xl text-xs font-bold"
              >
                <RocketLaunchIcon className="w-4 h-4" />
                Promos
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* 2. INTERACTIVE KPI STRIP (Horizontal snap-scroll on mobile, 4-col grid on desktop) */}
        <section className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3 overflow-x-auto pb-1 snap-x snap-mandatory no-scrollbar">
          <KpiCard
            label="Total Listings"
            value={pagination.total}
            icon={<ShoppingBagIcon className="w-5 h-5" />}
            accent="blue"
            active={quickFilter === "ALL"}
            onClick={() => setQuickFilter("ALL")}
          />
          <KpiCard
            label="Available Units"
            value={stats.totalUnits}
            subtext={stats.lowStock > 0 ? `${stats.lowStock} low stock` : "Healthy stock"}
            icon={<CubeTransparentIcon className="w-5 h-5" />}
            accent="emerald"
            active={quickFilter === "LOW_STOCK"}
            onClick={() =>
              setQuickFilter(quickFilter === "LOW_STOCK" ? "ALL" : "LOW_STOCK")
            }
          />
          <KpiCard
            label="On Special Offer"
            value={stats.onOffer}
            subtext="Tap to filter"
            icon={<GiftTopIcon className="w-5 h-5" />}
            accent="purple"
            active={quickFilter === "OFFER"}
            onClick={() => setQuickFilter(quickFilter === "OFFER" ? "ALL" : "OFFER")}
          />
          <KpiCard
            label="Featured Items"
            value={stats.featured}
            subtext="Tap to filter"
            icon={<SparklesIcon className="w-5 h-5" />}
            accent="amber"
            active={quickFilter === "FEATURED"}
            onClick={() =>
              setQuickFilter(quickFilter === "FEATURED" ? "ALL" : "FEATURED")
            }
          />
        </section>

        {/* 3. STICKY SEARCH & FILTER BAR */}
        <section className="sticky top-2 z-20 bg-white/90 dark:bg-gray-900/90 backdrop-blur-md p-3 sm:p-4 rounded-2xl border border-gray-200/80 dark:border-gray-800 shadow-sm space-y-3">
          <div className="flex items-center gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1">
              <MagnifyingGlassIcon className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search title, keyword..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-gray-100/80 dark:bg-gray-800 border border-transparent focus:border-blue-500 focus:bg-white dark:focus:bg-gray-900 text-sm focus:outline-none transition-all"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                >
                  <XMarkIcon className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Unlinked Quick Pill (if any exist) */}
            {stats.unlinked > 0 && (
              <button
                onClick={() =>
                  setQuickFilter(quickFilter === "UNLINKED" ? "ALL" : "UNLINKED")
                }
                className={`hidden md:inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold border transition-all ${
                  quickFilter === "UNLINKED"
                    ? "bg-amber-500 text-white border-amber-500"
                    : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/50"
                }`}
              >
                <LinkIcon className="w-3.5 h-3.5" />
                {stats.unlinked} Unlinked
              </button>
            )}

            {/* View Switcher (Grid vs Compact List) */}
            <div className="flex items-center bg-gray-100 dark:bg-gray-800 p-1 rounded-xl border border-gray-200/60 dark:border-gray-700/60">
              <button
                onClick={() => setViewMode("GRID")}
                title="Grid View"
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === "GRID"
                    ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-400 shadow-xs"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                <Squares2X2Icon className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode("LIST")}
                title="Compact List View"
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === "LIST"
                    ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-400 shadow-xs"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                <ListBulletIcon className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Horizontal Scrollable Category Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            <FunnelIcon className="w-3.5 h-3.5 text-gray-400 shrink-0 mr-0.5" />
            <CategoryPill
              label="All Categories"
              active={selectedCategory === "ALL"}
              onClick={() => setSelectedCategory("ALL")}
            />
            {categoriesData.map((cat) => {
              const name = cat.displayName ?? "";
              return (
                <CategoryPill
                  key={cat.categoryId || name}
                  label={name}
                  active={selectedCategory === name}
                  onClick={() => setSelectedCategory(name)}
                />
              );
            })}
          </div>
        </section>

        {/* Active Filter Summary Bar */}
        {(selectedCategory !== "ALL" || quickFilter !== "ALL" || searchTerm) && (
          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-gray-500 dark:text-gray-400">
              Showing <strong className="text-gray-900 dark:text-white">{filteredProducts.length}</strong>{" "}
              matching {filteredProducts.length === 1 ? "listing" : "listings"}
            </span>
            <button
              onClick={resetFilters}
              className="text-blue-600 dark:text-blue-400 font-bold hover:underline"
            >
              Reset filters
            </button>
          </div>
        )}

        {/* 4. LISTINGS DISPLAY (GRID OR COMPACT LIST) */}
        {filteredProducts.length > 0 ? (
          viewMode === "GRID" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
              {filteredProducts.map((product) => {
                const categoryLabel =
                  (product.category as any)?.name ||
                  (product.category as any)?.displayName ||
                  product.category ||
                  "General";
                const isLowStock = (product.quantity || 0) < 5;

                return (
                  <article
                    key={product.id}
                    className="group bg-white dark:bg-gray-900 border border-gray-200/90 dark:border-gray-800 rounded-2xl overflow-hidden hover:shadow-xl hover:shadow-slate-200/60 dark:hover:shadow-none hover:border-blue-300/60 dark:hover:border-blue-800/60 transition-all duration-300 flex flex-col"
                  >
                    {/* Image Header */}
                    <div className="relative aspect-[16/10] sm:aspect-[4/3] bg-gray-100 dark:bg-gray-800 overflow-hidden">
                      <img
                        src={product.images?.[0] || "https://via.placeholder.com/400x300?text=No+Image"}
                        alt={product.name}
                        loading="lazy"
                        className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                      />

                      {/* Top Badges */}
                      <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                        {product.isNewArrival && (
                          <span className="bg-blue-600/95 backdrop-blur-xs text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wide shadow-xs">
                            New
                          </span>
                        )}
                        {product.isOnOffer && (
                          <span className="bg-orange-500/95 backdrop-blur-xs text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wide shadow-xs">
                            Sale
                          </span>
                        )}
                        {product.isFeatured && (
                          <span className="bg-purple-600/95 backdrop-blur-xs text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wide shadow-xs">
                            Featured
                          </span>
                        )}
                      </div>

                      {/* Overflow Context Menu Button */}
                      <div
                        className="absolute top-2.5 right-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() =>
                            setOpenMenuId(openMenuId === product.id ? null : product.id || null)
                          }
                          aria-label="More listing options"
                          className="p-1.5 rounded-xl bg-white/90 dark:bg-gray-900/90 backdrop-blur-xs text-gray-700 dark:text-gray-200 shadow-sm hover:bg-white transition-colors"
                        >
                          <EllipsisVerticalIcon className="w-4 h-4" />
                        </button>

                        {openMenuId === product.id && (
                          <div className="absolute right-0 mt-1.5 w-44 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 py-1.5 z-30 text-xs font-semibold">
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                setPromoteTargetListing(product);
                              }}
                              className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-gray-50 dark:hover:bg-gray-700/60"
                            >
                              <RocketLaunchIcon className="w-4 h-4" />
                              Promote Listing
                            </button>
                            {!product.productId && (
                              <button
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setSelectedListingForLink(product);
                                  setShowLinkerModal(true);
                                }}
                                className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-amber-600 dark:text-amber-400 hover:bg-gray-50 dark:hover:bg-gray-700/60"
                              >
                                <LinkIcon className="w-4 h-4" />
                                Link Inventory
                              </button>
                            )}
                            <div className="my-1 border-t border-gray-100 dark:border-gray-700" />
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                setDeleteTarget(product);
                              }}
                              className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <TrashIcon className="w-4 h-4" />
                              Delete Listing
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Body */}
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider truncate">
                            {categoryLabel}
                          </span>

                          {product.productId ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded-md shrink-0">
                              <CheckBadgeIcon className="w-3 h-3" /> Linked
                            </span>
                          ) : (
                            <button
                              onClick={() => {
                                setSelectedListingForLink(product);
                                setShowLinkerModal(true);
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 px-1.5 py-0.5 rounded-md shrink-0 transition-colors"
                            >
                              <LinkIcon className="w-2.5 h-2.5" /> Link
                            </button>
                          )}
                        </div>

                        <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white line-clamp-1 group-hover:text-blue-600 transition-colors">
                          {product.name}
                        </h3>
                      </div>

                      {/* Price & Stock Row */}
                      <div className="pt-2 border-t border-gray-100 dark:border-gray-800/80 flex items-end justify-between">
                        <div>
                          <p className="text-[10px] font-semibold text-gray-400 uppercase">
                            Price
                          </p>
                          <p className="text-base sm:text-lg font-extrabold text-gray-900 dark:text-white">
                            KES {product.sellingPrice?.toLocaleString()}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-[10px] font-semibold text-gray-400 uppercase">
                            Stock
                          </p>
                          <span
                            className={`inline-block text-xs font-bold px-2 py-0.5 rounded-md ${
                              isLowStock
                                ? "bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400"
                                : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
                            }`}
                          >
                            {product.quantity} left
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Clean Primary Action Bar (2 primary buttons, zero crowding) */}
                    <div className="px-4 py-3 bg-gray-50/80 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 grid grid-cols-2 gap-2">
                      <button
                        onClick={() => handleEditProductClick(product)}
                        className="inline-flex justify-center items-center gap-1.5 py-2 px-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                      >
                        <PencilSquareIcon className="w-3.5 h-3.5" />
                        Edit
                      </button>

                      <button
                        onClick={() => handleAiMarketingClick(product)}
                        className="inline-flex justify-center items-center gap-1.5 py-2 px-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all"
                      >
                        <SparklesIcon className="w-3.5 h-3.5" />
                        AI Studio
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* COMPACT LIST VIEW (Super fast scanning on mobile & desktop) */
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 divide-y divide-gray-100 dark:divide-gray-800 overflow-hidden shadow-xs">
              {filteredProducts.map((product) => {
                const isLowStock = (product.quantity || 0) < 5;
                return (
                  <div
                    key={product.id}
                    className="p-3 sm:p-4 flex items-center gap-3 sm:gap-4 hover:bg-gray-50/80 dark:hover:bg-gray-800/40 transition-colors"
                  >
                    <img
                      src={product.images?.[0] || "https://via.placeholder.com/100"}
                      alt={product.name}
                      className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover bg-gray-100 dark:bg-gray-800 shrink-0"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-bold text-gray-900 dark:text-white truncate">
                          {product.name}
                        </h3>
                        {product.productId && (
                          <CheckBadgeIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs">
                        <span className="font-extrabold text-gray-900 dark:text-gray-100">
                          KES {product.sellingPrice?.toLocaleString()}
                        </span>
                        <span
                          className={`font-semibold ${
                            isLowStock ? "text-red-500" : "text-gray-500"
                          }`}
                        >
                          {product.quantity} in stock
                        </span>
                        {product.isOnOffer && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-orange-100 text-orange-700">
                            SALE
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Compact Actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleEditProductClick(product)}
                        title="Edit"
                        className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
                      >
                        <PencilSquareIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleAiMarketingClick(product)}
                        title="AI Studio"
                        className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100"
                      >
                        <SparklesIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setPromoteTargetListing(product)}
                        title="Promote"
                        className="hidden sm:inline-flex p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100"
                      >
                        <RocketLaunchIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(product)}
                        title="Delete"
                        className="p-2 rounded-xl text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* EMPTY STATE */
          <div className="bg-white dark:bg-gray-900 rounded-3xl border border-dashed border-gray-300 dark:border-gray-700 py-16 px-4 flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-blue-50 dark:bg-blue-950/50 text-blue-600 rounded-2xl flex items-center justify-center mb-4">
              <MagnifyingGlassIcon className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-extrabold text-gray-900 dark:text-white">
              No matching listings
            </h3>
            <p className="text-xs sm:text-sm text-gray-500 max-w-sm mt-1 mb-6">
              {searchTerm || selectedCategory !== "ALL" || quickFilter !== "ALL"
                ? "Try clearing your search or switching category filters."
                : "Add your first product to start selling on your storefront."}
            </p>
            {searchTerm || selectedCategory !== "ALL" || quickFilter !== "ALL" ? (
              <button
                onClick={resetFilters}
                className="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold rounded-xl"
              >
                Clear All Filters
              </button>
            ) : (
              <button
                onClick={() => setShowQuickMarketModal(true)}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md"
              >
                + Quick Add Listing
              </button>
            )}
          </div>
        )}

        {/* 5. SMART WINDOWED PAGINATION */}
        {totalPages > 1 && (
          <nav
            aria-label="Pagination"
            className="pt-6 flex justify-center items-center gap-1.5 sm:gap-2"
          >
            <button
              onClick={() => goToPage(page - 1)}
              disabled={page <= 1}
              className="p-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1 sm:gap-1.5">
              {visiblePages.map((item, idx) =>
                item === "..." ? (
                  <span key={`ellipsis-${idx}`} className="px-2 text-xs text-gray-400">
                    ...
                  </span>
                ) : (
                  <button
                    key={item}
                    onClick={() => goToPage(Number(item))}
                    className={`min-w-[36px] h-9 px-2.5 rounded-xl text-xs font-bold transition-all ${
                      page === item
                        ? "bg-blue-600 text-white shadow-sm"
                        : "bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-800 hover:bg-gray-50"
                    }`}
                  >
                    {item}
                  </button>
                )
              )}
            </div>

            <button
              onClick={() => goToPage(page + 1)}
              disabled={page >= totalPages}
              className="p-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <ChevronRightIcon className="w-4 h-4" />
            </button>
          </nav>
        )}
      </main>

      {/* 6. MOBILE FLOATING ACTION BUTTON (FAB) + SPEED DIAL */}
      <div className="sm:hidden fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
        {fabOpen && (
          <div className="flex flex-col items-end gap-2 mb-1 animate-in fade-in slide-in-from-bottom-2 duration-150">
            <button
              onClick={() => {
                setFabOpen(false);
                setShowBulkImportModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 shadow-lg border border-gray-200 dark:border-gray-700 text-xs font-bold"
            >
              Bulk CSV Import
              <TableCellsIcon className="w-4 h-4 text-emerald-600" />
            </button>
            <button
              onClick={() => {
                setFabOpen(false);
                handleAddProductClick();
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 shadow-lg border border-gray-200 dark:border-gray-700 text-xs font-bold"
            >
              Full Listing Setup
              <PlusIcon className="w-4 h-4 text-blue-600" />
            </button>
            <button
              onClick={() => {
                setFabOpen(false);
                setShowQuickMarketModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-blue-600 text-white shadow-lg text-xs font-bold"
            >
              Quick Add
              <BoltIcon className="w-4 h-4 text-amber-300" />
            </button>
          </div>
        )}

        <button
          onClick={() => setFabOpen(!fabOpen)}
          aria-label="Create listing menu"
          className={`w-14 h-14 rounded-full shadow-xl flex items-center justify-center transition-transform duration-200 ${
            fabOpen
              ? "bg-gray-900 dark:bg-gray-700 text-white rotate-45"
              : "bg-blue-600 text-white"
          }`}
        >
          <PlusIcon className="w-6 h-6 stroke-[2.5]" />
        </button>
      </div>

      {/* 7. CLEAN IN-APP DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 w-full max-w-md rounded-3xl p-6 border border-gray-200 dark:border-gray-800 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center">
              <ExclamationTriangleIcon className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-gray-900 dark:text-white">
                Delete Marketplace Listing?
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1">
                Are you sure you want to remove{" "}
                <span className="font-bold text-gray-800 dark:text-gray-200">
                  "{deleteTarget.name}"
                </span>
                ? This removes it from your public storefront immediately.
              </p>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteProduct}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm disabled:opacity-50"
              >
                {isDeleting ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXISTING MODALS */}
      <QuickMarketplaceModal
        isOpen={showQuickMarketModal}
        onClose={() => setShowQuickMarketModal(false)}
        companyId={companyId}
        categories={categoriesData}
        onListingCreated={refreshInventory}
        onOpenDetailedForm={(prefill) => {
          setSelectedProduct(prefill);
          setShowAddToMarketModal(true);
        }}
      />

      <BulkImportWizard
        isOpen={showBulkImportModal}
        onClose={() => setShowBulkImportModal(false)}
        companyId={companyId}
        onImportComplete={refreshInventory}
      />

      {selectedListingForLink && (
        <ProductListingLinkerModal
          isOpen={showLinkerModal}
          onClose={() => {
            setShowLinkerModal(false);
            setSelectedListingForLink(null);
          }}
          companyId={companyId}
          listing={selectedListingForLink}
          onLinkSuccess={refreshInventory}
        />
      )}

      {showAddToMarketModal && (
        <AddToProductMarketModal
          showRequestProductModal={showAddToMarketModal}
          setShowRequestProductModal={setShowAddToMarketModal}
          product={null}
          marketListItem={selectedProduct}
          categories={categoriesData}
          companyId={companyId}
          locations={[]}
          refreshInventory={refreshInventory}
        />
      )}

      <PromoteListingModal
        isOpen={Boolean(promoteTargetListing)}
        onClose={() => setPromoteTargetListing(null)}
        companyId={companyId}
        slug={slug}
        listing={promoteTargetListing}
      />
    </div>
  );
}

/* ---------------- HELPER SUBCOMPONENTS ---------------- */

function KpiCard({
  label,
  value,
  subtext,
  icon,
  accent,
  active,
  onClick,
}: {
  label: string;
  value: number;
  subtext?: string;
  icon: React.ReactNode;
  accent: "blue" | "emerald" | "purple" | "amber";
  active?: boolean;
  onClick?: () => void;
}) {
  const accentMap = {
    blue: "bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400",
    emerald: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400",
    purple: "bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400",
    amber: "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-w-[165px] sm:min-w-0 snap-start text-left bg-white dark:bg-gray-900 p-4 rounded-2xl border transition-all flex items-center gap-3.5 ${
        active
          ? "border-blue-500 ring-2 ring-blue-500/20 shadow-sm"
          : "border-gray-200/80 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700"
      }`}
    >
      <div className={`p-2.5 rounded-xl shrink-0 ${accentMap[accent]}`}>{icon}</div>
      <div className="min-w-0">
        <p className="text-[11px] font-bold text-gray-400 uppercase truncate">{label}</p>
        <p className="text-lg sm:text-xl font-black text-gray-900 dark:text-white leading-tight">
          {value.toLocaleString()}
        </p>
        {subtext && (
          <p className="text-[10px] font-medium text-gray-400 truncate mt-0.5">{subtext}</p>
        )}
      </div>
    </button>
  );
}

function CategoryPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
        active
          ? "bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-xs"
          : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
      }`}
    >
      {label}
    </button>
  );
}