"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  WifiIcon,
  ArrowPathIcon,
  ShoppingBagIcon,
  ClipboardDocumentListIcon,
  ArchiveBoxIcon,
  UserGroupIcon,
  AcademicCapIcon,
  BuildingStorefrontIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";

interface OfflineQuickLink {
  title: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

const QUICK_LINKS: OfflineQuickLink[] = [
  {
    title: "Point of Sale (POS)",
    description: "Process sales, manage cart, and print provisional receipts locally.",
    href: "/admin/storepos",
    icon: ShoppingBagIcon,
    color: "from-amber-500 to-orange-600",
  },
  {
    title: "Inventory & Stock",
    description: "Inspect cached stock levels and log permitted offline adjustments.",
    href: "/admin/inventory",
    icon: ArchiveBoxIcon,
    color: "from-blue-500 to-indigo-600",
  },
  {
    title: "Orders & Invoices",
    description: "Review cached orders and inspect pending offline transactions.",
    href: "/admin/orders",
    icon: ClipboardDocumentListIcon,
    color: "from-emerald-500 to-teal-600",
  },
  {
    title: "Customer Directory",
    description: "Access cached client profiles and register new customers locally.",
    href: "/admin/customers",
    icon: UserGroupIcon,
    color: "from-purple-500 to-violet-600",
  },
  {
    title: "School Attendance & Rosters",
    description: "Take class attendance and review cached student profiles.",
    href: "/admin/attendance",
    icon: AcademicCapIcon,
    color: "from-cyan-500 to-blue-600",
  },
  {
    title: "Ghuba Marketplace Store",
    description: "Browse cached merchant catalog listings and prepare draft carts.",
    href: "/ghuba/store",
    icon: BuildingStorefrontIcon,
    color: "from-rose-500 to-pink-600",
  },
];

export default function OfflineFallbackPage() {
  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [lastOnlineAt, setLastOnlineAt] = useState<string | null>(null);
  const [pendingOpsCount, setPendingOpsCount] = useState<number>(0);
  const [cachedTenantSlug, setCachedTenantSlug] = useState<string>("");

  useEffect(() => {
    if (typeof window === "undefined") return;

    setIsOnline(navigator.onLine);
    setLastOnlineAt(localStorage.getItem("salesmanpro_last_sync_at") || null);

    // Retrieve last used store slug from local storage
    const storedSlug =
      localStorage.getItem("salesmanpro_last_store_slug") ||
      localStorage.getItem("sp_last_active_slug") ||
      "";
    setCachedTenantSlug(storedSlug);

    // If no slug cached, attempt to discover the user's active store
    if (!storedSlug) {
      fetch("/api/stores")
        .then((res) => res.json())
        .then((data) => {
          if (data && Array.isArray(data.data) && data.data.length > 0) {
            const firstSlug = data.data[0].slug;
            if (firstSlug) {
              setCachedTenantSlug(firstSlug);
              localStorage.setItem("salesmanpro_last_store_slug", firstSlug);
            }
          }
        })
        .catch(() => {});
    }

    // Query pending operations from IndexedDB
    try {
      const req = indexedDB.open("SalesmanPro_POS_Offline", 1);
      req.onsuccess = () => {
        const db = req.result;
        if (db.objectStoreNames.contains("pendingOrders")) {
          const tx = db.transaction("pendingOrders", "readonly");
          const store = tx.objectStore("pendingOrders");
          const countReq = store.count();
          countReq.onsuccess = () => setPendingOpsCount(countReq.result || 0);
        }
      };
    } catch {
      // non-blocking
    }

    const handleOnline = () => {
      setIsOnline(true);
      window.location.reload();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleRetry = async () => {
    setIsChecking(true);
    try {
      const res = await fetch("/api/pos/health", {
        method: "GET",
        cache: "no-store",
      }).catch(() => null);

      if (res && res.ok) {
        setIsOnline(true);
        window.location.reload();
        return;
      }
    } finally {
      setIsChecking(false);
    }
  };

  const resolveHref = (basePath: string) => {
    if (cachedTenantSlug && basePath.startsWith("/admin/")) {
      const subPath = basePath.replace("/admin/", "");
      return `/admin/${cachedTenantSlug}/${subPath}`;
    }
    if (!cachedTenantSlug && basePath.startsWith("/admin/")) {
      return `/stores`; // Direct user to store selector if no slug is cached
    }
    return basePath;
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-8 font-sans selection:bg-amber-500 selection:text-black">
      {/* Top Banner */}
      <header className="max-w-5xl mx-auto w-full pt-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
              <WifiIcon className="w-6 h-6 stroke-2" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                SalesmanPro Offline Workspace
                <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-amber-500/10 border border-amber-500/30 text-amber-400">
                  Autonomous Edge
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                You are currently disconnected from cloud services. Supported workspaces remain locally operational.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <Link
              href="/stores"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 text-xs font-bold transition-all shadow-md shadow-amber-500/20"
            >
              <BuildingStorefrontIcon className="w-4 h-4 stroke-[2.5]" />
              <span>Go to Stores Hub</span>
            </Link>
            <button
              onClick={handleRetry}
              disabled={isChecking}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 border border-slate-700 text-xs font-semibold text-white transition-all shadow-sm"
            >
              <ArrowPathIcon className={`w-4 h-4 ${isChecking ? "animate-spin" : ""}`} />
              {isChecking ? "Checking Connection..." : "Check Connection"}
            </button>
            <button
              onClick={() => window.history.back()}
              className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 transition-all"
            >
              Go Back
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto w-full my-8">
        {/* Telemetry Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${isOnline ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
            <div>
              <div className="text-xs text-slate-400 font-medium">Network Status</div>
              <div className="text-sm font-bold text-white">
                {isOnline ? "Online (Connected)" : "Offline (Local Storage Active)"}
              </div>
            </div>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex items-center gap-3">
            <ExclamationTriangleIcon className="w-5 h-5 text-amber-400" />
            <div>
              <div className="text-xs text-slate-400 font-medium">Pending Sync Operations</div>
              <div className="text-sm font-bold text-amber-400">
                {pendingOpsCount} queued transactions
              </div>
            </div>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex items-center gap-3">
            <CheckCircleIcon className="w-5 h-5 text-blue-400" />
            <div>
              <div className="text-xs text-slate-400 font-medium">Last Known Online Sync</div>
              <div className="text-sm font-bold text-slate-200">
                {lastOnlineAt ? new Date(lastOnlineAt).toLocaleString() : "Cached Session Active"}
              </div>
            </div>
          </div>
        </div>

        {/* Workspace Quick Launch Cards */}
        <div className="mb-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
              Available Offline Workspaces
            </h2>
            {cachedTenantSlug ? (
              <div className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                <span>Active Terminal Store:</span>
                <span className="text-amber-400 font-mono font-bold bg-amber-500/10 px-2.5 py-0.5 rounded-full border border-amber-500/20">
                  {cachedTenantSlug}
                </span>
                <Link href="/stores" className="text-indigo-400 hover:underline ml-1">
                  (Switch Store)
                </Link>
              </div>
            ) : (
              <Link href="/stores" className="text-xs font-bold text-amber-400 hover:underline">
                No store cached: Open Stores Hub to Select Store →
              </Link>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {QUICK_LINKS.map((link) => {
              const Icon = link.icon;
              const resolvedUrl = resolveHref(link.href);
              return (
                <Link
                  key={link.title}
                  href={resolvedUrl}
                  className="group relative bg-slate-900/80 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/40 flex flex-col justify-between"
                >
                  <div>
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${link.color} flex items-center justify-center text-white mb-4 shadow-md group-hover:scale-105 transition-transform`}
                    >
                      <Icon className="w-5 h-5 stroke-2" />
                    </div>
                    <h3 className="text-base font-bold text-white group-hover:text-amber-400 transition-colors">
                      {link.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      {link.description}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-semibold text-slate-400 group-hover:text-white">
                    <span>Open Workspace</span>
                    <span className="text-amber-400 group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Operating Invariants Info */}
        <div className="bg-slate-900/40 border border-slate-800/60 rounded-xl p-5 text-xs text-slate-400 space-y-2">
          <div className="font-semibold text-slate-300 uppercase tracking-wider text-[11px]">
            Offline Invariants & Fiscal Safeguards
          </div>
          <ul className="list-disc list-inside space-y-1 text-slate-400 leading-relaxed">
            <li>
              All transactions recorded offline are committed to your terminal’s durable local transaction journal before receipts are printed.
            </li>
            <li>
              Provisional offline receipts are clearly identified. Once internet connectivity is restored, transactions automatically synchronize and receive official cloud numbers.
            </li>
            <li>
              Online payment rails (M-Pesa STK push, Paystack, Card gateways) cannot be confirmed offline. Use Cash or Pending/Credit tender for offline sales.
            </li>
          </ul>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-5xl mx-auto w-full pt-4 border-t border-slate-800 text-center text-xs text-slate-500">
        SalesmanPro Unified Offline-First Architecture • Resilient Edge Storage V3
      </footer>
    </div>
  );
}

