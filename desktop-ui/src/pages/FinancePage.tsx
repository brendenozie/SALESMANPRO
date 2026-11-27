import React, { useEffect, useState } from "react";
import { localFetch } from "../lib/localApi";
import { useRuntime } from "../context/RuntimeContext";

export function FinancePage() {
  const { notify, refreshSyncStatus } = useRuntime();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [cat, setCat] = useState("Utilities");
  const [desc, setDesc] = useState("");
  const [amt, setAmt] = useState("");
  const [supName, setSupName] = useState("");
  const [supPhone, setSupPhone] = useState("");

  const load = async () => {
    try {
      const [e, s] = await Promise.all([
        localFetch<{ expenses: any[] }>("/api/local/finance/expenses"),
        localFetch<{ suppliers: any[] }>("/api/local/suppliers"),
      ]);
      setExpenses(e.expenses || []);
      setSuppliers(s.suppliers || []);
    } catch (err: any) {
      notify(`Finance error: ${err.message}`, "error");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amt);
    if (!num || num <= 0) return notify("Enter a positive amount", "error");
    await localFetch("/api/local/finance/expenses", {
      method: "POST",
      body: JSON.stringify({ category: cat, description: desc, amount: num, paymentMethod: "cash" }),
    });
    setDesc("");
    setAmt("");
    notify("Expense recorded offline & queued for sync", "success");
    await load();
    await refreshSyncStatus();
  };

  const addSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    await localFetch("/api/local/suppliers", {
      method: "POST",
      body: JSON.stringify({ name: supName, phone: supPhone }),
    });
    setSupName("");
    setSupPhone("");
    notify("Supplier saved offline", "success");
    await load();
    await refreshSyncStatus();
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-black text-white">Expenses & Cashbook</h1>
          <form onSubmit={addExpense} className="flex flex-wrap gap-2">
            <input value={cat} onChange={(e) => setCat(e.target.value)} placeholder="Category" className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white w-32" />
            <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description" className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white" />
            <input type="number" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="Amount" className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white w-28" />
            <button type="submit" className="px-3.5 py-2 rounded-xl bg-amber-500 text-black text-xs font-bold">Record Expense</button>
          </form>
        </div>
        <div className="rounded-2xl bg-[#0f172a] border border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
              <tr><th className="p-3">Date</th><th className="p-3">Category</th><th className="p-3">Description</th><th className="p-3">Amount</th><th className="p-3">Sync</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {expenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="p-3 text-slate-400">{new Date(ex.createdAt).toLocaleString()}</td>
                  <td className="p-3 font-bold text-white">{ex.category}</td>
                  <td className="p-3 text-slate-300">{ex.description}</td>
                  <td className="p-3 font-bold text-rose-400">{Number(ex.amount).toFixed(2)}</td>
                  <td className="p-3"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400">{ex.syncStatus}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white">Suppliers Directory</h2>
          <form onSubmit={addSupplier} className="flex gap-2">
            <input value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="Supplier Name" className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white" />
            <input value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="Phone" className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white" />
            <button type="submit" className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white">Add Supplier</button>
          </form>
        </div>
        <div className="rounded-2xl bg-[#0f172a] border border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
              <tr><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">Sync</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {suppliers.map((s) => (
                <tr key={s.id}>
                  <td className="p-3 font-bold text-white">{s.name}</td>
                  <td className="p-3 text-slate-300">{s.phone || "-"}</td>
                  <td className="p-3"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400">{s.syncStatus}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
