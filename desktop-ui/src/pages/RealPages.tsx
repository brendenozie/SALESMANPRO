import React, { Suspense, useEffect, useState } from "react";
import { useLocation, Link } from "react-router-dom";
import EcomDashboardClient from "@/components/admin/EcomDashboardClient";
import StorePOSPageClient from "@/app/admin/[slug]/storepos/StorePOSPageClient";
import AdminInventoryClient from "@/app/admin/[slug]/inventory/AdminInventoryClient";
const MarketplaceClientInventoryClient = React.lazy(
  () => import("@/app/admin/[slug]/mymarketplace/ClientInventoryClient")
);
import { localFetch, DashboardSummary, ProductItem, openCloudWeb } from "../lib/localApi";
import { useRuntime } from "../context/RuntimeContext";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { DashboardPage } from "./DashboardPage";
import { PosPage } from "./PosPage";
import { InventoryPage } from "./InventoryPage";

export function RealDashboardWrapper() {
  const { session } = useRuntime();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    localFetch<{ summary: DashboardSummary }>("/api/local/dashboard/summary")
      .then((d) => setSummary(d.summary))
      .catch(() => null)
      .finally(() => setLoaded(true));
  }, [session?.company?.id]);

  if (!loaded) {
    return <div className="p-8 text-center text-sm text-slate-400">Loading SalesmanPro Dashboard...</div>;
  }

  const slug = session?.company?.slug || session?.company?.id || "store";
  return (
    <ErrorBoundary fallback={<DashboardPage />}>
      <EcomDashboardClient
        slug={slug}
        companyId={session?.company?.id || slug}
        companyName={session?.company?.name || "SalesmanPro Store"}
        currency="KES"
        totalProducts={summary?.totalProducts ?? 0}
        todaySales={summary?.todaySalesTotal ?? 0}
        completedOrdersToday={summary?.todayOrderCount ?? 0}
        averageOrderValueToday={
          summary && summary.todayOrderCount > 0 ? summary.todaySalesTotal / summary.todayOrderCount : 0
        }
        totalRevenueMonth={summary?.todaySalesTotal ?? 0}
        totalClients={summary?.totalCustomers ?? 0}
        lowStock={summary?.lowStockCount ?? 0}
        hasPaymentConfig={true}
      />
    </ErrorBoundary>
  );
}

export function RealPosWrapper() {
  const { session } = useRuntime();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    localFetch<{ products: ProductItem[] }>("/api/local/pos/products")
      .then((d) => setProducts(d.products || []))
      .catch(() => null)
      .finally(() => setLoaded(true));
  }, [session?.company?.id]);

  if (!loaded) {
    return <div className="p-8 text-center text-sm text-slate-400">Loading Store POS...</div>;
  }

  const companyId = session?.company?.id || "store";
  const mappedProducts = products.map((p) => ({
    id: p.marketplaceListingId || p.id,
    productId: p.id,
    companyId,
    name: p.name,
    sellingPrice: p.sellingPrice,
    finalPrice: p.finalPrice || p.sellingPrice,
    quantity: p.stockQty,
    isAvailable: p.isAvailable,
    barcode: p.barcode || p.id,
    sku: p.sku || p.id.slice(-6).toUpperCase(),
    category: p.categoryName || "General",
    categoryId: p.categoryName || "General",
    productCategoryId: p.categoryName || "General",
    productCategory: { id: p.categoryName || "General", name: p.categoryName || "General" },
    images: [],
    option: [],
  })) as any[];

  const catMap = new Map<string, any>();
  for (const item of mappedProducts) {
    if (!catMap.has(item.categoryId)) {
      catMap.set(item.categoryId, {
        id: item.categoryId,
        companyId,
        categoryId: item.categoryId,
        displayName: item.category,
        icon: "📦",
        sortOrder: catMap.size,
        visible: true,
        subcategories: [],
        allBrands: true,
        categoryName: item.category,
        categorySlug: item.category.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      });
    }
  }

  return (
    <ErrorBoundary fallback={<PosPage />}>
      <StorePOSPageClient
        companyId={companyId}
        initialCategories={Array.from(catMap.values())}
        initialProducts={mappedProducts}
        userId={session?.user?.id || null}
        userName={session?.user?.name || "Operator"}
        totalPages={1}
        currentPage={1}
      />
    </ErrorBoundary>
  );
}

