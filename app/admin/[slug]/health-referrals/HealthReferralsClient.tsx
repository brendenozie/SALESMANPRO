"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowsRightLeftIcon,
  PlusCircleIcon,
  BellAlertIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

interface ReferralRow {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  referralType: string;
  targetDepartmentOrFacility: string;
  targetSpecialist: string;
  reason: string;
  status: string;
  followUpDate: string | null;
  reminderSent: boolean;
}

interface PatientOption {
  id: string;
  name: string;
}

export default function HealthReferralsClient({
  companyId,
}: {
  companyId: string;
  slug: string;
}) {
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isNewOpen, setIsNewOpen] = useState(false);
  const [form, setForm] = useState({
    patientId: "",
    referralType: "INTERNAL",
    targetDepartmentOrFacility: "",
    targetSpecialist: "",
    reason: "",
    followUpDate: "",
    followUpNotes: "",
  });

  const fetchReferrals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ companyId, type: typeFilter });
      const res = await fetch(`/api/admin/health-referrals?${params.toString()}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to load referrals");
      }
      setReferrals(Array.isArray(json.data) ? json.data : []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [companyId, typeFilter]);

  useEffect(() => {
    fetchReferrals();
  }, [fetchReferrals]);

  useEffect(() => {
    fetch(`/api/admin/patients?companyId=${encodeURIComponent(companyId)}`, {
      credentials: "include",
    })
      .then((r) => r.json())
      .then((json) => {
        const list = Array.isArray(json?.data) ? json.data : [];
        setPatients(list.map((p: any) => ({ id: p.id, name: p.name })));
      })
      .catch(() => {});
  }, [companyId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/health-referrals", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, companyId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to create referral");
      }
      setIsNewOpen(false);
      setForm({
        patientId: "",
        referralType: "INTERNAL",
        targetDepartmentOrFacility: "",
        targetSpecialist: "",
        reason: "",
        followUpDate: "",
        followUpNotes: "",
      });
      fetchReferrals();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const updateReferral = async (id: string, patch: Record<string, any>) => {
    try {
      const res = await fetch("/api/admin/health-referrals", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, companyId, ...patch }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to update referral");
      }
      fetchReferrals();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div className="flex items-center gap-3">
            <ArrowsRightLeftIcon className="w-8 h-8 text-teal-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                Referrals & Continuity of Care
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Manage internal & external referrals, follow-up schedules, and patient reminders.
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white"
            >
              <option value="ALL">All Referrals</option>
              <option value="INTERNAL">Internal</option>
              <option value="EXTERNAL">External</option>
            </select>
            <button
              onClick={() => setIsNewOpen(true)}
              className="flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl shadow transition"
            >
              <PlusCircleIcon className="w-5 h-5" /> New Referral / Follow-Up
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>
        )}

        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-gray-500">Loading referrals...</div>
          ) : referrals.length === 0 ? (
            <div className="p-10 text-center text-gray-500">No referrals recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Patient
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Type & Destination
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Reason
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Follow-Up Date
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Status
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                  {referrals.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-900 dark:text-white">
                          {r.patientName}
                        </div>
                        <div className="text-xs text-gray-400">{r.patientPhone}</div>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        <span className="text-xs font-semibold text-teal-600">
                          {r.referralType}
                        </span>{" "}
                        — {r.targetDepartmentOrFacility}
                        {r.targetSpecialist && (
                          <div className="text-xs text-gray-400">{r.targetSpecialist}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                        {r.reason}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                        {r.followUpDate || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-800">
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        {r.status === "PENDING" && (
                          <button
                            onClick={() => updateReferral(r.id, { status: "COMPLETED" })}
                            className="px-2.5 py-1 bg-green-600 text-white rounded-lg text-xs font-semibold"
                          >
                            Mark Completed
                          </button>
                        )}
                        {!r.reminderSent && r.followUpDate && (
                          <button
                            onClick={() => updateReferral(r.id, { reminderSent: true })}
                            className="px-2.5 py-1 bg-amber-500 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <BellAlertIcon className="w-3.5 h-3.5" /> Mark Reminded
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {isNewOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                New Referral / Follow-Up
              </h2>
              <button onClick={() => setIsNewOpen(false)}>
                <XMarkIcon className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <select
                required
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
              >
                <option value="">Select Patient</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={form.referralType}
                  onChange={(e) => setForm({ ...form, referralType: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                >
                  <option value="INTERNAL">Internal</option>
                  <option value="EXTERNAL">External</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Target Dept / Facility"
                  value={form.targetDepartmentOrFacility}
                  onChange={(e) =>
                    setForm({ ...form, targetDepartmentOrFacility: e.target.value })
                  }
                  className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                />
              </div>
              <input
                type="text"
                placeholder="Specialist Name (Optional)"
                value={form.targetSpecialist}
                onChange={(e) => setForm({ ...form, targetSpecialist: e.target.value })}
                className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
              />
              <textarea
                rows={2}
                required
                placeholder="Reason for referral"
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
              />
              <div>
                <label className="text-xs text-gray-500">Follow-Up Date (Optional)</label>
                <input
                  type="date"
                  value={form.followUpDate}
                  onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewOpen(false)}
                  className="px-4 py-2 rounded-xl border text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
                >
                  Create Referral
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
