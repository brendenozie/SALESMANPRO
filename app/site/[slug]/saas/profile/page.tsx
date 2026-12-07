"use client";

import React, { useEffect, useState, ChangeEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  KeyIcon,
  CreditCardIcon,
  DocumentTextIcon,
  ClipboardDocumentIcon,
  ArrowPathIcon,
  SparklesIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import { toast } from "react-hot-toast";
import CustomerDownloadsPanel from "@/components/site/shared/CustomerDownloadsPanel";
import Section from "@/components/site/Section/Section";
import { useStore } from "@/contexts/StoreContext";
import { useStateContext } from "@/contexts/ContextProvider";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function ProfilePage() {
  const _routeParams = useParams();
  const router = useRouter();
  const storeSlug = String((_routeParams as any)?.slug || "");
  const store = useStore();
  const { user } = useStateContext();

  const [activeTab, setActiveTab] = useState<
    "subscription" | "licenses" | "billing" | "downloads" | "profile"
  >("subscription");

  const [portalLoading, setPortalLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [portalData, setPortalData] = useState<any>(null);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [selectedCycle, setSelectedCycle] = useState<"MONTHLY" | "ANNUALLY">("MONTHLY");

  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [avatarPreview, setAvatarPreview] = useState(user?.avatarUrl || "/default-avatar.png");
  const [message, setMessage] = useState("");

  const fetchPortal = async () => {
    if (!storeSlug) return;
    setPortalLoading(true);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(storeSlug)}/saas/my-subscription`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.success) {
          setPortalData(json.data);
          const firstSub = json.data?.subscriptions?.[0];
          if (firstSub?.plan?.id) setSelectedPlanId(firstSub.plan.id);
          if (firstSub?.billingCycle) setSelectedCycle(firstSub.billingCycle);
        }
      }
    } catch {
    } finally {
      setPortalLoading(false);
    }
  };

  useEffect(() => {
    fetchPortal();
  }, [storeSlug]);

  const handleSelfServiceAction = async (
    subscriptionId: string,
    action: "SWITCH_PLAN" | "RETRY_PAYMENT" | "CANCEL_AT_PERIOD_END",
  ) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(storeSlug)}/saas/my-subscription`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscriptionId,
          action,
          ...(action === "SWITCH_PLAN"
            ? { targetPlanId: selectedPlanId, billingCycle: selectedCycle }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Action failed");
      }
      toast.success(json.message || "Updated");
      if (json.checkoutUrl) {
        router.push(json.checkoutUrl);
        return;
      }
      await fetchPortal();
    } catch (err: any) {
      toast.error(err?.message || "Could not complete action");
    } finally {
      setActionLoading(false);
    }
  };

  const handleAvatarChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    try {
      const res = await fetch(`${apiBaseUrl}/user/update`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone }),
      });
      setMessage(res.ok ? "Profile updated!" : "Update failed.");
    } catch {
      setMessage("Error updating profile");
    }
  };

  if (!store) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950 text-gray-800 dark:text-gray-200">
        <p className="text-xl font-semibold">Store not found</p>
      </div>
    );
  }

  const subscriptions = portalData?.subscriptions || [];
  const activeSub = subscriptions[0] || null;
  const plans = portalData?.plans || [];
  const licenses = portalData?.licenses || [];
  const payments = portalData?.payments || [];
  const invoices = portalData?.invoices || [];
  const currency = portalData?.currency || "KES";

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-screen py-8">
      <Section title="">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold">
                SaaS Account & Subscriptions
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Manage your plan, license keys, billing history, and account details.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchPortal}
              disabled={portalLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              <ArrowPathIcon className={`w-4 h-4 ${portalLoading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            {(
              [
                { id: "subscription", label: "My Subscription" },
                { id: "licenses", label: `License Keys (${licenses.length})` },
                { id: "billing", label: "Invoices & Payments" },
                { id: "downloads", label: "Downloads" },
                { id: "profile", label: "Profile" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                  activeTab === tab.id
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Subscription Tab */}
          {activeTab === "subscription" && (
            <div className="space-y-6">
              {!activeSub ? (
                <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                  <SparklesIcon className="w-10 h-10 mx-auto text-indigo-500" />
                  <h2 className="text-lg font-bold">No Active Subscription</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Explore available plans to activate your workspace and license keys.
                  </p>
                  <button
                    type="button"
                    onClick={() => router.push(`/site/${storeSlug}/saas/products`)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                  >
                    Browse SaaS Products
                  </button>
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
                  {activeSub.status === "PAST_DUE" && (
                    <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2">
                        <ExclamationTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
                        <div className="text-sm">
                          <p className="font-bold">Payment past due</p>
                          <p className="text-xs">
                            {activeSub.gracePeriodEndsAt
                              ? `Grace period ends ${new Date(activeSub.gracePeriodEndsAt).toLocaleDateString()}.`
                              : "Retry payment to avoid service interruption."}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleSelfServiceAction(activeSub.id, "RETRY_PAYMENT")}
                        className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0"
                      >
                        Retry Payment
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-xs uppercase font-semibold text-slate-500 dark:text-slate-400">
                        Current Plan
                      </p>
                      <p className="text-lg font-bold mt-1">
                        {activeSub.plan?.name || "Standard"}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {activeSub.billingCycle} · {currency}{" "}
                        {(activeSub.amountPaid || 0).toLocaleString()}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-xs uppercase font-semibold text-slate-500 dark:text-slate-400">
                        Status
                      </p>
                      <p className="text-lg font-bold mt-1">{activeSub.status}</p>
                      {activeSub.cancelAtPeriodEnd && (
                        <p className="text-xs text-rose-500 mt-0.5">Cancels at period end</p>
                      )}
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-xs uppercase font-semibold text-slate-500 dark:text-slate-400">
                        Next Renewal
                      </p>
                      <p className="text-lg font-bold mt-1">
                        {activeSub.renewalDate
                          ? new Date(activeSub.renewalDate).toLocaleDateString()
                          : "N/A"}
                      </p>
                    </div>
                  </div>

                  {plans.length > 0 && (
                    <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
                      <h3 className="text-sm font-bold">Switch Plan</h3>
                      <div className="flex flex-wrap gap-3">
                        <select
                          value={selectedPlanId}
                          onChange={(e) => setSelectedPlanId(e.target.value)}
                          className="flex-1 min-w-[200px] p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                        >
                          {plans.map((p: any) => (
                            <option key={p.id} value={p.id}>
                              {p.name} — {p.currency || currency}{" "}
                              {(p.priceMonthly ?? 0).toLocaleString()}/mo
                            </option>
                          ))}
                        </select>
                        <select
                          value={selectedCycle}
                          onChange={(e) => setSelectedCycle(e.target.value as any)}
                          className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                        >
                          <option value="MONTHLY">Monthly</option>
                          <option value="ANNUALLY">Annually</option>
                        </select>
                        <button
                          type="button"
                          disabled={actionLoading || !selectedPlanId}
                          onClick={() => handleSelfServiceAction(activeSub.id, "SWITCH_PLAN")}
                          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
                        >
                          Update Plan
                        </button>
                      </div>
                    </div>
                  )}

                  {!activeSub.cancelAtPeriodEnd && activeSub.status === "ACTIVE" && (
                    <div className="border-t border-slate-200 dark:border-slate-800 pt-4 flex justify-end">
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() =>
                          handleSelfServiceAction(activeSub.id, "CANCEL_AT_PERIOD_END")
                        }
                        className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        Cancel at end of billing period
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* License Keys Tab */}
          {activeTab === "licenses" && (
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <KeyIcon className="w-5 h-5 text-indigo-500" />
                Provisioned License Keys
              </h2>
              {licenses.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No license keys have been provisioned for your account yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {licenses.map((lic: any) => (
                    <div
                      key={lic.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm">{lic.appName}</span>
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
                      <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-950 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                        <code className="text-xs font-mono truncate">{lic.key}</code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(lic.key);
                            toast.success("License key copied");
                          }}
                          className="p-1 text-slate-500 hover:text-indigo-600"
                        >
                          <ClipboardDocumentIcon className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Seats: {lic.seatsUsed ?? 1} / {lic.seatLimit ?? 5} · API calls this month:{" "}
                        {lic.apiCallsThisMonth ?? 0}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Billing & Invoices Tab */}
          {activeTab === "billing" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <CreditCardIcon className="w-5 h-5 text-indigo-500" />
                  Payment History
                </h2>
                {payments.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">No payments yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {payments.map((p: any) => (
                      <li key={p.id} className="py-3 flex justify-between text-sm">
                        <div>
                          <p className="font-semibold">
                            {p.type} · {p.gateway || "Gateway"}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {new Date(p.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold">
                            {p.currency} {p.amount.toLocaleString()}
                          </p>
                          <span className="text-xs text-slate-500">{p.status}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <DocumentTextIcon className="w-5 h-5 text-indigo-500" />
                  Invoices
                </h2>
                {invoices.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">No invoices found.</p>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {invoices.map((inv: any) => (
                      <li key={inv.id} className="py-3 flex justify-between items-center text-sm">
                        <div>
                          <p className="font-semibold">{inv.invoiceNumber}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Due {new Date(inv.dueDate).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold">
                            {inv.currency} {(inv.amount || 0).toLocaleString()}
                          </p>
                          <span className="text-xs font-semibold">{inv.status}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {activeTab === "downloads" && (
            <CustomerDownloadsPanel slug={storeSlug || (store as any)?.slug || ""} />
          )}

          {activeTab === "profile" && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl space-y-6"
            >
              <div className="flex items-center space-x-6">
                <div className="relative group">
                  <img
                    src={avatarPreview}
                    alt="Avatar"
                    className="w-20 h-20 rounded-full object-cover border-2 border-indigo-500"
                  />
                  <label className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded-full transition-opacity cursor-pointer">
                    <input type="file" className="hidden" onChange={handleAvatarChange} />
                    <span className="text-white text-xs">Change</span>
                  </label>
                </div>
                <div>
                  <h2 className="text-xl font-bold">{user?.name || "Subscriber"}</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{user?.email || ""}</p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full Name"
                  className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone"
                  className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
                <div className="sm:col-span-3 flex items-center gap-3">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
                  >
                    Save Profile
                  </button>
                  {message && (
                    <span className="text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircleIcon className="w-4 h-4" />
                      {message}
                    </span>
                  )}
                </div>
              </form>
            </motion.div>
          )}
        </div>
      </Section>
    </div>
  );
}
