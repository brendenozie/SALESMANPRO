import React, { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { localFetch } from "../lib/localApi";
import { useRuntime } from "../context/RuntimeContext";

export function CustomersPage() {
  const { notify, refreshSyncStatus } = useRuntime();
  const [customers, setCustomers] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  const load = async () => {
    try {
      const data = await localFetch<{ customers: any[] }>("/api/local/customers");
      setCustomers(data.customers || []);
    } catch (err: any) {
      notify(`Customers error: ${err.message}`, "error");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await localFetch("/api/local/customers", {
        method: "POST",
        body: JSON.stringify({ name, phone, email }),
      });
      setName("");
      setPhone("");
      setEmail("");
      notify("Customer saved locally & queued for sync", "success");
      await load();
      await refreshSyncStatus();
    } catch (err: any) {
      notify(`Failed: ${err.message}`, "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-black text-white">Customers Directory</h1>
        <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name"
            className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone"
            className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white"
          />
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email (optional)"
            className="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
          >
            <UserPlus className="w-3.5 h-3.5" /> Add Offline
          </button>
        </form>
      </div>

      <div className="rounded-2xl bg-[#0f172a] border border-slate-800 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Phone</th>
              <th className="p-3">Email</th>
              <th className="p-3">Loyalty</th>
              <th className="p-3">Sync</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {customers.map((c) => (
              <tr key={c.id} className="hover:bg-slate-900/60">
                <td className="p-3 font-bold text-white">{c.name}</td>
                <td className="p-3 text-slate-300">{c.phone || "-"}</td>
                <td className="p-3 text-slate-400">{c.email || "-"}</td>
                <td className="p-3 text-amber-400 font-bold">{c.loyaltyPoints || 0}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      c.syncStatus === "SYNCED" ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"
                    }`}
                  >
                    {c.syncStatus}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
