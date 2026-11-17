"use client";

import React, { useState, useMemo } from "react";
import { NonprofitMemberRow } from "./page";
import { PlusIcon, CheckIcon, XMarkIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function MembersClient({
  initialMembers,
  currency = "KES",
}: {
  initialMembers: NonprofitMemberRow[];
  currency?: string;
}) {
  const [members, setMembers] = useState<NonprofitMemberRow[]>(initialMembers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    category: "REGULAR",
    region: "",
    status: "ACTIVE",
    feeAmount: "0",
    feePaid: false,
  });

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return members.filter((m) => {
      const okStatus = statusFilter === "ALL" || m.status === statusFilter;
      const okQuery =
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.membershipNumber || "").toLowerCase().includes(q);
      return okStatus && okQuery;
    });
  }, [members, search, statusFilter]);

  const refresh = async () => {
    const res = await fetch(`${apiBaseUrl}/admin/nonprofit/members`);
    if (res.ok) {
      const json = await res.json();
      setMembers(json?.data?.data || []);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/nonprofit/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          feeAmount: Number(form.feeAmount) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to add member");
      await refresh();
      setShowAdd(false);
      setForm({ fullName: "", email: "", phone: "", category: "REGULAR", region: "", status: "ACTIVE", feeAmount: "0", feePaid: false });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    const res = await fetch(`${apiBaseUrl}/admin/nonprofit/members`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) await refresh();
  };

  return (
    <div className="p-6 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Membership Lifecycle Management</h1>
            <p className="text-sm text-gray-500 mt-1">Review applications, assign membership numbers, and manage active/suspended members.</p>
          </div>
          <button
            onClick={() => setShowAdd(true)}
            className="px-5 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 flex items-center gap-2 w-fit"
          >
            <PlusIcon className="w-5 h-5" /> Add Member
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Total Records", val: members.length },
            { label: "Active", val: members.filter((m) => m.status === "ACTIVE").length },
            { label: "Pending Review", val: members.filter((m) => m.status === "PENDING").length },
            { label: "Suspended/Expired", val: members.filter((m) => m.status === "SUSPENDED" || m.status === "EXPIRED").length },
          ].map((s) => (
            <div key={s.label} className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
              <p className="text-xs text-gray-500">{s.label}</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{s.val}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="w-5 h-5 text-gray-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search by name, email, or membership number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-600 border-b border-gray-100">
              <tr>
                <th className="p-4">Member</th>
                <th className="p-4">Membership #</th>
                <th className="p-4">Category</th>
                <th className="p-4">Region</th>
                <th className="p-4">Fee</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-400">No members found.</td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-gray-50">
                    <td className="p-4">
                      <p className="font-semibold text-gray-900">{m.fullName}</p>
                      <p className="text-xs text-gray-500">{m.email}</p>
                    </td>
                    <td className="p-4 font-mono text-xs">{m.membershipNumber || "—"}</td>
                    <td className="p-4">{m.category}</td>
                    <td className="p-4">{m.region || "—"}</td>
                    <td className="p-4">{currency} {m.feeAmount.toLocaleString()} {m.feePaid ? "(Paid)" : ""}</td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        m.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" :
                        m.status === "PENDING" ? "bg-amber-100 text-amber-700" :
                        "bg-gray-100 text-gray-700"
                      }`}>
                        {m.status}
                      </span>
                    </td>
                    <td className="p-4 text-right space-x-2">
                      {m.status !== "ACTIVE" && (
                        <button
                          onClick={() => handleStatusChange(m.id, "ACTIVE")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-lg hover:bg-emerald-100 text-xs font-semibold"
                        >
                          <CheckIcon className="w-4 h-4" /> Approve
                        </button>
                      )}
                      {m.status === "ACTIVE" && (
                        <button
                          onClick={() => handleStatusChange(m.id, "SUSPENDED")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-700 rounded-lg hover:bg-amber-100 text-xs font-semibold"
                        >
                          Suspend
                        </button>
                      )}
                      {m.status === "PENDING" && (
                        <button
                          onClick={() => handleStatusChange(m.id, "REJECTED")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 text-red-700 rounded-lg hover:bg-red-100 text-xs font-semibold"
                        >
                          <XMarkIcon className="w-4 h-4" /> Reject
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {showAdd && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
              <h2 className="text-xl font-bold mb-4">Register Organization Member</h2>
              {error && <p className="text-sm text-red-600 bg-red-50 p-3 rounded-lg mb-3">{error}</p>}
              <form onSubmit={handleCreate} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <input
                  type="email"
                  required
                  placeholder="Email Address"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Phone Number"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  >
                    <option value="REGULAR">Regular</option>
                    <option value="YOUTH">Youth</option>
                    <option value="CORPORATE">Corporate</option>
                    <option value="HONORARY">Honorary</option>
                    <option value="LIFE">Life Member</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Region / Chapter"
                    value={form.region}
                    onChange={(e) => setForm({ ...form, region: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-gray-600 rounded-lg hover:bg-gray-100">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="px-5 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700">
                    {saving ? "Saving..." : "Save Member"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
