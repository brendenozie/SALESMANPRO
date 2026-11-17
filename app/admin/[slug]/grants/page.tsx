"use client";

import React, { useEffect, useState } from "react";
import { BanknotesIcon, PlusIcon } from "@heroicons/react/24/outline";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function GrantsAdminPage() {
  const [grants, setGrants] = useState<any[]>([]);
  const [sponsors, setSponsors] = useState<any[]>([]);
  const [form, setForm] = useState({ title: "", funderName: "", amountRequested: "0", amountAwarded: "0", status: "IDENTIFIED", reportingDeadline: "" });

  const loadData = async () => {
    const res = await fetch(`${apiBaseUrl}/admin/nonprofit/grants`);
    if (res.ok) {
      const json = await res.json();
      setGrants(json?.data?.grants || []);
      setSponsors(json?.data?.sponsors || []);
    }
  };

  useEffect(() => { loadData(); }, []);

  return (
    <div className="p-6 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <BanknotesIcon className="w-8 h-8 text-emerald-600" />
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Grants, Sponsorships & Institutional Funding</h1>
            <p className="text-sm text-gray-500">Track grant opportunities, awarded funds, reporting deadlines, and organizational sponsors.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch(`${apiBaseUrl}/admin/nonprofit/grants`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(form),
              });
              if (res.ok) {
                setForm({ title: "", funderName: "", amountRequested: "0", amountAwarded: "0", status: "IDENTIFIED", reportingDeadline: "" });
                await loadData();
              }
            }}
            className="bg-white p-6 rounded-2xl shadow-sm border space-y-3 h-fit"
          >
            <h2 className="font-bold text-lg flex items-center gap-2"><PlusIcon className="w-5 h-5" /> Add Grant</h2>
            <input required placeholder="Grant Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <input required placeholder="Funder / Donor Organization" value={form.funderName} onChange={(e) => setForm({ ...form, funderName: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" placeholder="Requested" value={form.amountRequested} onChange={(e) => setForm({ ...form, amountRequested: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
              <input type="number" placeholder="Awarded" value={form.amountAwarded} onChange={(e) => setForm({ ...form, amountAwarded: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
            </div>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm">
              <option value="IDENTIFIED">Identified</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="AWARDED">Awarded</option>
              <option value="ACTIVE">Active</option>
              <option value="REPORTING">Reporting</option>
              <option value="CLOSED">Closed</option>
            </select>
            <input type="date" value={form.reportingDeadline} onChange={(e) => setForm({ ...form, reportingDeadline: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <button type="submit" className="w-full py-2.5 bg-emerald-600 text-white rounded-lg font-semibold text-sm">Save Grant</button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {grants.map((g) => (
              <div key={g.id} className="bg-white p-5 rounded-2xl shadow-sm border flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-gray-900">{g.title}</h3>
                  <p className="text-xs text-gray-500">Funder: {g.funderName} • Requested: {g.currency} {g.amountRequested.toLocaleString()} • Awarded: {g.currency} {g.amountAwarded.toLocaleString()}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">{g.status}</span>
              </div>
            ))}
            {sponsors.length > 0 && (
              <div className="bg-white p-5 rounded-2xl shadow-sm border">
                <h3 className="font-bold text-gray-900 mb-2">Registered Sponsors ({sponsors.length})</h3>
                {sponsors.map((s) => (
                  <p key={s.id} className="text-sm text-gray-600">• {s.companyName} ({s.contactEmail}) — {s.status}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
