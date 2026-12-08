"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  PlusIcon,
  PencilSquareIcon,
  ArrowPathIcon,
  UserPlusIcon,
  ArrowUturnLeftIcon,
  ShoppingBagIcon,
  MagnifyingGlassIcon,
  CubeIcon,
  InboxStackIcon,
  BoltIcon,
  TableCellsIcon,
  CheckCircleIcon,
  RocketLaunchIcon,
  TrashIcon,
  QrCodeIcon,
  CurrencyDollarIcon,
  CheckIcon,
  XMarkIcon as CloseIcon,
  ShareIcon,
  CameraIcon,
  BuildingStorefrontIcon,
  ArrowsRightLeftIcon,
  ClipboardDocumentCheckIcon,
  Squares2X2Icon,
  ListBulletIcon,
  EllipsisHorizontalIcon,
  ExclamationTriangleIcon,
  WifiIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";
import { useBarcodeScannerWedge, scanAudio } from "@/lib/pos/useBarcodeScannerWedge";
import POSCameraBarcodeScannerModal from "@/components/pos/POSCameraBarcodeScannerModal";

// Modals & Tools
import AddProductModal from "@/components/AddProductModal";
import AddToProductMarketModal from "@/components/AddToProductMarketModal";
import AssignProductModal from "@/components/AssignProductModal";
import { ucdr } from "@/lib/offline/unifiedClientDataRepository";
import RestockProductModal from "@/components/RestockProductModal";
import ReturnProductModal from "@/components/ReturnProductModal";
import QuickProductModal from "@/components/QuickProductModal";
import ManageSuppliersModal from "@/components/suppliers/ManageSuppliersModal";
import BulkImportWizard from "@/components/marketplace/BulkImportWizard";
import ProductBarcodeModal from "@/components/ProductBarcodeModal";
import BulkPriceAdjustModal from "@/components/BulkPriceAdjustModal";
import SocialSeoPreview from "@/components/marketplace/SocialSeoPreview";
import StockAdjustmentLedgerModal from "@/components/inventory/StockAdjustmentLedgerModal";
import { ProductForm, IStoreCategory } from "@/types/typings";

export interface InventoryItem {
  id: string;
  name: string;
  description: string;
  companyStock: number;
  agentStock: number;
  sales: number;
  commissionType: string;
  commissionRate: number;
  category: {
    displayName: string;
  };
  productItem: ProductForm;
}

type Agent = { id: string; name: string };

interface ClientProps {
  companyId: string;
  slug?: string;
  companyName?: string;
  currency?: string;
  productsData?: InventoryItem[];
  initialProducts?: InventoryItem[];
  categoriesData?: IStoreCategory[];
  initialCategories?: IStoreCategory[];
  agentsData?: Agent[];
  initialAgents?: Agent[];
  initialLoadWarning?: string | null;
}

type StatusFilter = "ALL" | "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" | "ON_GHUBA";
type SortOption = "NEWEST" | "STOCK_ASC" | "STOCK_DESC" | "PRICE_DESC" | "NAME_ASC";
type ViewMode = "GRID" | "LIST";

