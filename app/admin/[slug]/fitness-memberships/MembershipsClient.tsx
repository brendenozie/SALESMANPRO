"use client";

import React, { useState } from "react";
import toast from "react-hot-toast";
import {
  PlusIcon,
  CheckBadgeIcon,
  UserPlusIcon,
  PauseCircleIcon,
  PlayCircleIcon,
  XCircleIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  BellAlertIcon,
} from "@heroicons/react/24/outline";

interface Plan {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  interval: string;
  durationDays: number;
  hasGymAccess: boolean;
  hasClassAccess: boolean;
  hasDigitalAccess: boolean;
  allowedLocationIds: string[];
  features: string[];
  isActive: boolean;
  planType?: string;
  totalCredits?: number | null;
}

interface Membership {
  id: string;
  status: string;
  startDate: string;
  endDate: string;
  remainingCredits?: number | null;
  notes?: string | null;
  plan: Plan;
  consumer: {
    id: string;
    loginCode?: string | null;
    user?: { id: string; name?: string | null; email?: string | null; phone?: string | null } | null;
  };
}

interface MemberOption {
  id: string;
  loginCode?: string | null;
  user?: { id: string; name?: string | null; email?: string | null } | null;
}

interface Props {
  companyId: string;
  slug: string;
  initialPlans: Plan[];
  initialMemberships: Membership[];
  members: MemberOption[];
  locations: { id: string; name: string }[];
}

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
  SUSPENDED: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30",
  EXPIRED: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30",
  CANCELLED: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-500/15 dark:text-zinc-400 dark:border-zinc-500/30",
  PENDING: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30",
};