export function RealInventoryWrapper() {
  const { session } = useRuntime();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    localFetch<{ products: ProductItem[] }>("/api/local/pos/products")
      .then((d) => setProducts(d.products || []))
      .catch(() => null)
      .finally(() => setLoaded(true));
  }, [session?.company?.id]);

  if (!loaded) {
    return <div className="p-8 text-center text-sm text-slate-400">Loading Inventory Workspace...</div>;
  }

  const companyId = session?.company?.id || "store";
  const slug = session?.company?.slug || companyId;
  const mappedInventory = products.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.sku || "",
    companyStock: p.stockQty,
    agentStock: 0,
    sales: 0,
    commissionType: "PERCENTAGE",
    commissionRate: 0,
    category: { displayName: p.categoryName || "General" },
    productItem: {
      id: p.id,
      name: p.name,
      sellingPrice: p.sellingPrice,
      finalPrice: p.finalPrice || p.sellingPrice,
      quantity: p.stockQty,
      model: p.sku,
      images: [],
    },
  })) as any[];

  return (
    <ErrorBoundary fallback={<InventoryPage />}>
      <AdminInventoryClient
        companyId={companyId}
        companyName={session?.company?.name || "SalesmanPro Store"}
        slug={slug}
        productsData={mappedInventory}
        initialProducts={mappedInventory}
        categoriesData={[]}
        initialCategories={[]}
        agentsData={[]}
        initialAgents={[]}
      />
    </ErrorBoundary>
  );
}

const OFFLINE_PLACEHOLDER_IMG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 300 200"><rect width="300" height="200" fill="#1e293b"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="14" font-weight="bold">SalesmanPro Product</text></svg>'
  );

export function RealMarketplaceListingsWrapper() {
  const { session } = useRuntime();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    localFetch<{ products: ProductItem[] }>("/api/local/pos/products")
      .then((d) => setProducts(d.products || []))
      .catch(() => null)
      .finally(() => setLoaded(true));
  }, [session?.company?.id]);

  if (!loaded) {
    return <div className="p-8 text-center text-sm text-slate-400">Loading Marketplace Listings...</div>;
  }

  const companyId = session?.company?.id || "store";
  const slug = session?.company?.slug || companyId;

  const catMap = new Map<string, any>();
  const mappedListings = products.map((p: any) => {
    const catName = p.categoryName || "General";
    if (!catMap.has(catName)) {
      catMap.set(catName, {
        id: catName,
        companyId,
        categoryId: catName,
        displayName: catName,
        icon: "📦",
        sortOrder: catMap.size,
        visible: true,
        subcategories: [],
        allBrands: true,
        categoryName: catName,
        categorySlug: catName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      });
    }
    const imgUrl = p.imageRemoteUrl || OFFLINE_PLACEHOLDER_IMG;
    return {
      id: p.marketplaceListingId || p.id,
      productId: p.serverId || p.id,
      companyId,
      name: p.name,
      description: p.sku ? `SKU: ${p.sku}` : "Local offline listing",
      sellingPrice: p.sellingPrice,
      finalPrice: p.finalPrice || p.sellingPrice,
      quantity: p.stockQty,
      isAvailable: p.isAvailable,
      isOnOffer: false,
      isFeatured: false,
      isNewArrival: false,
      category: { id: catName, name: catName, displayName: catName },
      images: [imgUrl],
      option: [],
    };
  }) as any[];

  return (
    <ErrorBoundary fallback={<InventoryPage />}>
      <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Loading Marketplace Listings...</div>}>
        <MarketplaceClientInventoryClient
          companyId={companyId}
          slug={slug}
          productsData={mappedListings}
          categoriesData={Array.from(catMap.values())}
          pagination={{
            page: 1,
            limit: Math.max(50, mappedListings.length),
            total: mappedListings.length,
            totalPages: 1,
          }}
          page={1}
          limit={Math.max(50, mappedListings.length)}
        />
      </Suspense>
    </ErrorBoundary>
  );
}

export function UnmappedRouteBridge() {
  const location = useLocation();
  const { syncStatus } = useRuntime();
  return (
    <div className="max-w-2xl mx-auto my-8 p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
      <div className="text-xs font-bold uppercase tracking-wider text-amber-500">
        Route Compatibility Bridge
      </div>
      <h2 className="text-xl font-black text-slate-900 dark:text-white">
        {location.pathname}
      </h2>
      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
        This administrative module uses server-rendered cloud queries or is queued for full offline migration. You can open it directly in Cloud Web when online, or continue using the core offline modules below.
      </p>
      <div className="flex flex-wrap gap-2 pt-2">
        <button
          onClick={openCloudWeb}
          disabled={!syncStatus?.isOnline}
          className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold disabled:opacity-40"
        >
          {syncStatus?.isOnline ? "Open in Cloud Web" : "Cloud Web Unavailable Offline"}
        </button>
        <Link
          to="/pos"
          className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold"
        >
          Go to Store POS
        </Link>
        <Link
          to="/sync"
          className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold"
        >
          Sync & Backups
        </Link>
      </div>
    </div>
  );
}
