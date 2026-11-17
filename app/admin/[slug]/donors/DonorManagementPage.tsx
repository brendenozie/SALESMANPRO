"use client";

import React, { useState, useMemo } from "react";
import { PlusIcon, MagnifyingGlassIcon, PencilSquareIcon, TrashIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export interface DonorItem {
  id: string;
  userId: string;
  name: string | null;
  email: string;
  phoneNumber: string | null;
  donorType: string;
  isAnonymousPreferred: boolean;
  notes?: string | null;
  companyId: string | null;
  totalGiven: number;
  donationsCount: number;
  createdAt: string;
}

interface Props {
  initialDonors: DonorItem[];
  companyId: string;
  currency?: string;
}

export default function DonorManagementPage({ initialDonors, companyId, currency = "KES" }: Props) {
  const [donors, setDonors] = useState<DonorItem[]>(initialDonors);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<DonorItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phoneNumber: "",
    donorType: "INDIVIDUAL",
    isAnonymousPreferred: false,
    notes: "",
  });

  const filtered = useMemo(() => {
    return donors.filter((d) => {
      const matchesType = typeFilter === "ALL" || d.donorType === typeFilter;
      const q = search.toLowerCase();
      const matchesSearch =
        !q ||
        (d.name || "").toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        (d.phoneNumber || "").toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [donors, search, typeFilter]);

  const refreshDonors = async () => {
    const res = await fetch(`${apiBaseUrl}/admin/donors?companyId=${companyId}`);
    if (res.ok) {
      const json = await res.json();
      const rows = json?.data?.data || [];
      setDonors(
        rows.map((d: any) => ({
          id: d.id,
          userId: d.userId,
          name: d.name || d.user?.name || null,
          email: d.email || d.user?.email || "",
          phoneNumber: d.phoneNumber,
          donorType: d.donorType || "INDIVIDUAL",
          isAnonymousPreferred: Boolean(d.isAnonymousPreferred),
          notes: d.notes || "",
          companyId: d.companyId,
          totalGiven: (d.Donation || []).filter((x: any) => x.status === "SUCCESS").reduce((s: number, x: any) => s + x.amount, 0),
          donationsCount: (d.Donation || []).length,
          createdAt: d.createdAt,
        }))
      );
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", email: "", phoneNumber: "", donorType: "INDIVIDUAL", isAnonymousPreferred: false, notes: "" });
    setError(null);
    setIsModalOpen(true);
  };

  const openEdit = (d: DonorItem) => {
    setEditing(d);
    setForm({
      name: d.name || "",
      email: d.email || "",
      phoneNumber: d.phoneNumber || "",
      donorType: d.donorType || "INDIVIDUAL",
      isAnonymousPreferred: d.isAnonymousPreferred,
      notes: d.notes || "",
    });
    setError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editing ? `${apiBaseUrl}/admin/donors/${editing.id}` : `${apiBaseUrl}/admin/donors`;
      const method = editing ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to save donor");
      }
      await refreshDonors();
      setIsModalOpen(false);
    } catch (err: any) {
      setError(err.message || "Failed to save donor");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this donor profile?")) return;
    const res = await fetch(`${apiBaseUrl}/admin/donors/${id}`, { method: "DELETE" });
    if (res.ok) await refreshDonors();
  };

  return (
    <div className="p-6 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Donor & Supporter Management</h1>
            <p className="text-sm text-gray-500 mt-1">Manage individual, corporate, foundation, and institutional supporters.</p>
          </div>
          <button
            onClick={openCreate}
            className="px-5 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 flex items-center gap-2 w-fit"
          >
            <PlusIcon className="w-5 h-5" /> Add Donor
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="w-5 h-5 text-gray-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search donors by name, email, or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl"
          >
            <option value="ALL">All Donor Types</option>
            <option value="INDIVIDUAL">Individual</option>
            <option value="CORPORATE">Corporate</option>
            <option value="FOUNDATION">Foundation</option>
            <option value="INSTITUTIONAL">Institutional</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-gray-100">
            <p className="text-gray-500">No donor records found for this organization.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((donor) => (
              <div key={donor.id} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-gray-900">{donor.name || "Unnamed Donor"}</h3>
                      <p className="text-sm text-gray-500">{donor.email}</p>
                    </div>
                    <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700">
                      {donor.donorType}
                    </span>
                  </div>
                  {donor.phoneNumber && <p className="text-sm text-gray-600 mt-2">{donor.phoneNumber}</p>}
                  {donor.isAnonymousPreferred && (
                    <p className="text-xs text-amber-700 bg-amber-50 px-2 py-1 rounded mt-2 inline-flex items-center gap-1">
                      <ShieldCheckIcon className="w-4 h-4" /> Prefers Anonymous Recognition
                    </p>
                  )}
                  <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between text-sm">
                    <span className="text-gray-500">Total Confirmed:</span>
                    <span className="font-bold text-gray-900">
                      {currency} {donor.totalGiven.toLocaleString()} ({donor.donationsCount})
                    </span>
                  </div>
                </div>
                <div className="flex justify-end gap-2 mt-4">
                  <button
                    onClick={() => openEdit(donor)}
                    className="p-2 text-gray-600 hover:text-emerald-600 rounded-lg hover:bg-gray-50"
                    title="Edit"
                  >
                    <PencilSquareIcon className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => handleDelete(donor.id)}
                    className="p-2 text-gray-600 hover:text-red-600 rounded-lg hover:bg-gray-50"
                    title="Delete"
                  >
                    <TrashIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {isModalOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
              <h2 className="text-xl font-bold mb-4">{editing ? "Edit Donor" : "Register Donor"}</h2>
              {error && <p className="text-sm text-red-600 bg-red-50 p-3 rounded-lg mb-4">{error}</p>}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Full Name / Organization</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input
                    type="email"
                    required={!editing}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={form.phoneNumber}
                    onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Donor Category</label>
                  <select
                    value={form.donorType}
                    onChange={(e) => setForm({ ...form, donorType: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  >
                    <option value="INDIVIDUAL">Individual</option>
                    <option value="CORPORATE">Corporate</option>
                    <option value="FOUNDATION">Foundation</option>
                    <option value="INSTITUTIONAL">Institutional</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={form.isAnonymousPreferred}
                    onChange={(e) => setForm({ ...form, isAnonymousPreferred: e.target.checked })}
                  />
                  Keep donor anonymous on public recognition lists
                </label>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                  <textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="px-5 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50">
                    {saving ? "Saving..." : "Save Donor"}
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