export default function AdminInventoryClient({
  companyId,
  slug,
  companyName = "SalesmanPro Store",
  currency = "KES",
  productsData: rawProductsData,
  initialProducts,
  categoriesData: rawCategoriesData,
  initialCategories,
  agentsData: rawAgentsData,
  initialAgents,
}: ClientProps) {
  const productsData = useMemo(
    () =>
      Array.isArray(rawProductsData)
        ? rawProductsData
        : Array.isArray(initialProducts)
          ? initialProducts
          : [],
    [rawProductsData, initialProducts]
  );
  const categoriesData = useMemo(
    () =>
      Array.isArray(rawCategoriesData)
        ? rawCategoriesData
        : Array.isArray(initialCategories)
          ? initialCategories
          : [],
    [rawCategoriesData, initialCategories]
  );
  const agentsData = useMemo(
    () =>
      Array.isArray(rawAgentsData)
        ? rawAgentsData
        : Array.isArray(initialAgents)
          ? initialAgents
          : [],
    [rawAgentsData, initialAgents]
  );
  const resolvedSlug = slug || companyId;

  // Modal & Drawer States
  const [showQuickAddModal, setShowQuickAddModal] = useState(false);
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [showAssignProductModal, setShowAssignProductModal] = useState(false);
  const [showReturnProductModal, setShowReturnProductModal] = useState(false);
  const [showRestockProductModal, setShowRestockProductModal] = useState(false);
  const [showAddToMarketProductModal, setShowAddToMarketProductModal] = useState(false);
  const [showEditProductModal, setShowEditProductModal] = useState(false);
  const [showBulkPriceModal, setShowBulkPriceModal] = useState(false);
  const [showManageSuppliersModal, setShowManageSuppliersModal] = useState(false);
  const [showMoreToolsMenu, setShowMoreToolsMenu] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [barcodeProduct, setBarcodeProduct] = useState<any | null>(null);
  const [previewProduct, setPreviewProduct] = useState<any | null>(null);
  const [confirmDeleteState, setConfirmDeleteState] = useState<{
    mode: "SINGLE" | "BULK";
    product?: any;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [ledgerModalState, setLedgerModalState] = useState<{
    isOpen: boolean;
    product: any | null;
    tab: "adjust" | "ledger";
  }>({ isOpen: false, product: null, tab: "adjust" });

  // Filters, View & Sort
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<SortOption>("NEWEST");
  const [viewMode, setViewMode] = useState<ViewMode>("GRID");

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isPublishingBulk, setIsPublishingBulk] = useState(false);
  const [bulkMessage, setBulkMessage] = useState("");

  // Inventory & Offline State
  const [productsList, setProductsList] = useState<InventoryItem[]>(productsData);
  const [isOfflineData, setIsOfflineData] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductForm | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [prefilledSku, setPrefilledSku] = useState("");
  const [lastScanToast, setLastScanToast] = useState<{
    code: string;
    status: "found" | "notfound";
    name?: string;
  } | null>(null);
  const scanToastTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);

  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const action = searchParams?.get("action");
    if (action === "add-product" || action === "add") {
      setShowAddProductModal(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!showMoreToolsMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setShowMoreToolsMenu(false);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [showMoreToolsMenu]);

  useEffect(() => {
    if (productsData && productsData.length > 0) {
      setProductsList(productsData);
      setIsOfflineData(false);
      ucdr.cacheInventory(companyId, productsData);
    } else {
      ucdr.getCachedInventory(companyId).then((cached) => {
        if (cached && cached.length > 0) {
          setProductsList(cached);
          setIsOfflineData(true);
        }
      });
    }
  }, [companyId, productsData]);

  const refreshInventory = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch(
        `/api/admin/get-all-inventory?companyId=${encodeURIComponent(companyId)}&limit=200&fresh=true`
      );
      const json = await res.json();
      const freshItems = json?.data?.results || json?.results;
      if (Array.isArray(freshItems) && freshItems.length > 0) {
        setProductsList(freshItems);
        setIsOfflineData(false);
        ucdr.cacheInventory(companyId, freshItems);
      }
    } catch (err) {
      console.warn("Network unreachable. Loading cached inventory records:", err);
      const cached = await ucdr.getCachedInventory(companyId);
      if (cached && cached.length > 0) {
        setProductsList(cached);
        setIsOfflineData(true);
      }
    } finally {
      setIsRefreshing(false);
    }
    router.refresh();
  }, [companyId, router]);

  const handleBarcodeScanned = useCallback(
    (barcode: string) => {
      const normalized = barcode.trim().toLowerCase();

      const matched = productsList.find((p: any) => {
        const sku = (
          p.productItem?.model ||
          p.productItem?.isbn ||
          p.productItem?.vin ||
          p.sku ||
          ""
        )
          .trim()
          .toLowerCase();
        const code = (p.barcode || "").trim().toLowerCase();
        const id = (p.id || "").toLowerCase();
        const name = (p.name || "").toLowerCase();
        return (
          sku === normalized ||
          code === normalized ||
          id === normalized ||
          name === normalized
        );
      });

      if (scanToastTimeout.current) clearTimeout(scanToastTimeout.current);

      if (matched) {
        scanAudio.playSuccess();
        setLastScanToast({ code: barcode, status: "found", name: matched.name });
        scanToastTimeout.current = setTimeout(() => setLastScanToast(null), 3200);
        setSearchQuery(barcode);
        toast.success(`Matched "${matched.name}"`);
      } else {
        scanAudio.playError();
        setLastScanToast({ code: barcode, status: "notfound" });
        scanToastTimeout.current = setTimeout(() => setLastScanToast(null), 3200);
        setPrefilledSku(barcode);
        setShowQuickAddModal(true);
        toast(`New barcode "${barcode}" — Quick Add opened`, { icon: "⚡" });
      }
    },
    [productsList]
  );

  useBarcodeScannerWedge({
    enabled:
      !showCameraScanner &&
      !showQuickAddModal &&
      !showAddProductModal &&
      !showEditProductModal &&
      !showRestockProductModal,
    onScan: handleBarcodeScanned,
  });

  const handleInlineUpdate = async (
    productId: string,
    field: "sellingPrice" | "companyStock",
    value: number
  ) => {
    const previousList = [...productsList];
    const updatedList = productsList.map((item) => {
      if (item.id === productId) {
        if (field === "companyStock") {
          return { ...item, companyStock: value };
        }
        return {
          ...item,
          sellingPrice: value,
          productItem: {
            ...item.productItem,
            sellingPrice: value,
          },
        } as any;
      }
      return item;
    });

    setProductsList(updatedList);

    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `inline_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      const res = await fetch(
        `/api/admin/post-product?companyId=${encodeURIComponent(companyId)}`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify({
            id: productId,
            companyId,
            [field]: value,
          }),
        }
      );

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Failed to update");
      }
      toast.success(
        `Updated ${field === "sellingPrice" ? "selling price" : "stock"}`
      );
    } catch (err: any) {
      const isOffline =
        (typeof navigator !== "undefined" && !navigator.onLine) ||
        err.message?.includes("fetch") ||
        err.name === "TypeError";

      if (isOffline) {
        const opId = `op_inv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const deviceId =
          (typeof window !== "undefined" &&
            localStorage.getItem("salesmanpro_pos_device_id")) ||
          "INVENTORY_TERMINAL";

        await ucdr.enqueueOperation({
          id: opId,
          idempotencyKey: `INVENTORY:${productId}:${opId}`,
          companyId,
          deviceId,
          entityType: "INVENTORY_DELTA",
          operationType: "UPDATE",
          entityId: productId,
          payload: {
            productId,
            [field]: value,
            companyId,
            delta: field === "companyStock" ? value : 0,
          },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          status: "PENDING",
          retryCount: 0,
        });

        await ucdr.cacheInventory(companyId, updatedList);
        toast.success("Saved offline — queued for automatic sync.");
      } else {
        setProductsList(previousList);
        toast.error(err.message || "Failed to update");
      }
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDeleteState) return;
    setIsDeleting(true);

    try {
      if (confirmDeleteState.mode === "SINGLE" && confirmDeleteState.product) {
        const target = confirmDeleteState.product;
        const res = await fetch(
          `/api/admin/products/${encodeURIComponent(target.id)}?companyId=${encodeURIComponent(companyId)}`,
          { method: "DELETE" }
        );
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || "Failed to delete product");
        }
        setProductsList((prev) => prev.filter((p) => p.id !== target.id));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(target.id);
          return next;
        });
        toast.success(`Deleted "${target.name}"`);
      } else if (confirmDeleteState.mode === "BULK") {
        const idsToDelete = Array.from(selectedIds);
        const results = await Promise.all(
          idsToDelete.map(async (id) => {
            const res = await fetch(
              `/api/admin/products/${encodeURIComponent(id)}?companyId=${encodeURIComponent(companyId)}`,
              { method: "DELETE" }
            );
            const json = await res.json().catch(() => ({}));
            return { id, ok: res.ok && json?.success !== false };
          })
        );
        const deletedIds = new Set(results.filter((r) => r.ok).map((r) => r.id));
        const failedCount = results.length - deletedIds.size;
        if (deletedIds.size > 0) {
          setProductsList((prev) => prev.filter((p) => !deletedIds.has(p.id)));
          setSelectedIds(new Set());
          toast.success(`Deleted ${deletedIds.size} product(s)`);
        }
        if (failedCount > 0) {
          toast.error(`${failedCount} product(s) could not be deleted`);
        }
      }
      setConfirmDeleteState(null);
    } catch (err: any) {
      toast.error(err.message || "Delete failed");
    } finally {
      setIsDeleting(false);
    }
  };

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of productsList) {
      const cName =
        (p as any).category?.displayName ||
        (p as any).category?.name ||
        "General";
      if (cName) set.add(cName);
    }
    return ["ALL", ...Array.from(set).sort()];
  }, [productsList]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = productsList.filter((p: any) => {
      const stock = Number(p.companyStock ?? p.quantity ?? 0);
      const reorder = Number(
        p.reorderThreshold ?? p.productItem?.reorderThreshold ?? 10
      );
      const isListed =
        Boolean(p.productItem?.showOnGhuba || p.showOnGhuba) ||
        (Array.isArray(p.marketplaceListings) &&
          p.marketplaceListings.length > 0) ||
        (Array.isArray(p.productItem?.marketplaceListings) &&
          p.productItem.marketplaceListings.length > 0);

      if (statusFilter === "IN_STOCK" && stock <= 0) return false;
      if (statusFilter === "LOW_STOCK" && !(stock > 0 && stock <= reorder))
        return false;
      if (statusFilter === "OUT_OF_STOCK" && stock > 0) return false;
      if (statusFilter === "ON_GHUBA" && !isListed) return false;

      const cName = p.category?.displayName || p.category?.name || "General";
      if (categoryFilter !== "ALL" && cName !== categoryFilter) return false;

      if (!q) return true;
      const name = (p.name || "").toLowerCase();
      const sku = (
        p.productItem?.model ||
        p.productItem?.isbn ||
        p.productItem?.vin ||
        p.sku ||
        ""
      ).toLowerCase();
      const barcode = (p.barcode || "").toLowerCase();
      const category = cName.toLowerCase();
      const brand = (p.productItem?.brand || p.brand || "").toLowerCase();
      const supplier = (
        p.supplierName ||
        p.productItem?.supplierName ||
        ""
      ).toLowerCase();
      const id = (p.id || "").toLowerCase();

      return (
        name.includes(q) ||
        sku.includes(q) ||
        barcode.includes(q) ||
        category.includes(q) ||
        brand.includes(q) ||
        supplier.includes(q) ||
        id === q
      );
    });

    return [...filtered].sort((a: any, b: any) => {
      if (sortBy === "STOCK_ASC")
        return (a.companyStock || 0) - (b.companyStock || 0);
      if (sortBy === "STOCK_DESC")
        return (b.companyStock || 0) - (a.companyStock || 0);
      if (sortBy === "PRICE_DESC") {
        const pA = a.productItem?.sellingPrice || a.sellingPrice || 0;
        const pB = b.productItem?.sellingPrice || b.sellingPrice || 0;
        return pB - pA;
      }
      if (sortBy === "NAME_ASC")
        return String(a.name || "").localeCompare(String(b.name || ""));
      return 0;
    });
  }, [productsList, searchQuery, statusFilter, categoryFilter, sortBy]);

  const metrics = useMemo(() => {
    const totalCompanyStock = productsList.reduce(
      (acc, curr) => acc + Number(curr.companyStock || 0),
      0
    );
    const totalAgentStock = productsList.reduce(
      (acc, curr) => acc + Number(curr.agentStock || 0),
      0
    );
    const lowStockCount = productsList.filter((p: any) => {
      const s = Number(p.companyStock || 0);
      const r = Number(p.reorderThreshold ?? p.productItem?.reorderThreshold ?? 10);
      return s > 0 && s <= r;
    }).length;
    const outOfStockCount = productsList.filter(
      (p: any) => Number(p.companyStock || 0) <= 0
    ).length;
    const totalInventoryValue = productsList.reduce((acc, curr: any) => {
      const s = Number(curr.companyStock || 0);
      const price = Number(
        curr.productItem?.sellingPrice || curr.sellingPrice || 0
      );
      return acc + s * price;
    }, 0);

    return {
      totalCompanyStock,
      totalAgentStock,
      lowStockCount,
      outOfStockCount,
      totalInventoryValue,
    };
  }, [productsList]);

  const openModal = (item: any, setter: (val: boolean) => void) => {
    if (!item) {
      setSelectedProduct(null);
      setter(true);
      return;
    }
    const mergedProduct = {
      ...(item.productItem || item),
      id: item.id || item.productItem?.id,
      companyId: item.companyId || item.productItem?.companyId || companyId,
      name: item.name || item.productItem?.name,
      supplierId: item.supplierId || item.productItem?.supplierId,
      supplierName: item.supplierName || item.productItem?.supplierName,
      commissionRate:
        item.commissionRate ?? item.productItem?.commissionRate ?? 0,
      commissionType:
        item.commissionType ?? item.productItem?.commissionType ?? "PERCENTAGE",
    };
    setSelectedProduct(mergedProduct);
    setter(true);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    if (selectedIds.size === filteredProducts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredProducts.map((p) => p.id)));
    }
  };

  const handleBulkPublish = async () => {
    if (selectedIds.size === 0) return;
    setIsPublishingBulk(true);
    setBulkMessage("");

    try {
      let successCount = 0;
      for (const id of Array.from(selectedIds)) {
        const product = productsData.find((p) => p.id === id);
        if (!product) continue;

        const res = await fetch("/api/admin/post-product", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: product.id,
            companyId,
            name: product.name,
            costPrice:
              (product as any).costPrice ??
              product.productItem?.costPrice ??
              product.productItem?.buyingPrice ??
              0,
            sellingPrice:
              (product as any).sellingPrice ??
              product.productItem?.sellingPrice ??
              0,
            publishToMarketplace: true,
          }),
        });

        if (res.ok) successCount++;
      }

      setBulkMessage(
        `Published ${successCount} of ${selectedIds.size} selected items to Marketplace.`
      );
      setSelectedIds(new Set());
      refreshInventory();
      setTimeout(() => setBulkMessage(""), 4500);
    } catch (err: any) {
      toast.error(`Bulk publish error: ${err.message}`);
    } finally {
      setIsPublishingBulk(false);
    }
  };

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "ALL" ||
    categoryFilter !== "ALL";

  const clearAllFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
    setCategoryFilter("ALL");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-colors duration-200 pb-28 sm:pb-16">
      {/* 1. STICKY HEADER & SEARCH BAR */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-b border-gray-200/80 dark:border-gray-800 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
            {/* Brand / Title + Offline / Sync Indicators */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold uppercase tracking-wider">
                    <CubeIcon className="w-3.5 h-3.5" />
                    Inventory Central
                  </span>
                  {isOfflineData && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[11px] font-bold">
                      <WifiIcon className="w-3 h-3" />
                      Offline Cache
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 hidden sm:block">
                  Real-time stock control, barcode lookups, supplier links, and storefront sync.
                </p>
              </div>

              {/* Mobile Refresh Trigger */}
              <button
                type="button"
                onClick={refreshInventory}
                disabled={isRefreshing}
                aria-label="Refresh inventory"
                className="lg:hidden p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
              >
                <ArrowPathIcon
                  className={`w-4 h-4 ${isRefreshing ? "animate-spin text-indigo-600" : ""}`}
                />
              </button>
            </div>

            {/* Search + Core Actions */}
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              {/* Search Box */}
              <div className="relative flex-1 sm:w-64 md:w-72">
                <MagnifyingGlassIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search name, SKU, barcode, supplier..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 bg-gray-100 dark:bg-gray-800 border border-transparent focus:border-indigo-500 focus:bg-white dark:focus:bg-gray-900 rounded-xl text-xs sm:text-sm font-medium focus:outline-none transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Camera Barcode Scanner */}
              <button
                type="button"
                onClick={() => setShowCameraScanner(true)}
                title="Scan barcode with camera"
                className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors shrink-0"
              >
                <CameraIcon className="w-4 h-4" />
              </button>

              {/* Primary Quick Add */}
              <button
                type="button"
                onClick={() => {
                  setPrefilledSku("");
                  setShowQuickAddModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:scale-98 text-white rounded-xl text-xs font-bold shadow-xs transition-all shrink-0"
              >
                <BoltIcon className="w-4 h-4 text-amber-300" />
                <span>Quick Add</span>
              </button>

              {/* More Operations Popover (Keeps header clean on all viewports) */}
              <div className="relative" ref={toolsMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowMoreToolsMenu((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-bold transition-colors shrink-0"
                >
                  <EllipsisHorizontalIcon className="w-4 h-4" />
                  <span className="hidden sm:inline">More Tools</span>
                </button>

                {showMoreToolsMenu && (
                  <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-gray-900 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-800 py-2 z-40 text-xs font-semibold">
                    <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Create & Import
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreToolsMenu(false);
                        setSelectedProduct(null);
                        setShowAddProductModal(true);
                      }}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                      <PlusIcon className="w-4 h-4 text-indigo-600" />
                      Full Product Form
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreToolsMenu(false);
                        setShowBulkImportModal(true);
                      }}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                      <TableCellsIcon className="w-4 h-4 text-emerald-600" />
                      Bulk CSV / Excel Import
                    </button>

                    <div className="my-1.5 border-t border-gray-100 dark:border-gray-800" />
                    <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Operations & Audit
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreToolsMenu(false);
                        setShowManageSuppliersModal(true);
                      }}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left text-amber-700 dark:text-amber-300 hover:bg-amber-50/60 dark:hover:bg-amber-950/30"
                    >
                      <BuildingStorefrontIcon className="w-4 h-4 text-amber-600" />
                      Manage Suppliers
                    </button>

                    <Link
                      href={`/admin/${resolvedSlug}/inventory/stock-transfer`}
                      onClick={() => setShowMoreToolsMenu(false)}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 text-sky-700 dark:text-sky-300 hover:bg-sky-50/60 dark:hover:bg-sky-950/30"
                    >
                      <ArrowsRightLeftIcon className="w-4 h-4 text-sky-600" />
                      Stock Transfers
                    </Link>

                    <Link
                      href={`/admin/${resolvedSlug}/inventory/audit`}
                      onClick={() => setShowMoreToolsMenu(false)}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 text-purple-700 dark:text-purple-300 hover:bg-purple-50/60 dark:hover:bg-purple-950/30"
                    >
                      <ClipboardDocumentCheckIcon className="w-4 h-4 text-purple-600" />
                      Stock Audit & Count
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreToolsMenu(false);
                        setLedgerModalState({
                          isOpen: true,
                          product: null,
                          tab: "ledger",
                        });
                      }}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                      <ClipboardDocumentCheckIcon className="w-4 h-4 text-indigo-600" />
                      Movement Ledger
                    </button>

                    <div className="my-1.5 border-t border-gray-100 dark:border-gray-800" />
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreToolsMenu(false);
                        refreshInventory();
                      }}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                      <ArrowPathIcon
                        className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`}
                      />
                      Sync Latest Stock
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* HARDWARE / CAMERA SCAN TOAST BANNER */}
      {lastScanToast && (
        <div
          className={`fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full shadow-lg text-xs font-bold flex items-center gap-2 ${
            lastScanToast.status === "found"
              ? "bg-emerald-600 text-white"
              : "bg-indigo-600 text-white"
          }`}
        >
          <QrCodeIcon className="w-4 h-4 shrink-0" />
          <span className="truncate max-w-[260px] sm:max-w-md">
            {lastScanToast.status === "found"
              ? `Matched: ${lastScanToast.name || lastScanToast.code}`
              : `New barcode "${lastScanToast.code}" — Quick Add opened`}
          </span>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-5">
        {bulkMessage && (
          <div className="p-3.5 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold rounded-2xl flex items-center gap-2">
            <CheckCircleIcon className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>{bulkMessage}</span>
          </div>
        )}

        {/* 2. KPI SNAP-SCROLL ROW ON MOBILE / 6-COL GRID ON DESKTOP */}
        <section className="flex lg:grid lg:grid-cols-6 gap-3 overflow-x-auto pb-1 snap-x snap-mandatory no-scrollbar">
          <StatMiniCard
            title="Total SKUs"
            value={productsList.length}
            icon={<CubeIcon className="w-5 h-5" />}
            color="text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50"
            active={statusFilter === "ALL"}
            onClick={() => setStatusFilter("ALL")}
          />
          <StatMiniCard
            title="On-Hand Stock"
            value={metrics.totalCompanyStock.toLocaleString()}
            icon={<InboxStackIcon className="w-5 h-5" />}
            color="text-blue-600 bg-blue-50 dark:bg-blue-950/50"
            active={statusFilter === "IN_STOCK"}
            onClick={() =>
              setStatusFilter(statusFilter === "IN_STOCK" ? "ALL" : "IN_STOCK")
            }
          />
          <StatMiniCard
            title="Agent Stock"
            value={metrics.totalAgentStock.toLocaleString()}
            icon={<UserPlusIcon className="w-5 h-5" />}
            color="text-purple-600 bg-purple-50 dark:bg-purple-950/50"
          />
          <StatMiniCard
            title="Low Stock"
            value={metrics.lowStockCount}
            icon={<BoltIcon className="w-5 h-5" />}
            color="text-amber-600 bg-amber-50 dark:bg-amber-950/50"
            active={statusFilter === "LOW_STOCK"}
            onClick={() =>
              setStatusFilter(statusFilter === "LOW_STOCK" ? "ALL" : "LOW_STOCK")
            }
          />
          <StatMiniCard
            title="Out of Stock"
            value={metrics.outOfStockCount}
            icon={<CloseIcon className="w-5 h-5" />}
            color="text-rose-600 bg-rose-50 dark:bg-rose-950/50"
            active={statusFilter === "OUT_OF_STOCK"}
            onClick={() =>
              setStatusFilter(
                statusFilter === "OUT_OF_STOCK" ? "ALL" : "OUT_OF_STOCK"
              )
            }
          />
          <StatMiniCard
            title="Stock Value"
            value={`${currency} ${metrics.totalInventoryValue.toLocaleString()}`}
            icon={<CurrencyDollarIcon className="w-5 h-5" />}
            color="text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50"
          />
        </section>

        {/* 3. FILTER PILLS, CATEGORY, SORT & VIEW SWITCHER */}
        <section className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/80 dark:border-gray-800 p-3 sm:p-4 space-y-3 shadow-2xs">
          {/* Status Pills (Horizontal scroll on mobile) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {[
              { id: "ALL", label: `All (${productsList.length})` },
              { id: "IN_STOCK", label: "In Stock" },
              {
                id: "LOW_STOCK",
                label: `Low Stock (${metrics.lowStockCount})`,
              },
              {
                id: "OUT_OF_STOCK",
                label: `Out of Stock (${metrics.outOfStockCount})`,
              },
              { id: "ON_GHUBA", label: "On Marketplace" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as StatusFilter)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors shrink-0 ${
                  statusFilter === tab.id
                    ? "bg-indigo-600 text-white"
                    : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Secondary Row: Category + Sort + View Mode */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-gray-100 dark:border-gray-800/80">
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="flex-1 sm:flex-initial px-3 py-2 text-xs font-semibold bg-gray-100 dark:bg-gray-800 rounded-xl border border-transparent focus:border-indigo-500 focus:outline-none"
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c === "ALL" ? "All Categories" : c}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort products"
                className="flex-1 sm:flex-initial px-3 py-2 text-xs font-semibold bg-gray-100 dark:bg-gray-800 rounded-xl border border-transparent focus:border-indigo-500 focus:outline-none"
              >
                <option value="NEWEST">Sort: Newest</option>
                <option value="STOCK_ASC">Stock: Low → High</option>
                <option value="STOCK_DESC">Stock: High → Low</option>
                <option value="PRICE_DESC">Price: High → Low</option>
                <option value="NAME_ASC">Name: A → Z</option>
              </select>
            </div>

            {/* Grid vs Compact List Switcher */}
            <div className="flex items-center bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode("GRID")}
                title="Card Grid View"
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === "GRID"
                    ? "bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-2xs"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                <Squares2X2Icon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("LIST")}
                title="Compact List View"
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === "LIST"
                    ? "bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-2xs"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                <ListBulletIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* SELECTION & RESULT SUMMARY BAR */}
        {filteredProducts.length > 0 && (
          <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 px-1">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={
                  selectedIds.size > 0 &&
                  selectedIds.size === filteredProducts.length
                }
                onChange={selectAll}
                className="w-4 h-4 text-indigo-600 rounded border-gray-300 dark:border-gray-700 focus:ring-indigo-500 accent-indigo-600"
              />
              <span className="font-semibold">
                {selectedIds.size > 0
                  ? `${selectedIds.size} of ${filteredProducts.length} selected`
                  : `Showing ${filteredProducts.length} ${
                      filteredProducts.length === 1 ? "item" : "items"
                    }`}
              </span>
            </label>

            <div className="flex items-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Reset filters
                </button>
              )}
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="font-bold text-gray-500 hover:text-gray-700 dark:hover:text-gray-200"
                >
                  Clear selection
                </button>
              )}
            </div>
          </div>
        )}

        {/* 4. INVENTORY ITEMS DISPLAY (GRID OR COMPACT LIST) */}
        {filteredProducts.length > 0 ? (
          viewMode === "GRID" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
              {filteredProducts.map((product) => (
                <InventoryCard
                  key={product.id}
                  product={product}
                  currency={currency}
                  isSelected={selectedIds.has(product.id)}
                  onToggleSelect={() => toggleSelect(product.id)}
                  onInlineUpdate={handleInlineUpdate}
                  onBarcode={() => setBarcodeProduct(product)}
                  onPreview={() => setPreviewProduct(product)}
                  onEdit={() =>
                    openModal(
                      product.productItem || (product as any),
                      setShowEditProductModal
                    )
                  }
                  onDelete={() =>
                    setConfirmDeleteState({ mode: "SINGLE", product })
                  }
                  onRestock={() =>
                    openModal(
                      product.productItem || (product as any),
                      setShowRestockProductModal
                    )
                  }
                  onAssign={() =>
                    openModal(
                      product.productItem || (product as any),
                      setShowAssignProductModal
                    )
                  }
                  onReturn={() =>
                    openModal(
                      product.productItem || (product as any),
                      setShowReturnProductModal
                    )
                  }
                  onMarket={() =>
                    openModal(
                      product.productItem || (product as any),
                      setShowAddToMarketProductModal
                    )
                  }
                  onAdjust={() =>
                    setLedgerModalState({
                      isOpen: true,
                      product,
                      tab: "adjust",
                    })
                  }
                />
              ))}
            </div>
          ) : (
            /* COMPACT LIST VIEW FOR FAST SCANNING */
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/80 dark:border-gray-800 divide-y divide-gray-100 dark:divide-gray-800 overflow-hidden shadow-2xs">
              {filteredProducts.map((product: any) => {
                const stock = Number(product.companyStock ?? 0);
                const reorder = Number(
                  product.reorderThreshold ??
                    product.productItem?.reorderThreshold ??
                    10
                );
                const price =
                  product.productItem?.sellingPrice ??
                  product.sellingPrice ??
                  0;
                const thumb =
                  product.images?.[0]?.url ||
                  product.productItem?.images?.[0]?.url ||
                  (typeof product.images?.[0] === "string"
                    ? product.images[0]
                    : null);

                return (
                  <div
                    key={product.id}
                    className="p-3 sm:p-4 flex items-center justify-between gap-3 hover:bg-gray-50/80 dark:hover:bg-gray-800/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(product.id)}
                        onChange={() => toggleSelect(product.id)}
                        className="w-4 h-4 text-indigo-600 rounded border-gray-300 dark:border-gray-700 accent-indigo-600 shrink-0"
                      />
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={product.name}
                          className="w-11 h-11 rounded-xl object-cover bg-gray-100 dark:bg-gray-800 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <CubeIcon className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
                          {product.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs mt-0.5">
                          <span className="font-extrabold text-gray-800 dark:text-gray-200">
                            {currency} {Number(price).toLocaleString()}
                          </span>
                          <span
                            className={`font-bold ${
                              stock <= 0
                                ? "text-rose-600"
                                : stock <= reorder
                                  ? "text-amber-600"
                                  : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          >
                            {stock} in stock
                          </span>
                          <span className="text-gray-400 hidden sm:inline">
                            • {product.category?.displayName || "General"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          openModal(
                            product.productItem || product,
                            setShowRestockProductModal
                          )
                        }
                        title="Restock"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-xs font-bold hover:bg-emerald-100"
                      >
                        Restock
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openModal(
                            product.productItem || product,
                            setShowEditProductModal
                          )
                        }
                        title="Edit"
                        className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                      >
                        <PencilSquareIcon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteState({ mode: "SINGLE", product })
                        }
                        title="Delete"
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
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
          <EmptyState
            hasFilters={hasActiveFilters}
            onClearFilters={clearAllFilters}
            onAdd={() => {
              setPrefilledSku("");
              setShowQuickAddModal(true);
            }}
          />
        )}
      </main>

      {/* 5. FLOATING BULK ACTIONS BAR (Mobile-safe wrapping) */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-2xl bg-gray-900 text-white px-4 py-3 rounded-2xl sm:rounded-full shadow-2xl border border-gray-700/80 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold pl-1">
            {selectedIds.size} selected
          </span>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowBulkPriceModal(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full text-xs font-bold transition-colors"
            >
              <CurrencyDollarIcon className="w-3.5 h-3.5" />
              Price Adjust
            </button>
            <button
              type="button"
              onClick={handleBulkPublish}
              disabled={isPublishingBulk}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full text-xs font-bold transition-colors disabled:opacity-50"
            >
              {isPublishingBulk ? (
                <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RocketLaunchIcon className="w-3.5 h-3.5 text-amber-300" />
              )}
              Publish
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteState({ mode: "BULK" })}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-full text-xs font-bold transition-colors"
            >
              <TrashIcon className="w-3.5 h-3.5" />
              Delete
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="p-1.5 text-gray-400 hover:text-white rounded-full"
              aria-label="Cancel selection"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 6. MOBILE FLOATING ACTION BUTTON (FAB) SPEED DIAL */}
      <div className="sm:hidden fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2">
        {fabOpen && (
          <div className="flex flex-col items-end gap-2 mb-1">
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                setShowCameraScanner(true);
              }}
              className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 shadow-lg border border-gray-200 dark:border-gray-700 text-xs font-bold"
            >
              Scan Barcode
              <CameraIcon className="w-4 h-4 text-indigo-600" />
            </button>
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                setShowBulkImportModal(true);
              }}
              className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 shadow-lg border border-gray-200 dark:border-gray-700 text-xs font-bold"
            >
              Bulk CSV Import
              <TableCellsIcon className="w-4 h-4 text-emerald-600" />
            </button>
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                setSelectedProduct(null);
                setShowAddProductModal(true);
              }}
              className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 shadow-lg border border-gray-200 dark:border-gray-700 text-xs font-bold"
            >
              Full Product Form
              <PlusIcon className="w-4 h-4 text-indigo-600" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setFabOpen((prev) => !prev)}
          aria-label="Inventory quick actions"
          className={`w-13 h-13 rounded-full shadow-xl flex items-center justify-center transition-transform duration-200 ${
            fabOpen
              ? "bg-gray-900 dark:bg-gray-700 text-white rotate-45"
              : "bg-indigo-600 text-white"
          }`}
        >
          <PlusIcon className="w-6 h-6 stroke-[2.5]" />
        </button>
      </div>

      {/* 7. CLEAN IN-APP DELETE CONFIRMATION MODAL */}
      {confirmDeleteState && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-2xs flex items-end sm:items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 w-full max-w-md rounded-3xl p-6 border border-gray-200 dark:border-gray-800 shadow-2xl space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center">
              <ExclamationTriangleIcon className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-gray-900 dark:text-white">
                {confirmDeleteState.mode === "SINGLE"
                  ? "Delete Inventory Item?"
                  : `Delete ${selectedIds.size} Selected Items?`}
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1">
                {confirmDeleteState.mode === "SINGLE" ? (
                  <>
                    This will permanently remove{" "}
                    <span className="font-bold text-gray-800 dark:text-gray-200">
                      "{confirmDeleteState.product?.name}"
                    </span>{" "}
                    and its associated marketplace listings.
                  </>
                ) : (
                  "This action cannot be undone and will remove all selected products from inventory."
                )}
              </p>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteState(null)}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedDelete}
                disabled={isDeleting}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {isDeleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK ADD MODAL */}
      <QuickProductModal
        isOpen={showQuickAddModal}
        onClose={() => {
          setShowQuickAddModal(false);
          setPrefilledSku("");
        }}
        companyId={companyId}
        categories={categoriesData}
        initialSku={prefilledSku}
        onProductCreated={refreshInventory}
        onPrintLabel={(created) => setBarcodeProduct(created)}
        onOpenDetailedForm={(prefilled) => {
          setSelectedProduct(prefilled);
          setShowAddProductModal(true);
        }}
      />

      {/* BULK IMPORT WIZARD */}
      <BulkImportWizard
        isOpen={showBulkImportModal}
        onClose={() => setShowBulkImportModal(false)}
        companyId={companyId}
        onImportComplete={refreshInventory}
      />

      {/* FULL & OPERATION MODALS */}
      <ModalManager
        states={{
          showAddProductModal,
          setShowAddProductModal,
          showEditProductModal,
          setShowEditProductModal,
          showRestockProductModal,
          setShowRestockProductModal,
          showAssignProductModal,
          setShowAssignProductModal,
          showReturnProductModal,
          setShowReturnProductModal,
          showAddToMarketProductModal,
          setShowAddToMarketProductModal,
        }}
        data={{ companyId, categoriesData, agentsData, selectedProduct }}
        refreshInventory={refreshInventory}
      />

      {/* BARCODE & SHELF LABEL MODAL */}
      <ProductBarcodeModal
        isOpen={!!barcodeProduct}
        onClose={() => setBarcodeProduct(null)}
        product={barcodeProduct}
        companyId={companyId}
        companyName={companyName}
        currency={currency}
      />

      {/* BULK PRICE ADJUST MODAL */}
      <BulkPriceAdjustModal
        isOpen={showBulkPriceModal}
        onClose={() => setShowBulkPriceModal(false)}
        selectedProducts={filteredProducts.filter((p) => selectedIds.has(p.id))}
        companyId={companyId}
        onSuccess={() => {
          setSelectedIds(new Set());
          refreshInventory();
        }}
      />

      {/* SOCIAL & SEO PREVIEW MODAL */}
      {previewProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-2xs">
          <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-100 dark:border-gray-800 max-w-2xl w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <ShareIcon className="w-5 h-5 text-indigo-600" />
                Marketplace & Social Channel Preview
              </h3>
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>
            <SocialSeoPreview
              title={previewProduct.name}
              description={
                previewProduct.description ||
                previewProduct.productItem?.description ||
                ""
              }
              price={
                previewProduct.sellingPrice ||
                previewProduct.productItem?.sellingPrice ||
                0
              }
              imageUrl={
                previewProduct.images?.[0]?.url ||
                previewProduct.productItem?.images?.[0]?.url ||
                (typeof previewProduct.images?.[0] === "string"
                  ? previewProduct.images[0]
                  : undefined)
              }
              stock={
                previewProduct.companyStock ??
                previewProduct.productItem?.companyStock ??
                (previewProduct as any).quantity ??
                0
              }
            />
          </div>
        </div>
      )}

      {/* CAMERA BARCODE SCANNER MODAL */}
      <POSCameraBarcodeScannerModal
        isOpen={showCameraScanner}
        onClose={() => setShowCameraScanner(false)}
        onScan={(barcode) => {
          setShowCameraScanner(false);
          handleBarcodeScanned(barcode);
        }}
      />

      {/* STOCK ADJUSTMENT & MOVEMENT LEDGER MODAL */}
      <StockAdjustmentLedgerModal
        isOpen={ledgerModalState.isOpen}
        onClose={() =>
          setLedgerModalState((prev) => ({ ...prev, isOpen: false }))
        }
        companyId={companyId}
        product={ledgerModalState.product}
        initialTab={ledgerModalState.tab}
        onSuccess={refreshInventory}
      />

      {/* MANAGE SUPPLIERS MODAL */}
      <ManageSuppliersModal
        isOpen={showManageSuppliersModal}
        onClose={() => setShowManageSuppliersModal(false)}
        companyId={companyId}
        onSuppliersChanged={refreshInventory}
      />
    </div>
  );
}

