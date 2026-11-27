import { useEffect, useState } from "react";
import { localFetch, ProductItem } from "../lib/localApi";
import { useRuntime } from "../context/RuntimeContext";

export function InventoryPage() {
  const { notify, refreshSyncStatus } = useRuntime();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [q, setQ] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);

  const load = async () => {
    try {
      const data = await localFetch<{ products: ProductItem[] }>("/api/local/pos/products");
      setProducts(data.products || []);
    } catch (err: any) {
      notify(`Inventory error: ${err.message}`, "error");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const adjust = async (productId: string, deltaQty: number) => {
    try {
      const res = await localFetch<{ newStockQty: number }>("/api/local/inventory/adjust", {
        method: "POST",
        body: JSON.stringify({ productId, deltaQty, reason: deltaQty > 0 ? "RESTOCK" : "MANUAL_ADJUSTMENT" }),
      });
      notify(`Local stock updated to ${res.newStockQty} (queued for sync)`, "success");
      await load();
      await refreshSyncStatus();
    } catch (err: any) {
      notify(`Adjust failed: ${err.message}`, "error");
    }
  };

  const filtered = products.filter((p) => {
    if (onlyLow && p.stockQty > p.reorderThreshold) return false;
    if (!q.trim()) return true;
    const s = q.toLowerCase();
    return (p.name || "").toLowerCase().includes(s) || (p.sku || "").toLowerCase().includes(s);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-black text-white">Inventory & Delta Stock Ledger</h1>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 bg-[#0f172a] border border-slate-800 px-3 py-2 rounded-xl cursor-pointer">
            <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} />
            Low Stock Only
          </label>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter SKU / name..."
            className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white"
          />
        </div>
      </div>

      <div className="rounded-2xl bg-[#0f172a] border border-slate-800 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
            <tr>
              <th className="p-3">Product</th>
              <th className="p-3">SKU</th>
              <th className="p-3">Category</th>
              <th className="p-3">Price</th>
              <th className="p-3">Local Stock</th>
              <th className="p-3">Delta Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-slate-900/60">
                <td className="p-3 font-bold text-white">{p.name}</td>
                <td className="p-3 text-slate-400 font-mono">{p.sku || "-"}</td>
                <td className="p-3 text-slate-300">{p.categoryName}</td>
                <td className="p-3 font-bold text-amber-400">{Number(p.finalPrice || p.sellingPrice).toFixed(2)}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      p.stockQty <= p.reorderThreshold
                        ? "bg-amber-500/15 text-amber-400"
                        : "bg-emerald-500/15 text-emerald-400"
                    }`}
                  >
                    {p.stockQty}
                  </span>
                </td>
                <td className="p-3 flex gap-1.5">
                  <button
                    onClick={() => adjust(p.id, 10)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-semibold"
                  >
                    +10 Restock
                  </button>
                  <button
                    onClick={() => adjust(p.id, -1)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                  >
                    -1 Adj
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
