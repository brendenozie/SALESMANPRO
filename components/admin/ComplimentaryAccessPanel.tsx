"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import {
  GiftIcon,
  ShieldExclamationIcon,
  CheckCircleIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";

interface GrantRow {
  id: string;
  targetType: "DIGITAL" | "COURSE" | "FITNESS_PROGRAM" | "FITNESS_MEMBERSHIP";
  targetTitle: string;
  customerEmail: string;
  status: string;
  grantSource: string;
  note?: string;
  expiresAt?: string | null;
  createdAt?: string | null;
}

interface TargetsPayload {
  digitalAssets: Array<{ id: string; title: string; listingId: string; fileName: string }>;
  courses: Array<{ id: string; title: string; price?: number | null }>;
  membershipPlans: Array<{ id: string; name: string; price?: number | null; durationDays?: number | null }>;
}

export default function ComplimentaryAccessPanel({ companyId }: { companyId: string }) {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [targets, setTargets] = useState<TargetsPayload>({
    digitalAssets: [],
    courses: [],
    membershipPlans: [],
  });
  const [grants, setGrants] = useState<GrantRow[]>([]);

  const [targetType, setTargetType] = useState<GrantRow["targetType"]>("DIGITAL");
  const [targetId, setTargetId] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [expiresInDays, setExpiresInDays] = useState("");
  const [maxDownloads, setMaxDownloads] = useState("5");
  const [note, setNote] = useState("");

  const fetchData = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/entitlements/grant?companyId=${encodeURIComponent(companyId)}`);
      const data = await res.json();
      if (data.success) {
        setTargets(data.targets || { digitalAssets: [], courses: [], membershipPlans: [] });
        setGrants(data.grants || []);
      }
    } catch {
      toast.error("Failed to load complimentary access grants.");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerEmail.trim() || !targetId.trim()) {
      toast.error("Customer email and target item are required.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/entitlements/grant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          targetType,
          targetId: targetId.trim(),
          customerEmail: customerEmail.trim(),
          expiresInDays: expiresInDays ? Number(expiresInDays) : null,
          maxDownloads: targetType === "DIGITAL" && maxDownloads ? Number(maxDownloads) : null,
          note: note.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Could not grant access.");
      } else {
        toast.success("Complimentary access granted!");
        setCustomerEmail("");
        setNote("");
        fetchData();
      }
    } catch {
      toast.error("Network error while granting access.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (row: GrantRow) => {
    if (!confirm(`Revoke access to "${row.targetTitle}" for ${row.customerEmail}?`)) return;
    try {
      const res = await fetch(
        `/api/admin/entitlements/grant?companyId=${encodeURIComponent(companyId)}&entitlementId=${encodeURIComponent(row.id)}&targetType=${encodeURIComponent(row.targetType)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success("Access revoked.");
        fetchData();
      } else {
        toast.error(data.message || "Failed to revoke access.");
      }
    } catch {
      toast.error("Network error while revoking access.");
    }
  };

  const targetOptions =
    targetType === "DIGITAL"
      ? targets.digitalAssets.map((a) => ({ id: a.id, label: `${a.title} (${a.fileName})` }))
      : targetType === "COURSE"
        ? targets.courses.map((c) => ({ id: c.id, label: c.title }))
        : targetType === "FITNESS_MEMBERSHIP"
          ? targets.membershipPlans.map((p) => ({ id: p.id, label: p.name }))
          : [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700">
            <GiftIcon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Complimentary &amp; Free Access Grants
            </h2>
            <p className="text-xs text-slate-500">
              Grant or revoke direct access to Digital Downloads, Online Courses, Fitness Programs, or Gym Memberships (VIPs, scholarships, offline payments).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchData}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
        >
          <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <form onSubmit={handleGrant} className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Access Type</label>
          <select
            value={targetType}
            onChange={(e) => {
              setTargetType(e.target.value as GrantRow["targetType"]);
              setTargetId("");
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
          >
            <option value="DIGITAL">Digital Download (Private S3)</option>
            <option value="COURSE">Online Course Enrollment</option>
            <option value="FITNESS_MEMBERSHIP">Gym / Fitness Membership Plan</option>
            <option value="FITNESS_PROGRAM">Fitness Class / Program ID</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Target Item</label>
          {targetOptions.length > 0 ? (
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
            >
              <option value="">Select item…</option>
              {targetOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              required
              placeholder="Paste MongoDB ObjectId"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
            />
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Email</label>
          <input
            type="email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            required
            placeholder="customer@example.com"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Expiry (Days — blank = lifetime)
          </label>
          <input
            type="number"
            min="1"
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(e.target.value)}
            placeholder="e.g. 30 (optional)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
          />
        </div>

        {targetType === "DIGITAL" ? (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Max Downloads</label>
            <input
              type="number"
              min="1"
              value={maxDownloads}
              onChange={(e) => setMaxDownloads(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
            />
          </div>
        ) : (
          <div className="hidden md:block" />
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Note / Reason</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Scholarship / VIP / Paid Cash"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
          />
        </div>

        <div className="md:col-span-3 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50 transition"
          >
            <CheckCircleIcon className="w-4 h-4" />
            {submitting ? "Granting…" : "Grant Access Now"}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto">
        <table className="min-w-full text-xs text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider">
              <th className="py-2 pr-3">Type</th>
              <th className="py-2 pr-3">Item</th>
              <th className="py-2 pr-3">Customer</th>
              <th className="py-2 pr-3">Source</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {grants.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-400">
                  {loading ? "Loading access records…" : "No entitlements or grants recorded yet."}
                </td>
              </tr>
            ) : (
              grants.map((g) => {
                const isActive = g.status === "ACTIVE" || g.status === "ENROLLED";
                return (
                  <tr key={`${g.targetType}-${g.id}`} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-semibold text-slate-700">{g.targetType}</td>
                    <td className="py-2.5 pr-3 text-slate-800">{g.targetTitle}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{g.customerEmail}</td>
                    <td className="py-2.5 pr-3">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                        {g.grantSource}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {g.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      {isActive ? (
                        <button
                          type="button"
                          onClick={() => handleRevoke(g)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold transition"
                        >
                          <ShieldExclamationIcon className="w-3.5 h-3.5" />
                          Revoke
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
