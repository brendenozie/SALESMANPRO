"use client";

import React, { useEffect, useState } from "react";
import {
  XMarkIcon,
  KeyIcon,
  CreditCardIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  ClipboardDocumentIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import { toast } from "react-hot-toast";

interface Subscriber360DrawerProps {
  subscriptionId: string | null;
  onClose: () => void;
  onActionSuccess?: () => void;
}

export default function Subscriber360Drawer({
  subscriptionId,
  onClose,
  onActionSuccess,
}: Subscriber360DrawerProps) {
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "payments" | "licenses" | "dunning">(
    "overview",
  );
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [selectedCycle, setSelectedCycle] = useState<"MONTHLY" | "ANNUALLY">("MONTHLY");
  const [newAppName, setNewAppName] = useState("");
  const [newSeatLimit, setNewSeatLimit] = useState(5);

  const loadProfile = async (id: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/subscriptions-companies/${id}/360`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Failed to load subscriber profile");
      }
      setProfile(json.data);
      setSelectedPlanId(json.data.subscription?.plan?.id || "");
      setSelectedCycle(json.data.subscription?.billingCycle || "MONTHLY");
    } catch (err: any) {
      toast.error(err?.message || "Could not load subscriber 360");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subscriptionId) {
      loadProfile(subscriptionId);
    } else {
      setProfile(null);
    }
  }, [subscriptionId]);

  if (!subscriptionId) return null;

  const runAction = async (
    action: string,
    extra: Record<string, any> = {},
  ) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/subscriptions-companies/${subscriptionId}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Action failed");
      }
      toast.success(json.message || "Updated");
      await loadProfile(subscriptionId);
      onActionSuccess?.();
    } catch (err: any) {
      toast.error(err?.message || "Failed to execute action");
    } finally {
      setActionLoading(false);
    }
  };

  const handleIssueLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAppName.trim()) return;
    setActionLoading(true);
    try {
      const res = await fetch("/api/admin/saas-licenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscriptionId,
          appName: newAppName.trim(),
          seatLimit: newSeatLimit,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Failed to issue license");
      }
      toast.success("License key provisioned");
      setNewAppName("");
      await loadProfile(subscriptionId);
    } catch (err: any) {
      toast.error(err?.message || "Could not issue license");
    } finally {
      setActionLoading(false);
    }
  };

  const handleLicenseAction = async (licenseId: string, action: "REVOKE" | "ACTIVATE" | "ROTATE") => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/admin/saas-licenses", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionId, licenseId, action }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Failed to update license");
      }
      toast.success(`License ${action.toLowerCase()}d`);
      await loadProfile(subscriptionId);
    } catch (err: any) {
      toast.error(err?.message || "License update failed");
    } finally {
      setActionLoading(false);
    }
  };

  const sub = profile?.subscription;
  const currency = sub?.currency || "KES";

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 dark:bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 h-full overflow-y-auto shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Subscriber 360° Control
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {sub?.user?.name || "Loading..."} · {sub?.user?.email || ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {loading || !sub ? (
          <div className="flex-1 flex items-center justify-center p-12 text-slate-500 dark:text-slate-400">
            <ArrowPathIcon className="w-6 h-6 animate-spin mr-2" />
            Loading subscriber profile...
          </div>
        ) : (
          <div className="p-6 space-y-6 flex-1">
            {/* Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <p className="text-[11px] uppercase text-slate-500 dark:text-slate-400 font-semibold">
                  Status
                </p>
                <p className="text-sm font-bold mt-1">{sub.status}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <p className="text-[11px] uppercase text-slate-500 dark:text-slate-400 font-semibold">
                  Plan
                </p>
                <p className="text-sm font-bold mt-1 truncate">{sub.plan?.name || "Custom"}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <p className="text-[11px] uppercase text-slate-500 dark:text-slate-400 font-semibold">
                  Amount
                </p>
                <p className="text-sm font-bold mt-1">
                  {currency} {(sub.amountPaid || 0).toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <p className="text-[11px] uppercase text-slate-500 dark:text-slate-400 font-semibold">
                  Renewal
                </p>
                <p className="text-sm font-bold mt-1">
                  {sub.renewalDate ? new Date(sub.renewalDate).toLocaleDateString() : "N/A"}
                </p>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
              {(["overview", "payments", "licenses", "dunning"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setActiveTab(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                    activeTab === t
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {activeTab === "overview" && (
              <div className="space-y-6">
                {/* Plan Upgrade / Downgrade with Proration */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
                  <h3 className="text-sm font-bold">Upgrade / Downgrade Plan (with Proration)</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={selectedPlanId}
                      onChange={(e) => setSelectedPlanId(e.target.value)}
                      className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    >
                      {(profile.availablePlans || []).map((p: any) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.currency || currency} {(p.priceMonthly ?? 0).toLocaleString()}/mo)
                        </option>
                      ))}
                    </select>
                    <select
                      value={selectedCycle}
                      onChange={(e) => setSelectedCycle(e.target.value as any)}
                      className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    >
                      <option value="MONTHLY">Monthly</option>
                      <option value="ANNUALLY">Annually</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={actionLoading || !selectedPlanId}
                    onClick={() =>
                      runAction("UPGRADE_DOWNGRADE", {
                        targetPlanId: selectedPlanId,
                        billingCycle: selectedCycle,
                      })
                    }
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    Apply Plan Change
                  </button>
                </div>

                {/* Quick Lifecycle Actions */}
                <div className="space-y-2">
                  <h3 className="text-sm font-bold">Lifecycle & Dunning Actions</h3>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => runAction("EXTEND_TRIAL", { days: 7 })}
                      className="px-3 py-2 rounded-lg text-xs font-semibold bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300 hover:opacity-90"
                    >
                      Extend Trial (+7d)
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => runAction("SEND_DUNNING_REMINDER")}
                      className="px-3 py-2 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 hover:opacity-90"
                    >
                      Send Dunning Reminder
                    </button>
                    {sub.status === "ACTIVE" ? (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => runAction("PAUSE")}
                        className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200"
                      >
                        Pause Subscription
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => runAction("REACTIVATE")}
                        className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                      >
                        Reactivate
                      </button>
                    )}
                    {sub.status !== "CANCELLED" && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => runAction("CANCEL")}
                        className="px-3 py-2 rounded-lg text-xs font-semibold bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        Cancel Subscription
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "payments" && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold">Payment History ({profile.payments?.length || 0})</h3>
                {(profile.payments || []).length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No payments recorded.</p>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                    {profile.payments.map((p: any) => (
                      <li key={p.id} className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold">
                            {p.type} · {p.gateway || "Gateway"}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {new Date(p.createdAt).toLocaleString()} {p.gatewayMessage ? `— ${p.gatewayMessage}` : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold">
                            {p.currency} {p.amount.toLocaleString()}
                          </p>
                          <span className="text-[10px] font-semibold uppercase">{p.status}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {activeTab === "licenses" && (
              <div className="space-y-4">
                <form onSubmit={handleIssueLicense} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder="Application name (e.g. CRM Pro)"
                    value={newAppName}
                    onChange={(e) => setNewAppName(e.target.value)}
                    className="flex-1 min-w-[180px] p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    required
                  />
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={newSeatLimit}
                    onChange={(e) => setNewSeatLimit(Number(e.target.value) || 1)}
                    className="w-24 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    title="Seat Limit"
                  />
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                  >
                    <PlusIcon className="w-4 h-4" />
                    Issue Key
                  </button>
                </form>

                {(profile.licenses || []).length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No license keys provisioned for this subscriber yet.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {profile.licenses.map((lic: any) => (
                      <li
                        key={lic.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold">{lic.appName}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              lic.status === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                                : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400"
                            }`}
                          >
                            {lic.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                          <code className="text-xs font-mono truncate">{lic.key}</code>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(lic.key);
                              toast.success("Copied key");
                            }}
                            className="p-1 text-slate-500 hover:text-indigo-600"
                            title="Copy license key"
                          >
                            <ClipboardDocumentIcon className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            Seats: {lic.seatsUsed ?? 1} / {lic.seatLimit ?? 5} · API calls:{" "}
                            {lic.apiCallsThisMonth ?? 0}
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleLicenseAction(lic.id, "ROTATE")}
                              className="text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              Rotate
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleLicenseAction(
                                  lic.id,
                                  lic.status === "ACTIVE" ? "REVOKE" : "ACTIVATE",
                                )
                              }
                              className="text-rose-600 dark:text-rose-400 hover:underline"
                            >
                              {lic.status === "ACTIVE" ? "Revoke" : "Activate"}
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {activeTab === "dunning" && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold">
                  Automated & Manual Dunning Log ({profile.dunningHistory?.length || 0})
                </h3>
                {sub.gracePeriodEndsAt && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    Grace period ends: {new Date(sub.gracePeriodEndsAt).toLocaleString()}
                  </p>
                )}
                {(profile.dunningHistory || []).length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No dunning reminders sent for this subscription.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {profile.dunningHistory.map((d: any, i: number) => (
                      <li
                        key={i}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex justify-between"
                      >
                        <span>
                          <strong>Attempt #{d.attempt}</strong> ({d.channel}) — {d.note}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {new Date(d.sentAt).toLocaleDateString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
