import React, { Suspense, useEffect, useState } from "react";
import { useLocation, Link } from "react-router-dom";
import EcomDashboardClient from "@/components/admin/EcomDashboardClient";
import StorePOSPageClient from "@/app/admin/[slug]/storepos/StorePOSPageClient";
import AdminInventoryClient from "@/app/admin/[slug]/inventory/AdminInventoryClient";
const MarketplaceClientInventoryClient = React.lazy(
  () => import("@/app/admin/[slug]/mymarketplace/ClientInventoryClient")
);
import { localFetch, DashboardSummary, ProductItem, openCloudWeb } from "../lib/localApi";
import { useDomainSnapshots, DomainSnapshotMap } from "../lib/domainSnapshots";
import { useRuntime } from "../context/RuntimeContext";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { DashboardPage } from "./DashboardPage";
import { PosPage } from "./PosPage";
import { InventoryPage } from "./InventoryPage";

function buildNormalizedCategories(
  snapshots: DomainSnapshotMap,
  products: ProductItem[],
  companyId: string,
  includeGhubaFallback = false
) {
  const catMap = new Map<string, any>();

  const upsertCat = (raw: any, sourceOrder = 0) => {
    const nested = raw?.category && typeof raw.category === "object" ? raw.category : null;
    const name = (raw?.displayName || nested?.name || raw?.name || raw?.categoryName || "").trim();
    if (!name) return;
    const key = name.toLowerCase();
    const catId = String(raw?.categoryId || nested?.id || raw?.id || name);
    const rawSubs = Array.isArray(raw?.subcategories) && raw.subcategories.length > 0
      ? raw.subcategories
      : Array.isArray(nested?.subcategories)
        ? nested.subcategories
        : [];
    const subs = rawSubs
      .map((s: any) =>
        typeof s === "string"
          ? { id: s, name: s, slug: s.toLowerCase().replace(/[^a-z0-9]+/g, "-") }
          : s && typeof s === "object" && s.name
            ? s
            : null
      )
      .filter(Boolean);
    const rawBrands = Array.isArray(raw?.allBrands) && raw.allBrands.length > 0
      ? raw.allBrands
      : Array.isArray(raw?.brands) && raw.brands.length > 0
        ? raw.brands
        : Array.isArray(nested?.allBrands)
          ? nested.allBrands
          : [];
    const brands = rawBrands.filter((b: any) => typeof b === "string" && b.trim().length > 0);

    if (!catMap.has(key)) {
      catMap.set(key, {
        id: String(raw?.id || catId),
        companyId,
        categoryId: catId,
        displayName: name,
        icon: raw?.icon || nested?.icon || "📦",
        image: raw?.image || nested?.image || null,
        sortOrder: typeof raw?.sortOrder === "number" ? raw.sortOrder : sourceOrder,
        visible: raw?.visible !== false,
        subcategories: subs,
        allBrands: brands.length > 0 ? brands : true,
        categoryName: name,
        categorySlug: raw?.slug || nested?.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        category: {
          id: catId,
          name,
          slug: raw?.slug || nested?.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          icon: raw?.icon || nested?.icon || null,
          image: raw?.image || nested?.image || null,
          subcategories: subs,
          allBrands: brands,
        },
      });
    } else {
      const existing = catMap.get(key)!;
      if (existing.subcategories.length === 0 && subs.length > 0) {
        existing.subcategories = subs;
        existing.category.subcategories = subs;
      }
      if ((!Array.isArray(existing.allBrands) || existing.allBrands.length === 0) && brands.length > 0) {
        existing.allBrands = brands;
        existing.category.allBrands = brands;
      }
    }
  };

  const storeCats = snapshots.categories || [];
  storeCats.forEach((c, i) => upsertCat(c, i));

  const prodCats = snapshots.productcategories || [];
  prodCats.forEach((c, i) => upsertCat(c, storeCats.length + i));

  if (includeGhubaFallback) {
    const ghubaCats = snapshots.ghubacategories || [];
    ghubaCats.forEach((c, i) => upsertCat(c, storeCats.length + prodCats.length + i));
  }

  for (const p of products) {
    if (p.categoryName) upsertCat({ displayName: p.categoryName }, catMap.size);
  }

  return Array.from(catMap.values());
}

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
  const companyId = session?.company?.id || "store";
  const { snapshots } = useDomainSnapshots(companyId);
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

  const normalizedCategories = buildNormalizedCategories(snapshots, products, companyId);

  return (
    <ErrorBoundary fallback={<PosPage />}>
      <StorePOSPageClient
        companyId={companyId}
        initialCategories={normalizedCategories}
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
  const companyId = session?.company?.id || "store";
  const { snapshots } = useDomainSnapshots(companyId);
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

  const normalizedCategories = buildNormalizedCategories(snapshots, products, companyId);
  const cachedAgents = (snapshots.salesagents || []).map((a: any) => ({
    id: a.id || "",
    name: a.name || a.fullName || a.email || "Agent",
  }));

  return (
    <ErrorBoundary fallback={<InventoryPage />}>
      <AdminInventoryClient
        companyId={companyId}
        companyName={session?.company?.name || "SalesmanPro Store"}
        slug={slug}
        productsData={mappedInventory}
        initialProducts={mappedInventory}
        categoriesData={normalizedCategories}
        initialCategories={normalizedCategories}
        agentsData={cachedAgents}
        initialAgents={cachedAgents}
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
  const companyId = session?.company?.id || "store";
  const { snapshots } = useDomainSnapshots(companyId);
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

  const normalizedCategories = buildNormalizedCategories(snapshots, products, companyId, true);

  return (
    <ErrorBoundary fallback={<InventoryPage />}>
      <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Loading Marketplace Listings...</div>}>
        <MarketplaceClientInventoryClient
          companyId={companyId}
          slug={slug}
          productsData={mappedListings}
          categoriesData={normalizedCategories}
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
