import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RefreshCw, ShoppingCart, Package, Users, ShieldCheck, AlertTriangle } from "lucide-react";
import { localFetch, DashboardSummary } from "../lib/localApi";
import { useRuntime } from "../context/RuntimeContext";

export function DashboardPage() {
  const { notify, refreshSyncStatus } = useRuntime();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await localFetch<{ summary: DashboardSummary }>("/api/local/dashboard/summary");
      setSummary(data.summary);
      refreshSyncStatus();
    } catch (err: any) {
      notify(`Dashboard error: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-white tracking-tight">Local Business Dashboard</h1>
          <p className="text-xs text-slate-400">Real-time SQLCipher aggregations — zero internet required</p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800">
          <div className="text-xs text-slate-400 mb-1">Today's Local Sales</div>
          <div className="text-2xl font-black text-white">{(summary?.todaySalesTotal ?? 0).toFixed(2)}</div>
          <div className="text-[11px] text-emerald-400 mt-1">Cash: {(summary?.cashSalesTotal ?? 0).toFixed(2)}</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800">
          <div className="text-xs text-slate-400 mb-1">Today's Orders</div>
          <div className="text-2xl font-black text-white">{summary?.todayOrderCount ?? 0}</div>
          <div className="text-[11px] text-amber-400 mt-1">Pending Online: {(summary?.pendingOnlineTotal ?? 0).toFixed(2)}</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800">
          <div className="text-xs text-slate-400 mb-1">Catalog & Stock Health</div>
          <div className="text-2xl font-black text-white">{summary?.totalProducts ?? 0}</div>
          <div className="text-[11px] text-amber-400 mt-1">{summary?.lowStockCount ?? 0} items at/below reorder</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800">
          <div className="text-xs text-slate-400 mb-1">Sync Queue & Conflicts</div>
          <div className="text-2xl font-black text-white">
            {summary?.pendingSyncCount ?? 0}{" "}
            <span className="text-sm font-bold text-slate-500">/</span>{" "}
            <span className={(summary?.openConflictCount ?? 0) > 0 ? "text-rose-400" : "text-emerald-400"}>
              {summary?.openConflictCount ?? 0}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Cursor #{summary?.lastPulledSequence ?? 0}</div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <Link
          to="/pos"
          className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 to-orange-500/5 border border-amber-500/30 hover:border-amber-400 transition flex items-center gap-3.5"
        >
          <div className="p-3 rounded-xl bg-amber-500 text-black"><ShoppingCart className="w-5 h-5" /></div>
          <div>
            <div className="font-bold text-sm text-white">Open Point of Sale</div>
            <div className="text-xs text-slate-400">Scan barcodes, tender cash, print receipts offline</div>
          </div>
        </Link>
        <Link
          to="/inventory"
          className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 hover:border-blue-500/50 transition flex items-center gap-3.5"
        >
          <div className="p-3 rounded-xl bg-blue-500/15 text-blue-400"><Package className="w-5 h-5" /></div>
          <div>
            <div className="font-bold text-sm text-white">Manage Stock Ledger</div>
            <div className="text-xs text-slate-400">Restock & delta adjustments with conflict protection</div>
          </div>
        </Link>
        <Link
          to="/customers"
          className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 hover:border-emerald-500/50 transition flex items-center gap-3.5"
        >
          <div className="p-3 rounded-xl bg-emerald-500/15 text-emerald-400"><Users className="w-5 h-5" /></div>
          <div>
            <div className="font-bold text-sm text-white">Customer Directory ({summary?.totalCustomers ?? 0})</div>
            <div className="text-xs text-slate-400">Search & register customers offline</div>
          </div>
        </Link>
      </div>

      <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-300 leading-relaxed">
          <strong className="text-white">Independent Local-First Guarantees Active:</strong> Every sale, inventory delta, customer, expense, booking, school fee, and clinic visit is committed atomically to your AES-256 encrypted SQLCipher database and tamper-evident hash-chained audit log before synchronization. Online gateways (M-Pesa/Paystack/Stripe) remain strictly <code className="text-amber-300">PENDING_ONLINE</code> until independently verified by SalesmanPro Cloud.
        </div>
      </div>

      {(summary?.openConflictCount ?? 0) > 0 && (
        <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/40 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-xs text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            <span>{summary?.openConflictCount} synchronization conflict(s) require manager review.</span>
          </div>
          <Link to="/sync" className="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-bold">
            Review Conflicts
          </Link>
        </div>
      )}
    </div>
  );
}
