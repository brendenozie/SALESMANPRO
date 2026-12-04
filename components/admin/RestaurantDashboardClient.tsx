"use client";

import React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  TruckIcon,
  ClipboardDocumentCheckIcon,
  CurrencyDollarIcon,
  FireIcon,
  ClockIcon,
  CheckCircleIcon,
  TicketIcon,
  ExclamationTriangleIcon,
  BeakerIcon,
  ShoppingBagIcon,
  Squares2X2Icon,
  TagIcon,
  ChartBarIcon,
  ArrowRightIcon,
} from "@heroicons/react/24/outline";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

interface Task {
  id: string;
  name: string;
  dueDate: string;
  dueTime: string;
  severity?: string;
}

interface DailyOrderVolume {
  hour: string;
  orders: number;
}

interface RevenueTrend {
  day: string;
  revenue: number;
}

interface LowStockItem {
  id: string;
  name: string;
  unit: string;
  currentStock: number;
  minStock: number;
  expiryDate: string | null;
  status: "OUT_OF_STOCK" | "LOW_STOCK" | "EXPIRING";
}

interface BestSeller {
  id: string;
  name: string;
  quantity: number;
  revenue: number;
}

interface RecentOrder {
  id: string;
  trackingNumber: string;
  customerName: string;
  serviceMode: string;
  status: string;
  kitchenStatus: string;
  totalFinalPrice: number;
  createdAt: string;
}

interface RestaurantDashboardData {
  metrics: {
    totalOrders: number;
    ordersToday?: number;
    activeDeliveries: number;
    menuItems: number;
    revenueToday: number;
  };
  business?: {
    totalSales: number;
    revenueToday: number;
    revenueWeek: number;
    revenueMonth: number;
    totalOrders: number;
    ordersToday: number;
    pendingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    averageOrderValue: number;
  };
  operations?: {
    awaitingConfirmation: number;
    kitchenQueued: number;
    kitchenPreparing: number;
    kitchenReady: number;
    activeDeliveries: number;
    delayedOrders: number;
    occupiedTables: number;
    totalTables: number;
  };
  inventoryAlerts?: {
    totalIngredients: number;
    lowStockCount: number;
    outOfStockCount: number;
    expiringSoonCount: number;
    inventoryValuation: number;
    unavailableDishesCount: number;
    lowStockItems: LowStockItem[];
  };
  menuPerformance?: {
    activeProducts: number;
    inactiveProducts: number;
    publishedToMarketplace: number;
    incompletePricingCount: number;
    bestSellers: BestSeller[];
  };
  recentOrders?: RecentOrder[];
  tasks: Task[];
  charts: {
    dailyOrdersVolume: DailyOrderVolume[];
    revenueTrends: RevenueTrend[];
  };
}

const OrderFlowChart: React.FC<{ data: DailyOrderVolume[]; isDark: boolean }> = ({ data, isDark }) => {
  const series = [{ name: "Orders", data: data.map((d) => d.orders) }];
  const options: any = {
    chart: {
      type: "line",
      toolbar: { show: false },
      background: "transparent",
      animations: { enabled: true, easing: "easeinout", speed: 600 },
    },
    stroke: { curve: "stepline", width: 3 },
    colors: ["#ef4444"],
    markers: { size: 4 },
    grid: { borderColor: isDark ? "#334155" : "#e2e8f0", strokeDashArray: 4 },
    xaxis: {
      categories: data.map((d) => d.hour),
      labels: { style: { colors: isDark ? "#94a3b8" : "#64748b" } },
    },
    yaxis: {
      labels: { style: { colors: isDark ? "#94a3b8" : "#64748b" } },
    },
    tooltip: { theme: isDark ? "dark" : "light" },
  };
  return <Chart options={options} series={series} type="line" height={260} />;
};

const RevenueTrendChart: React.FC<{ data: RevenueTrend[]; currency: string; isDark: boolean }> = ({
  data,
  currency,
  isDark,
}) => {
  const series = [{ name: "Revenue", data: data.map((d) => d.revenue) }];
  const options: any = {
    chart: { type: "bar", toolbar: { show: false }, background: "transparent" },
    plotOptions: {
      bar: { borderRadius: 6, columnWidth: "52%" },
    },
    colors: ["#10b981"],
    xaxis: {
      categories: data.map((d) => d.day),
      labels: { style: { colors: isDark ? "#94a3b8" : "#64748b" } },
    },
    yaxis: {
      labels: {
        style: { colors: isDark ? "#94a3b8" : "#64748b" },
        formatter: (val: number) => `${currency} ${Math.round(val).toLocaleString()}`,
      },
    },
    grid: { borderColor: isDark ? "#334155" : "#e2e8f0", strokeDashArray: 4 },
    legend: { show: false },
    tooltip: {
      theme: isDark ? "dark" : "light",
      y: { formatter: (val: number) => `${currency} ${val.toLocaleString()}` },
    },
  };
  return <Chart options={options} series={series} type="bar" height={260} />;
};

type Props = RestaurantDashboardData & {
  slug?: string;
  currency?: string;
};