export default function MembershipsClient({
  companyId,
  initialPlans,
  initialMemberships,
  members,
}: Props) {
  const [tab, setTab] = useState<"memberships" | "plans">("memberships");
  const [plans, setPlans] = useState<Plan[]>(initialPlans);
  const [memberships, setMemberships] = useState<Membership[]>(initialMemberships);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Plan modal state
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planForm, setPlanForm] = useState({
    name: "",
    description: "",
    price: "",
    interval: "MONTHLY",
    durationDays: "30",
    hasGymAccess: true,
    hasClassAccess: true,
    hasDigitalAccess: true,
    features: "",
    planType: "TIME_BASED",
    totalCredits: "10",
  });

  // Assign membership modal state
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({
    consumerId: members[0]?.id || "",
    planId: initialPlans.find((p) => p.isActive)?.id || initialPlans[0]?.id || "",
    notes: "",
  });

  const refreshData = async () => {
    const [pRes, mRes] = await Promise.all([
      fetch(`/api/admin/fitness-memberships/plans?companyId=${companyId}`),
      fetch(`/api/admin/fitness-memberships?companyId=${companyId}`),
    ]);
    if (pRes.ok) {
      const pJson = await pRes.json();
      if (pJson.success) setPlans(pJson.data || []);
    }
    if (mRes.ok) {
      const mJson = await mRes.json();
      if (mJson.success) setMemberships(mJson.data || []);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId("create-plan");
    try {
      const res = await fetch(`/api/admin/fitness-memberships/plans?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...planForm,
          price: parseFloat(planForm.price),
          durationDays: parseInt(planForm.durationDays, 10) || 30,
          features: planForm.features
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.message || "Failed to create plan");
        return;
      }
      toast.success("Membership plan created");
      setShowPlanModal(false);
      setPlanForm({
        name: "",
        description: "",
        price: "",
        interval: "MONTHLY",
        durationDays: "30",
        hasGymAccess: true,
        hasClassAccess: true,
        hasDigitalAccess: true,
        features: "",
      });
      await refreshData();
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePlanActive = async (plan: Plan) => {
    setBusyId(plan.id);
    try {
      const res = await fetch(`/api/admin/fitness-memberships/plans/${plan.id}?companyId=${companyId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !plan.isActive }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.message || "Failed to update plan");
        return;
      }
      toast.success(plan.isActive ? "Plan deactivated" : "Plan activated");
      await refreshData();
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignMembership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignForm.consumerId || !assignForm.planId) {
      toast.error("Select both a member and a plan");
      return;
    }
    setBusyId("assign");
    try {
      const res = await fetch(`/api/admin/fitness-memberships?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(assignForm),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.message || "Failed to assign membership");
        return;
      }
      toast.success("Membership assigned and activated");
      setShowAssignModal(false);
      await refreshData();
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateMembership = async (m: Membership, action: "SUSPEND" | "ACTIVATE" | "RENEW" | "CANCEL") => {
    setBusyId(m.id);
    try {
      let body: any = {};
      if (action === "SUSPEND") body = { status: "SUSPENDED" };
      if (action === "ACTIVATE") body = { status: "ACTIVE" };
      if (action === "CANCEL") body = { status: "CANCELLED" };
      if (action === "RENEW") {
        const base = new Date(m.endDate) > new Date() ? new Date(m.endDate) : new Date();
        base.setDate(base.getDate() + (m.plan?.durationDays || 30));
        body = { status: "ACTIVE", endDate: base.toISOString() };
      }

      const res = await fetch(`/api/admin/fitness-memberships/${m.id}?companyId=${companyId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.message || "Failed to update membership");
        return;
      }
      toast.success(`Membership ${action.toLowerCase()}ed`);
      await refreshData();
    } finally {
      setBusyId(null);
    }
  };

  const handleSendReminders = async () => {
    setBusyId("reminders");
    try {
      const res = await fetch(`/api/admin/fitness-memberships/reminders?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ daysAhead: 7 }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.message || "Failed to send reminders");
        return;
      }
      const count = json.data?.sentCount ?? 0;
      const checked = json.data?.checked ?? 0;
      toast.success(`Checked ${checked} expiring memberships; sent ${count} reminder(s).`);
    } catch {
      toast.error("Failed to send expiry reminders");
    } finally {
      setBusyId(null);
    }
  };

  const filteredMemberships = memberships.filter((m) => {
    if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (m.consumer?.user?.name || "").toLowerCase().includes(q) ||
      (m.consumer?.user?.email || "").toLowerCase().includes(q) ||
      (m.consumer?.loginCode || "").toLowerCase().includes(q) ||
      (m.plan?.name || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 p-6 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CheckBadgeIcon className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
            Memberships & Plans
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Configure gym membership tiers, assign plans, and manage renewals, suspensions, and cancellations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            disabled={busyId === "reminders"}
            onClick={handleSendReminders}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-sm font-semibold border border-slate-200 dark:border-zinc-700 transition disabled:opacity-50"
          >
            <BellAlertIcon className="w-4 h-4 text-amber-500" />
            {busyId === "reminders" ? "Sending..." : "Send Expiry Reminders"}
          </button>
          <button
            onClick={() => setShowPlanModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-100 text-sm font-semibold border border-slate-200 dark:border-zinc-700 transition"
          >
            <PlusIcon className="w-4 h-4" /> New Plan
          </button>
          <button
            onClick={() => setShowAssignModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition"
          >
            <UserPlusIcon className="w-4 h-4" /> Assign Membership
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-zinc-800 pb-3">
        <button
          onClick={() => setTab("memberships")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tab === "memberships"
              ? "bg-emerald-600 text-white"
              : "text-slate-600 dark:text-zinc-400 hover:bg-slate-200/60 dark:hover:bg-zinc-900"
          }`}
        >
          Member Subscriptions ({memberships.length})
        </button>
        <button
          onClick={() => setTab("plans")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
            tab === "plans"
              ? "bg-emerald-600 text-white"
              : "text-slate-600 dark:text-zinc-400 hover:bg-slate-200/60 dark:hover:bg-zinc-900"
          }`}
        >
          Membership Plans ({plans.length})
        </button>
      </div>

      {tab === "memberships" ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <div className="relative max-w-sm w-full">
              <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 dark:text-zinc-400 absolute left-3 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search member, email, code, or plan..."
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {["ALL", "ACTIVE", "SUSPENDED", "EXPIRED", "CANCELLED", "PENDING"].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    statusFilter === st
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-600/20 dark:text-emerald-400 dark:border-emerald-500/40"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-300 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-700"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-x-auto shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-zinc-950/60 text-xs uppercase text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800">
                <tr>
                  <th className="py-3.5 px-4">Member</th>
                  <th className="py-3.5 px-4">Plan</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Valid Period</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {filteredMemberships.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-zinc-500">
                      No memberships match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredMemberships.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40 transition">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{m.consumer?.user?.name || "Member"}</div>
                        <div className="text-xs text-slate-500 dark:text-zinc-400">
                          {m.consumer?.user?.email} {m.consumer?.loginCode ? `• Code: ${m.consumer.loginCode}` : ""}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-800 dark:text-zinc-200">{m.plan?.name}</div>
                        <div className="text-xs text-slate-500 dark:text-zinc-400">
                          {m.plan?.price?.toLocaleString()} / {m.plan?.interval}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                            STATUS_BADGE[m.status] || STATUS_BADGE.PENDING
                          }`}
                        >
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-zinc-300">
                        <div>{new Date(m.startDate).toLocaleDateString()} → {new Date(m.endDate).toLocaleDateString()}</div>
                        {m.remainingCredits !== null && m.remainingCredits !== undefined && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 font-semibold">
                            {m.remainingCredits} credits left
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            disabled={busyId === m.id}
                            onClick={() => handleUpdateMembership(m, "RENEW")}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-600/20 dark:text-emerald-400 dark:hover:bg-emerald-600/30 text-xs font-semibold inline-flex items-center gap-1"
                            title="Extend/Renew"
                          >
                            <ArrowPathIcon className="w-3.5 h-3.5" /> Renew
                          </button>
                          {m.status === "ACTIVE" ? (
                            <button
                              disabled={busyId === m.id}
                              onClick={() => handleUpdateMembership(m, "SUSPEND")}
                              className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-600/20 dark:text-amber-400 dark:hover:bg-amber-600/30 text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <PauseCircleIcon className="w-3.5 h-3.5" /> Suspend
                            </button>
                          ) : (
                            <button
                              disabled={busyId === m.id}
                              onClick={() => handleUpdateMembership(m, "ACTIVATE")}
                              className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-600/20 dark:text-blue-400 dark:hover:bg-blue-600/30 text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <PlayCircleIcon className="w-3.5 h-3.5" /> Activate
                            </button>
                          )}
                          {m.status !== "CANCELLED" && (
                            <button
                              disabled={busyId === m.id}
                              onClick={() => handleUpdateMembership(m, "CANCEL")}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-600/20 dark:text-rose-400 dark:hover:bg-rose-600/30 text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <XCircleIcon className="w-3.5 h-3.5" /> Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`bg-white dark:bg-zinc-900 border rounded-2xl p-6 flex flex-col justify-between shadow-sm ${
                plan.isActive ? "border-slate-200 dark:border-zinc-800" : "border-slate-200/60 dark:border-zinc-800/50 opacity-60"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{plan.name}</h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      plan.isActive
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400"
                        : "bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400"
                    }`}
                  >
                    {plan.isActive ? "ACTIVE" : "INACTIVE"}
                  </span>
                </div>
                <p className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-3">
                  {plan.price.toLocaleString()}{" "}
                  <span className="text-xs font-normal text-slate-500 dark:text-zinc-400">
                    / {plan.interval} ({plan.durationDays}d)
                  </span>
                </p>
                {plan.description && <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2">{plan.description}</p>}
                <div className="flex flex-wrap gap-1.5 mt-4">
                  {plan.hasGymAccess && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-xs text-slate-700 dark:text-zinc-300">Gym Access</span>
                  )}
                  {plan.hasClassAccess && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-xs text-slate-700 dark:text-zinc-300">Classes</span>
                  )}
                  {plan.hasDigitalAccess && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-xs text-slate-700 dark:text-zinc-300">Digital Courses</span>
                  )}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-zinc-800 flex justify-end">
                <button
                  disabled={busyId === plan.id}
                  onClick={() => handleTogglePlanActive(plan)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200 transition"
                >
                  {plan.isActive ? "Deactivate" : "Activate"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Plan Modal */}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePlan}
            className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-xl"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Create Membership Plan</h2>
            <input
              required
              placeholder="Plan name (e.g. All-Access Gold)"
              value={planForm.name}
              onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
            />
            <textarea
              placeholder="Description"
              value={planForm.description}
              onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
              rows={2}
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="number"
                step="0.01"
                placeholder="Price"
                value={planForm.price}
                onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
              />
              <input
                required
                type="number"
                placeholder="Duration (days)"
                value={planForm.durationDays}
                onChange={(e) => setPlanForm({ ...planForm, durationDays: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
              />
            </div>
            <select
              value={planForm.planType}
              onChange={(e) => setPlanForm({ ...planForm, planType: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
            >
              <option value="TIME_BASED">Time-Based Membership</option>
              <option value="CREDIT_PACK">Credit Pack (Class / PT Bundle)</option>
            </select>
            {planForm.planType === "CREDIT_PACK" && (
              <input
                required
                type="number"
                min={1}
                placeholder="Total Session Credits (e.g. 10)"
                value={planForm.totalCredits}
                onChange={(e) => setPlanForm({ ...planForm, totalCredits: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
              />
            )}
            <select
              value={planForm.interval}
              onChange={(e) => setPlanForm({ ...planForm, interval: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
            >
              {["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "CUSTOM"].map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
            <div className="flex flex-col gap-2 text-xs text-slate-700 dark:text-zinc-300">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={planForm.hasGymAccess}
                  onChange={(e) => setPlanForm({ ...planForm, hasGymAccess: e.target.checked })}
                />
                Physical Gym Access
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={planForm.hasClassAccess}
                  onChange={(e) => setPlanForm({ ...planForm, hasClassAccess: e.target.checked })}
                />
                Group Class Access
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={planForm.hasDigitalAccess}
                  onChange={(e) => setPlanForm({ ...planForm, hasDigitalAccess: e.target.checked })}
                />
                Digital Courses & Programmes
              </label>
            </div>
            <input
              placeholder="Features (comma-separated)"
              value={planForm.features}
              onChange={(e) => setPlanForm({ ...planForm, features: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "create-plan"}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
              >
                Create Plan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Membership Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAssignMembership}
            className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-xl"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Assign Membership to Member</h2>
            <div>
              <label className="text-xs text-slate-500 dark:text-zinc-400 block mb-1">Member</label>
              <select
                required
                value={assignForm.consumerId}
                onChange={(e) => setAssignForm({ ...assignForm, consumerId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
              >
                <option value="">Select member...</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.user?.name || m.user?.email || m.id} {m.loginCode ? `(${m.loginCode})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500 dark:text-zinc-400 block mb-1">Membership Plan</label>
              <select
                required
                value={assignForm.planId}
                onChange={(e) => setAssignForm({ ...assignForm, planId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
              >
                <option value="">Select plan...</option>
                {plans
                  .filter((p) => p.isActive)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.price.toLocaleString()} ({p.durationDays}d)
                    </option>
                  ))}
              </select>
            </div>
            <textarea
              placeholder="Notes (optional)"
              value={assignForm.notes}
              onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
              rows={2}
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "assign"}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
              >
                Assign & Activate
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