// --- SUB-COMPONENTS ---

export function InventoryCard({
  product,
  currency = "KES",
  isSelected,
  onToggleSelect,
  onInlineUpdate,
  onBarcode,
  onPreview,
  onEdit,
  onDelete,
  onRestock,
  onAssign,
  onReturn,
  onMarket,
  onAdjust,
}: any) {
  const currentStock = Number(product.companyStock || 0);
  const reorderThreshold = Number(
    product.reorderThreshold ?? product.productItem?.reorderThreshold ?? 10
  );
  const stockRatio = Math.min(
    Math.round((currentStock / Math.max(currentStock + 50, 1)) * 100),
    100
  );

  const isMarketplaceActive =
    product.productItem?.showOnGhuba ||
    (product.productItem?.marketplaceListings &&
      product.productItem.marketplaceListings.length > 0) ||
    (product.marketplaceListings && product.marketplaceListings.length > 0);

  const thumbnail =
    product.images?.[0]?.url ||
    product.productItem?.images?.[0]?.url ||
    (typeof product.images?.[0] === "string" ? product.images[0] : null);

  const currentPrice =
    product.productItem?.sellingPrice ||
    product?.sellingPrice ||
    product?.salesPrice ||
    0;
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [priceInput, setPriceInput] = useState<string>(String(currentPrice));

  useEffect(() => {
    setPriceInput(String(currentPrice));
  }, [currentPrice]);

  const savePrice = () => {
    const val = parseFloat(priceInput);
    if (!isNaN(val) && val >= 0 && val !== currentPrice) {
      onInlineUpdate(product.id, "sellingPrice", val);
    }
    setIsEditingPrice(false);
  };

  const [isEditingStock, setIsEditingStock] = useState(false);
  const [stockInput, setStockInput] = useState<string>(String(currentStock));

  useEffect(() => {
    setStockInput(String(currentStock));
  }, [currentStock]);

  const saveStock = () => {
    const val = parseInt(stockInput, 10);
    if (!isNaN(val) && val >= 0 && val !== currentStock) {
      onInlineUpdate(product.id, "companyStock", val);
    }
    setIsEditingStock(false);
  };

  const stepStock = (delta: number) => {
    const nextVal = Math.max(0, currentStock + delta);
    if (nextVal !== currentStock) {
      onInlineUpdate(product.id, "companyStock", nextVal);
    }
  };

  const categoryName =
    product.category?.displayName || product?.category?.name || "General";
  const costPrice = product.productItem?.costPrice || product?.costPrice || 0;

  const stockBadge =
    currentStock <= 0
      ? {
          text: "Out of Stock",
          cls: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
          bar: "bg-rose-500",
        }
      : currentStock <= reorderThreshold
        ? {
            text: "Low Stock",
            cls: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
            bar: "bg-amber-500",
          }
        : {
            text: "In Stock",
            cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
            bar: "bg-indigo-600 dark:bg-indigo-500",
          };

  return (
    <article
      className={`bg-white dark:bg-gray-900 rounded-2xl border transition-all duration-200 shadow-2xs hover:shadow-md flex flex-col justify-between overflow-hidden ${
        isSelected
          ? "border-indigo-600 ring-2 ring-indigo-500/15 dark:border-indigo-500"
          : "border-gray-200/80 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700"
      }`}
    >
      {/* Card Header */}
      <div className="p-4 sm:p-5 pb-3.5 border-b border-gray-100 dark:border-gray-800/80">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={onToggleSelect}
              aria-label={`Select ${product.name}`}
              className="mt-1 w-4 h-4 text-indigo-600 rounded border-gray-300 dark:border-gray-700 accent-indigo-600 shrink-0 cursor-pointer"
            />

            {thumbnail && (
              <img
                src={thumbnail}
                alt={product.name}
                loading="lazy"
                className="w-11 h-11 rounded-xl object-cover bg-gray-100 dark:bg-gray-800 shrink-0 border border-gray-100 dark:border-gray-800"
              />
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-2 py-0.5 rounded-md truncate max-w-[130px]">
                  {categoryName}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${stockBadge.cls}`}
                >
                  {stockBadge.text}
                </span>
              </div>

              <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white leading-snug line-clamp-1">
                {product.name}
              </h3>

              {(product.supplierName || product.productItem?.supplierName) && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium flex items-center gap-1 mt-0.5 truncate">
                  <BuildingStorefrontIcon className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {product.supplierName || product.productItem?.supplierName}
                  </span>
                </p>
              )}
            </div>
          </div>

          {/* Utility Icon Buttons */}
          <div className="flex items-center gap-0.5 text-gray-400 shrink-0">
            <button
              type="button"
              onClick={onPreview}
              className="p-1.5 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition-colors"
              title="Social & SEO Preview"
            >
              <ShareIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onBarcode}
              className="p-1.5 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-colors"
              title="Barcode / Shelf Label"
            >
              <QrCodeIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="p-1.5 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
              title="Edit Product"
            >
              <PencilSquareIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="p-1.5 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
              title="Delete Product"
            >
              <TrashIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Price Row */}
        <div className="mt-3 pt-2.5 border-t border-gray-100/80 dark:border-gray-800/60 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-gray-500 dark:text-gray-400 font-medium">
              Price:
            </span>
            {isEditingPrice ? (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") savePrice();
                    if (e.key === "Escape") {
                      setPriceInput(String(currentPrice));
                      setIsEditingPrice(false);
                    }
                  }}
                  autoFocus
                  className="w-24 px-2 py-0.5 text-xs font-bold bg-white dark:bg-gray-800 border border-indigo-500 rounded-md focus:outline-none"
                />
                <button
                  type="button"
                  onClick={savePrice}
                  className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                >
                  <CheckIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPriceInput(String(currentPrice));
                    setIsEditingPrice(false);
                  }}
                  className="p-1 text-gray-400 hover:bg-gray-100 rounded"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditingPrice(true)}
                className="font-extrabold text-gray-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                title="Click to edit selling price inline"
              >
                <span>
                  {currency} {Number(currentPrice).toLocaleString()}
                </span>
                <PencilSquareIcon className="w-3 h-3 text-gray-400" />
              </button>
            )}
          </div>

          <span className="text-[11px] text-gray-400 font-medium">
            Cost: {currency} {Number(costPrice).toLocaleString()}
          </span>
        </div>
      </div>

      {/* Stock Control & Metrics */}
      <div className="p-4 sm:p-5 space-y-3.5">
        <div className="bg-slate-50 dark:bg-gray-800/50 rounded-xl p-3 border border-gray-100 dark:border-gray-800">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
              Company Stock
            </span>

            {isEditingStock ? (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={stockInput}
                  onChange={(e) => setStockInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveStock();
                    if (e.key === "Escape") {
                      setStockInput(String(currentStock));
                      setIsEditingStock(false);
                    }
                  }}
                  autoFocus
                  className="w-16 px-2 py-0.5 text-xs font-bold bg-white dark:bg-gray-800 border border-indigo-500 rounded-md focus:outline-none"
                />
                <button
                  type="button"
                  onClick={saveStock}
                  className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                >
                  <CheckIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStockInput(String(currentStock));
                    setIsEditingStock(false);
                  }}
                  className="p-1 text-gray-400 hover:bg-gray-100 rounded"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stepStock(-1)}
                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 font-bold hover:bg-gray-100 transition-colors"
                  title="Decrease stock by 1"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingStock(true)}
                  className="text-gray-900 dark:text-white font-extrabold text-sm hover:text-indigo-600 px-1.5 py-0.5 rounded"
                  title="Click to type stock quantity"
                >
                  {currentStock}{" "}
                  <span className="text-[11px] font-medium text-gray-400">
                    units
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => stepStock(1)}
                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 font-bold hover:bg-gray-100 transition-colors"
                  title="Increase stock by 1"
                >
                  +
                </button>
              </div>
            )}
          </div>

          <div className="h-1.5 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
            <div
              className={`h-full ${stockBadge.bar} rounded-full transition-all duration-300`}
              style={{ width: `${stockRatio}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-center">
          <div className="bg-slate-50/80 dark:bg-gray-800/40 rounded-xl p-2 border border-gray-100 dark:border-gray-800">
            <p className="text-[10px] font-bold text-gray-400 uppercase">
              Agent Stock
            </p>
            <p className="text-sm font-extrabold text-purple-600 dark:text-purple-400 mt-0.5">
              {Number(product.agentStock || 0).toLocaleString()}
            </p>
          </div>
          <div className="bg-slate-50/80 dark:bg-gray-800/40 rounded-xl p-2 border border-gray-100 dark:border-gray-800">
            <p className="text-[10px] font-bold text-gray-400 uppercase">
              Units Sold
            </p>
            <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {Number(product.sales || 0).toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      {/* Footer Quick Actions */}
      <div className="px-4 pb-4">
        <div className="grid grid-cols-5 gap-1.5">
          <QuickActionButton
            icon={<ArrowPathIcon className="w-4 h-4" />}
            label="Restock"
            onClick={onRestock}
            variant="emerald"
          />
          <QuickActionButton
            icon={<UserPlusIcon className="w-4 h-4" />}
            label="Assign"
            onClick={onAssign}
            variant="blue"
          />
          <QuickActionButton
            icon={<ArrowUturnLeftIcon className="w-4 h-4" />}
            label="Return"
            onClick={onReturn}
            variant="amber"
          />
          <QuickActionButton
            icon={<ClipboardDocumentCheckIcon className="w-4 h-4" />}
            label="Adjust"
            onClick={onAdjust}
            variant="indigo"
          />
          <QuickActionButton
            icon={<ShoppingBagIcon className="w-4 h-4" />}
            label={isMarketplaceActive ? "Market" : "Publish"}
            onClick={onMarket}
            variant="indigo"
          />
        </div>
      </div>
    </article>
  );
}

function QuickActionButton({
  icon,
  label,
  onClick,
  variant,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  variant: "emerald" | "blue" | "amber" | "indigo";
}) {
  const variantStyles = {
    emerald:
      "text-emerald-700 bg-emerald-50/90 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-400 dark:hover:bg-emerald-900/50",
    blue: "text-blue-700 bg-blue-50/90 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-400 dark:hover:bg-blue-900/50",
    amber:
      "text-amber-700 bg-amber-50/90 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-400 dark:hover:bg-amber-900/50",
    indigo:
      "text-indigo-700 bg-indigo-50/90 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-400 dark:hover:bg-indigo-900/50",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl font-semibold text-xs transition-colors gap-1 ${variantStyles[variant]}`}
    >
      {icon}
      <span className="text-[10px] tracking-tight truncate w-full text-center">
        {label}
      </span>
    </button>
  );
}

function StatMiniCard({
  title,
  value,
  icon,
  color,
  active,
  onClick,
}: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
  active?: boolean;
  onClick?: () => void;
}) {
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`min-w-[155px] lg:min-w-0 snap-start text-left bg-white dark:bg-gray-900 p-4 rounded-2xl border transition-all flex items-center gap-3 ${
        active
          ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-2xs"
          : "border-gray-200/80 dark:border-gray-800"
      } ${onClick ? "cursor-pointer hover:border-gray-300 dark:hover:border-gray-700" : ""}`}
    >
      <div className={`p-2.5 rounded-xl shrink-0 ${color}`}>{icon}</div>
      <div className="min-w-0">
        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider truncate">
          {title}
        </p>
        <p className="text-base sm:text-lg font-black text-gray-900 dark:text-white truncate mt-0.5">
          {value}
        </p>
      </div>
    </Wrapper>
  );
}

function EmptyState({
  hasFilters,
  onClearFilters,
  onAdd,
}: {
  hasFilters: boolean;
  onClearFilters: () => void;
  onAdd: () => void;
}) {
  return (
    <div className="text-center py-16 px-4 bg-white dark:bg-gray-900 rounded-3xl border border-dashed border-gray-200 dark:border-gray-800">
      <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3.5">
        <CubeIcon className="w-7 h-7" />
      </div>
      <h3 className="text-base sm:text-lg font-extrabold text-gray-900 dark:text-white">
        {hasFilters ? "No matching inventory items" : "No inventory items yet"}
      </h3>
      <p className="text-xs sm:text-sm text-gray-500 max-w-sm mx-auto mt-1 mb-6">
        {hasFilters
          ? "Try adjusting your search keywords, stock status, or category filter."
          : "Add your first product quickly or import your catalog via CSV."}
      </p>
      <div className="flex items-center justify-center gap-2.5 flex-wrap">
        {hasFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="px-4 py-2.5 bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 rounded-xl text-xs font-bold hover:bg-gray-200 transition-colors"
          >
            Reset Filters
          </button>
        )}
        <button
          type="button"
          onClick={onAdd}
          className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
        >
          + Quick Add Product
        </button>
      </div>
    </div>
  );
}

function ModalManager({ states, data, refreshInventory }: any) {
  return (
    <>
      {states.showAddProductModal && (
        <AddProductModal
          showRequestProductModal={states.showAddProductModal}
          setShowRequestProductModal={states.setShowAddProductModal}
          categories={data.categoriesData}
          companyId={data.companyId}
          product={data.selectedProduct}
          refreshInventory={refreshInventory}
        />
      )}
      {states.showEditProductModal && data.selectedProduct && (
        <AddProductModal
          showRequestProductModal={states.showEditProductModal}
          setShowRequestProductModal={states.setShowEditProductModal}
          categories={data.categoriesData}
          companyId={data.companyId}
          product={data.selectedProduct}
          refreshInventory={refreshInventory}
        />
      )}
      {states.showRestockProductModal && data.selectedProduct && (
        <RestockProductModal
          showRestockProductModal={states.showRestockProductModal}
          setShowRestockProductModal={states.setShowRestockProductModal}
          product={data.selectedProduct}
          companyId={data.companyId}
          refreshInventory={refreshInventory}
        />
      )}
      {states.showAssignProductModal && data.selectedProduct && (
        <AssignProductModal
          showAssignProductModal={states.showAssignProductModal}
          setShowAssignProductModal={states.setShowAssignProductModal}
          product={data.selectedProduct}
          companyId={data.companyId}
          agents={data.agentsData}
          refreshInventory={refreshInventory}
        />
      )}
      {states.showReturnProductModal && data.selectedProduct && (
        <ReturnProductModal
          showReturnProductModal={states.showReturnProductModal}
          setShowReturnProductModal={states.setShowReturnProductModal}
          product={data.selectedProduct}
          companyId={data.companyId}
          refreshInventory={refreshInventory}
        />
      )}
      {states.showAddToMarketProductModal && data.selectedProduct && (
        <AddToProductMarketModal
          showRequestProductModal={states.showAddToMarketProductModal}
          setShowRequestProductModal={states.setShowAddToMarketProductModal}
          categories={data.categoriesData}
          product={data.selectedProduct}
          companyId={data.companyId}
          locations={[]}
          refreshInventory={refreshInventory}
        />
      )}
    </>
  );
}