export default function RestaurantDashboardClient({
  metrics,
  business,
  operations,
  inventoryAlerts,
  menuPerformance,
  recentOrders = [],
  tasks = [],
  charts,
  slug: companySlug,
  currency = "KES",
}: Props) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const base = `/admin/${companySlug || "restaurant-food-delivery"}`;

  const fmtMoney = (n?: number) => `${currency} ${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

  const quickActions = [
    { label: "New POS Order", href: `${base}/pos`, icon: TicketIcon, primary: true },
    { label: "Kitchen (KDS)", href: `${base}/pos/kds`, icon: FireIcon },
    { label: "Restaurant Menu", href: `${base}/menu`, icon: Squares2X2Icon },
    { label: "Product Catalog", href: `${base}/inventory`, icon: ShoppingBagIcon },
    { label: "Recipes & Stock", href: `${base}/recipes`, icon: BeakerIcon },
    { label: "Orders", href: `${base}/orders`, icon: ClipboardDocumentCheckIcon },
    { label: "Marketplace", href: `${base}/mymarketplace`, icon: ChartBarIcon },
    { label: "Categories", href: `${base}/categories`, icon: TagIcon },
  ];

  const kpiCards = [
    {
      title: "Today's Revenue",
      value: fmtMoney(business?.revenueToday ?? metrics?.revenueToday),
      sub: `7d: ${fmtMoney(business?.revenueWeek)} · 30d: ${fmtMoney(business?.revenueMonth)}`,
      icon: CurrencyDollarIcon,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/50 border-emerald-500",
    },
    {
      title: "Orders Today",
      value: business?.ordersToday ?? metrics?.ordersToday ?? 0,
      sub: `All-time: ${business?.totalOrders ?? metrics?.totalOrders ?? 0} · AOV: ${fmtMoney(business?.averageOrderValue)}`,
      icon: ClipboardDocumentCheckIcon,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/50 border-amber-500",
    },
    {
      title: "Kitchen & Delivery",
      value: (operations?.kitchenQueued || 0) + (operations?.kitchenPreparing || 0),
      sub: `Ready: ${operations?.kitchenReady || 0} · Active Deliveries: ${operations?.activeDeliveries ?? metrics?.activeDeliveries ?? 0}`,
      icon: TruckIcon,
      accent: "text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-950/50 border-blue-500",
    },
    {
      title: "Active Menu Items",
      value: menuPerformance?.activeProducts ?? metrics?.menuItems ?? 0,
      sub: `Marketplace: ${menuPerformance?.publishedToMarketplace || 0} · Inactive: ${menuPerformance?.inactiveProducts || 0}`,
      icon: FireIcon,
      accent: "text-rose-600 dark:text-rose-400 bg-rose-100 dark:bg-rose-950/50 border-rose-500",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16 transition-colors">
      <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 space-y-8">
        {/* HEADER + QUICK ACTIONS */}
        <header className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row justify-between gap-4 md:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                Live Restaurant Operations
              </span>
              <h1 className="text-3xl sm:text-4xl font-black mt-2 tracking-tight">Restaurant Control</h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Real-time sales, kitchen workload, inventory alerts, and menu health
              </p>
            </div>
            <div className="text-left md:text-right">
              <p className="text-xs font-bold uppercase text-slate-400">Total Lifetime Sales</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {fmtMoney(business?.totalSales)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pending: {business?.pendingOrders || 0} · Completed: {business?.completedOrders || 0} · Cancelled:{" "}
                {business?.cancelledOrders || 0}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            {quickActions.map((act) => (
              <Link
                key={act.href}
                href={act.href}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
                  act.primary
                    ? "bg-rose-600 hover:bg-rose-700 text-white shadow-sm"
                    : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                }`}
              >
                <act.icon className="w-4 h-4" />
                {act.label}
              </Link>
            ))}
          </div>
        </header>

        {/* PRIMARY KPI CARDS */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {kpiCards.map((card) => (
            <div
              key={card.title}
              className={`p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 border-l-4 ${
                card.accent.split(" ").find((c) => c.startsWith("border-")) || ""
              } shadow-sm`}
            >
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {card.title}
                </h2>
                <div
                  className={`w-9 h-9 rounded-xl ${card.accent
                    .split(" ")
                    .filter((c) => c.startsWith("bg-") || c.startsWith("dark:bg-"))
                    .join(" ")} flex items-center justify-center`}
                >
                  <card.icon
                    className={`w-5 h-5 ${card.accent
                      .split(" ")
                      .filter((c) => c.startsWith("text-") || c.startsWith("dark:text-"))
                      .join(" ")}`}
                  />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-black">{card.value}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">{card.sub}</p>
            </div>
          ))}
        </section>

        {/* OPERATIONS & INVENTORY ALERTS STRIP */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black flex items-center gap-2">
                <FireIcon className="w-5 h-5 text-rose-500" />
                Live Kitchen &amp; Floor Status
              </h3>
              <Link href={`${base}/pos/kds`} className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1">
                Open KDS <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-xl font-black">{operations?.awaitingConfirmation || 0}</p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Awaiting Confirm</p>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40">
                <p className="text-xl font-black text-amber-700 dark:text-amber-300">{operations?.kitchenQueued || 0}</p>
                <p className="text-[11px] font-semibold text-amber-700/80 dark:text-amber-300/80">Queued (KDS)</p>
              </div>
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40">
                <p className="text-xl font-black text-blue-700 dark:text-blue-300">{operations?.kitchenPreparing || 0}</p>
                <p className="text-[11px] font-semibold text-blue-700/80 dark:text-blue-300/80">Preparing</p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
                <p className="text-xl font-black text-emerald-700 dark:text-emerald-300">{operations?.kitchenReady || 0}</p>
                <p className="text-[11px] font-semibold text-emerald-700/80 dark:text-emerald-300/80">Ready</p>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40">
                <p className="text-xl font-black text-rose-700 dark:text-rose-300">{operations?.delayedOrders || 0}</p>
                <p className="text-[11px] font-semibold text-rose-700/80 dark:text-rose-300/80">Delayed (&gt;25m)</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-xl font-black">
                  {operations?.occupiedTables || 0}/{operations?.totalTables || 0}
                </p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Tables Occupied</p>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black flex items-center gap-2">
                <ExclamationTriangleIcon className="w-5 h-5 text-amber-500" />
                Ingredient Inventory &amp; Alerts
              </h3>
              <Link href={`${base}/recipes`} className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1">
                Manage Stock <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40">
                <p className="text-xl font-black text-rose-600 dark:text-rose-400">{inventoryAlerts?.outOfStockCount || 0}</p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Out of Stock</p>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40">
                <p className="text-xl font-black text-amber-600 dark:text-amber-400">{inventoryAlerts?.lowStockCount || 0}</p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Low Stock</p>
              </div>
              <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-950/40">
                <p className="text-xl font-black text-orange-600 dark:text-orange-400">{inventoryAlerts?.expiringSoonCount || 0}</p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Expiring (7d)</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-sm font-black mt-1">{fmtMoney(inventoryAlerts?.inventoryValuation)}</p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Stock Value</p>
              </div>
            </div>
            {(inventoryAlerts?.lowStockItems?.length || 0) > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                {inventoryAlerts!.lowStockItems.slice(0, 3).map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{item.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        item.status === "OUT_OF_STOCK"
                          ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                          : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {item.currentStock} {item.unit} (min {item.minStock})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* CHARTS + OPERATIONAL ALERTS */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-lg font-black mb-4 flex items-center gap-2">
                <FireIcon className="w-5 h-5 text-rose-500" />
                Today&apos;s Order Flow
              </h3>
              <OrderFlowChart data={charts?.dailyOrdersVolume || []} isDark={isDark} />
            </div>

            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-lg font-black mb-4 flex items-center gap-2">
                <CurrencyDollarIcon className="w-5 h-5 text-emerald-500" />
                7-Day Revenue Trend
              </h3>
              <RevenueTrendChart data={charts?.revenueTrends || []} currency={currency} isDark={isDark} />
            </div>
          </div>

          <aside className="space-y-6">
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-lg font-black mb-4">Operational Alerts</h3>
              {tasks.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircleIcon className="w-12 h-12 text-emerald-500 mx-auto opacity-40" />
                  <p className="mt-2 text-sm font-bold text-slate-400">All kitchen systems nominal</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {tasks.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 bg-rose-50 dark:bg-rose-950/30 rounded-xl border-l-4 border-rose-500"
                    >
                      <p className="text-sm font-bold">{t.name}</p>
                      <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                        <ClockIcon className="w-3.5 h-3.5" /> {t.dueTime}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-lg font-black mb-4">Best-Selling Items (30d)</h3>
              {(menuPerformance?.bestSellers?.length || 0) === 0 ? (
                <p className="text-xs text-slate-400">No item sales recorded in the last 30 days.</p>
              ) : (
                <div className="space-y-3">
                  {menuPerformance!.bestSellers.map((item, idx) => (
                    <div key={item.id} className="flex items-center justify-between text-xs">
                      <span className="font-bold truncate pr-2">
                        {idx + 1}. {item.name}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {item.quantity} sold · {fmtMoney(item.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </section>

        {/* RECENT ORDERS */}
        <section className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-black">Recent Orders</h3>
            <Link href={`${base}/orders`} className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline">
              View All Orders →
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="text-sm text-slate-400 py-4">No orders placed yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 uppercase border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-4">Order #</th>
                    <th className="py-2 pr-4">Customer / Table</th>
                    <th className="py-2 pr-4">Mode</th>
                    <th className="py-2 pr-4">Kitchen</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentOrders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="py-2.5 pr-4 font-bold">
                        <Link href={`${base}/orders/${ord.id}`} className="hover:underline text-indigo-600 dark:text-indigo-400">
                          #{ord.trackingNumber}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-4">{ord.customerName}</td>
                      <td className="py-2.5 pr-4">{ord.serviceMode}</td>
                      <td className="py-2.5 pr-4">{ord.kitchenStatus}</td>
                      <td className="py-2.5 pr-4 font-semibold">{ord.status}</td>
                      <td className="py-2.5 text-right font-bold">{fmtMoney(ord.totalFinalPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
