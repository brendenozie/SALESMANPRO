import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  ReceiptText,
  Users,
  Wallet,
  CalendarClock,
  Stethoscope,
  RefreshCw,
  Wifi,
  WifiOff,
  KeyRound,
  Globe,
  ShieldCheck,
} from "lucide-react";
import { useRuntime } from "../context/RuntimeContext";
import { openCloudWeb } from "../lib/localApi";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/pos", label: "Point of Sale", icon: ShoppingCart },
  { to: "/inventory", label: "Inventory & Stock", icon: Package },
  { to: "/orders", label: "Orders & Receipts", icon: ReceiptText },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/finance", label: "Expenses & Suppliers", icon: Wallet },
  { to: "/operations", label: "Bookings, Staff & School", icon: CalendarClock },
  { to: "/verticals", label: "Clinic, Tables & Comms", icon: Stethoscope },
  { to: "/sync", label: "Sync, Backups & Hardware", icon: RefreshCw },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { session, syncStatus, toast, triggerSyncNow, switchOperatorPin } = useRuntime();
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    const ok = await switchOperatorPin(pinInput.trim());
    if (ok) {
      setPinInput("");
      setPinModalOpen(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#090d16] text-slate-100 overflow-hidden">
      {/* Top Status Header */}
      <header className="h-14 shrink-0 bg-[#0b1120] border-b border-slate-800/90 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="font-black tracking-tight text-base flex items-center gap-1.5">
            <span>SALESMAN</span>
            <span className="text-amber-400">PRO</span>
            <span className="ml-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md bg-amber-500/15 text-amber-400 border border-amber-500/30">
              Local Runtime
            </span>
          </div>
          {session?.company && (
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-400 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-full truncate">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              {session.company.name} • {session.deviceId}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Connectivity Indicator */}
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
              syncStatus?.isOnline
                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                : "bg-amber-500/10 text-amber-400 border-amber-500/30"
            }`}
          >
            {syncStatus?.isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {syncStatus?.isOnline ? "Online" : "Offline Local DB"}
          </span>

          {/* Pending Counter */}
          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-900 border border-slate-800 text-slate-300">
            Pending: <strong className="text-amber-400">{syncStatus?.pendingCount ?? 0}</strong>
          </span>

          {/* Operator PIN Switch */}
          <button
            onClick={() => setPinModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">{session?.user?.name || "Operator"}</span>
          </button>

          {/* Sync Now */}
          <button
            onClick={triggerSyncNow}
            disabled={syncStatus?.isSyncing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncStatus?.isSyncing ? "animate-spin" : ""}`} />
            Sync
          </button>

          {/* Cloud Web Link */}
          <button
            onClick={openCloudWeb}
            title="Open online-only SalesmanPro Web Console"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 transition"
          >
            <Globe className="w-3.5 h-3.5 text-blue-400" />
            <span className="hidden lg:inline">Cloud Web</span>
          </button>
        </div>
      </header>

      {/* Main Shell */}
      <div className="flex flex-1 min-h-0">
        <aside className="w-56 shrink-0 bg-[#0b1120] border-r border-slate-800/90 p-3 flex flex-col gap-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                    isActive
                      ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                      : "text-slate-400 hover:bg-slate-900 hover:text-slate-100 border border-transparent"
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </aside>

        <main className="flex-1 overflow-y-auto p-5">{children}</main>
      </div>

      {/* Staff PIN Switch Modal */}
      {pinModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handlePinSubmit}
            className="w-full max-w-sm bg-[#0f172a] border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-400" /> Switch Staff Operator (Offline PIN)
            </h3>
            <input
              type="password"
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter 4-6 digit staff PIN"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-amber-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
              >
                Switch Operator
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-bold shadow-2xl border ${
            toast.type === "error"
              ? "bg-rose-950/95 border-rose-500/50 text-rose-200"
              : toast.type === "success"
              ? "bg-emerald-950/95 border-emerald-500/50 text-emerald-200"
              : "bg-slate-900/95 border-amber-500/50 text-slate-100"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
