import { useEffect, useState } from "react";
import { Printer, RefreshCw } from "lucide-react";
import { localFetch, OrderRecord, printOrderReceipt } from "../lib/localApi";
import { useRuntime } from "../context/RuntimeContext";

export function OrdersPage() {
  const { session, notify } = useRuntime();
  const [orders, setOrders] = useState<OrderRecord[]>([]);

  const load = async () => {
    try {
      const data = await localFetch<{ orders: OrderRecord[] }>("/api/local/orders");
      setOrders(data.orders || []);
    } catch (err: any) {
      notify(`Orders error: ${err.message}`, "error");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (id: string, orderStatus: string) => {
    try {
      await localFetch(`/api/local/orders/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ orderStatus }),
      });
      notify(`Order status updated to ${orderStatus} (queued for sync)`, "success");
      load();
    } catch (err: any) {
      notify(`Update failed: ${err.message}`, "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-white">Orders & Receipts</h1>
          <p className="text-xs text-slate-400">90-day local history + offline-created sales</p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      <div className="rounded-2xl bg-[#0f172a] border border-slate-800 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
            <tr>
              <th className="p-3">Receipt #</th>
              <th className="p-3">Date</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Total</th>
              <th className="p-3">Status</th>
              <th className="p-3">Sync</th>
              <th className="p-3">Print</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-slate-900/60">
                <td className="p-3 font-bold font-mono text-white">{o.receiptNumber}</td>
                <td className="p-3 text-slate-400">{new Date(o.createdAt).toLocaleString()}</td>
                <td className="p-3 text-slate-200">{o.customerName || "Walk-in"}</td>
                <td className="p-3 text-slate-300">
                  {o.paymentMethod} <span className="text-slate-500">({o.paymentStatus})</span>
                </td>
                <td className="p-3 font-bold text-amber-400">{Number(o.totalAmount).toFixed(2)}</td>
                <td className="p-3">
                  <select
                    value={o.orderStatus}
                    onChange={(e) => updateStatus(o.id, e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white"
                  >
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="PENDING_PAYMENT">PENDING_PAYMENT</option>
                    <option value="DISPATCHED">DISPATCHED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      o.syncStatus === "SYNCED" ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"
                    }`}
                  >
                    {o.syncStatus}
                  </span>
                </td>
                <td className="p-3">
                  <button
                    onClick={() => printOrderReceipt(o, session?.company?.name || "SalesmanPro Store")}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
