"use client";

import React, { useState, useEffect, useCallback } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  TruckIcon,
  ShieldCheckIcon,
  XCircleIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  MagnifyingGlassIcon,
  ArrowPathIcon,
  EyeIcon,
  SignalIcon,
  UserCircleIcon,
  DocumentTextIcon,
  Cog6ToothIcon,
  PhoneIcon,
  MapPinIcon,
} from "@heroicons/react/24/outline";

interface RiderItem {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  verificationStatus: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  isOnline: boolean;
  operatingCounty: string;
  operatingCity: string;
  rejectionReason?: string;
  createdAt: string;
  vehicles?: Array<{
    id: string;
    make: string;
    model: string;
    plateNumber: string;
    vehicleType: string;
    color: string;
    insuranceNumber?: string;
    insuranceExpiry?: string;
  }>;
  verifications?: Array<{
    idType: string;
    idNumber: string;
    idFrontUrl?: string;
    idBackUrl?: string;
    drivingLicenseNo?: string;
    drivingLicenseUrl?: string;
    selfieUrl?: string;
  }>;
}

interface OperationMetrics {
  totalRiders: number;
  onlineRiders: number;
  pendingVerifications: number;
  activeDeliveries: number;
  completedDeliveries: number;
  totalPlatformCommission: number;
  recentDeliveries: any[];
}

type OpsTab = "VERIFICATION" | "RIDERS" | "OPERATIONS" | "DISPUTES" | "CONFIG";

export default function SuperAdminDeliveriesPage() {
  const [activeTab, setActiveTab] = useState<OpsTab>("VERIFICATION");
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<OperationMetrics | null>(null);
  const [riders, setRiders] = useState<RiderItem[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Platform Fee & Escrow Config
  const [platformFeePercent, setPlatformFeePercent] = useState<number>(4.0);
  const [minRiderFee, setMinRiderFee] = useState<number>(100);
  const [escrowStats, setEscrowStats] = useState<any>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  // Inspection & Review Modal
  const [selectedRider, setSelectedRider] = useState<RiderItem | null>(null);
  const [reviewAction, setReviewAction] = useState<"APPROVE" | "REJECT" | "SUSPEND" | null>(null);
  const [reviewReason, setReviewReason] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  // Disputes
  const [disputes, setDisputes] = useState<any[]>([]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await fetch("/api/super-admin/deliveries/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionFeePercent: platformFeePercent,
          minRiderFee,
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success("Platform fee configuration updated");
        if (json.data?.stats) {
          setEscrowStats(json.data.stats);
        }
      } else {
        toast.error(json.message || "Failed to update configuration");
      }
    } catch {
      toast.error("Network error while saving config");
    } finally {
      setSavingConfig(false);
    }
  };

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [metRes, ridRes, disRes, cfgRes] = await Promise.all([
        fetch("/api/super-admin/deliveries/operations"),
        fetch("/api/super-admin/riders"),
        fetch("/api/super-admin/deliveries/disputes"),
        fetch("/api/super-admin/deliveries/config"),
      ]);

      const metJson = await metRes.json();
      const ridJson = await ridRes.json();
      const disJson = await disRes.json();
      const cfgJson = await cfgRes.json();

      if (metJson.success && metJson.metrics) {
        setMetrics({
          ...metJson.metrics,
          recentDeliveries: metJson.recentRequests || [],
        });
      }
      if (ridJson.success) setRiders(ridJson.data || []);
      if (disJson.success) setDisputes(disJson.data || []);
      if (cfgJson.success && cfgJson.data) {
        setPlatformFeePercent(cfgJson.data.transactionFeePercent);
        setMinRiderFee(cfgJson.data.minRiderFee);
        setEscrowStats(cfgJson.data.stats);
      }
    } catch {
      toast.error("Failed to load operations data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRider || !reviewAction) return;

    setSubmittingReview(true);
    try {
      const statusMap = {
        APPROVE: "APPROVED",
        REJECT: "REJECTED",
        SUSPEND: "SUSPENDED",
      };

      const res = await fetch(`/api/super-admin/riders/${selectedRider.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: statusMap[reviewAction],
          reason: reviewReason,
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast.success(`Rider status updated to ${statusMap[reviewAction]}`);
        setSelectedRider(null);
        setReviewAction(null);
        setReviewReason("");
        fetchData();
      } else {
        toast.error(data.message || "Failed to update rider status");
      }
    } catch {
      toast.error("Network error submitting review");
    } finally {
      setSubmittingReview(false);
    }
  };

  const filteredRiders = riders.filter((r) => {
    const matchesSearch =
      r.fullName.toLowerCase().includes(search.toLowerCase()) ||
      r.phone.toLowerCase().includes(search.toLowerCase()) ||
      r.operatingCity.toLowerCase().includes(search.toLowerCase()) ||
      (r.vehicles?.[0]?.plateNumber || "").toLowerCase().includes(search.toLowerCase());

    const matchesStatus =
      statusFilter === "ALL" ? true : r.verificationStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const pendingVerificationQueue = riders.filter(
    (r) => r.verificationStatus === "PENDING"
  );

  const tabs: Array<{
    id: OpsTab;
    label: string;
    badge?: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "VERIFICATION",
      label: "Verification Queue",
      badge: pendingVerificationQueue.length,
      icon: ShieldCheckIcon,
    },
    {
      id: "RIDERS",
      label: "Rider Directory",
      badge: riders.length,
      icon: UserCircleIcon,
    },
    {
      id: "OPERATIONS",
      label: "Live Dispatches",
      icon: SignalIcon,
    },
    {
      id: "DISPUTES",
      label: "Disputes",
      badge: disputes.length,
      icon: ExclamationTriangleIcon,
    },
    {
      id: "CONFIG",
      label: "Escrow & Fees",
      icon: Cog6ToothIcon,
    },
  ];

  const exampleFee = 500;
  const commissionAmount = (exampleFee * platformFeePercent) / 100;
  const netRiderPayout = exampleFee - commissionAmount;

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50 font-sans transition-colors duration-200">
      <Toaster
        position="top-right"
        toastOptions={{
          className:
            "!bg-white !text-zinc-900 !border !border-zinc-200 dark:!bg-zinc-900 dark:!text-zinc-100 dark:!border-zinc-800 !text-xs !font-semibold !rounded-xl !shadow-md",
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-16 space-y-6 sm:space-y-8">
        {/* --- TOP HEADER --- */}
        <header className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-orange-50 dark:bg-orange-500/10 border border-orange-200/80 dark:border-orange-500/20 text-[11px] font-bold uppercase tracking-wider text-orange-700 dark:text-orange-400">
                <ShieldCheckIcon className="w-3.5 h-3.5" />
                <span>Platform Authority</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
                Rider Network & Logistics Ops
              </h1>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                Centralized rider verification, real-time dispatch oversight, disputes, and escrow fee controls.
              </p>
            </div>

            <button
              type="button"
              onClick={() => fetchData()}
              disabled={loading}
              className="w-full sm:w-auto justify-center px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
            >
              <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh Ops</span>
            </button>
          </div>
        </header>

        {/* --- METRIC CARDS STRIP --- */}
        <section
          aria-label="Logistics Key Metrics"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4"
        >
          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Total Riders
            </p>
            <p className="text-2xl font-extrabold text-zinc-900 dark:text-white mt-1.5 tabular-nums">
              {metrics?.totalRiders || riders.length}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Pending Queue
            </p>
            <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1.5 tabular-nums">
              {metrics?.pendingVerifications ?? pendingVerificationQueue.length}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Online Fleet
            </p>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5 tabular-nums">
              {metrics?.onlineRiders || 0}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Active Trips
            </p>
            <p className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 mt-1.5 tabular-nums">
              {metrics?.activeDeliveries || 0}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Completed
            </p>
            <p className="text-2xl font-extrabold text-zinc-900 dark:text-white mt-1.5 tabular-nums">
              {metrics?.completedDeliveries || 0}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Commission Vol
            </p>
            <p className="text-lg sm:text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5 tabular-nums truncate">
              KES {(metrics?.totalPlatformCommission || 0).toLocaleString()}
            </p>
          </div>
        </section>

        {/* --- RESPONSIVE NAVIGATION TABS --- */}
        <nav
          aria-label="Operations Sections"
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-1.5 overflow-x-auto"
        >
          <div className="flex items-center gap-1.5 min-w-max">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                    isActive
                      ? "bg-orange-600 text-white"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === "number" && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-extrabold rounded-md tabular-nums ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* ================================================================= */}
        {/* TAB 1: VERIFICATION QUEUE                                         */}
        {/* ================================================================= */}
        {activeTab === "VERIFICATION" && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
                Pending Rider Applications
              </h2>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Inspect national ID, driving license, and vehicle records before approval
              </span>
            </div>

            {pendingVerificationQueue.length === 0 ? (
              <div className="p-12 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircleIcon className="w-6 h-6" />
                </div>
                <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
                  Verification Queue Is Clear
                </h3>
                <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                  All submitted rider applications have been reviewed and processed.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {pendingVerificationQueue.map((r) => {
                  const vehicle = r.vehicles?.[0];
                  const doc = r.verifications?.[0];

                  return (
                    <div
                      key={r.id}
                      className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200/80 dark:border-amber-500/20">
                              Pending Review
                            </span>
                            <h3 className="text-base font-extrabold text-zinc-900 dark:text-white mt-1.5 truncate">
                              {r.fullName}
                            </h3>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mt-0.5">
                              <PhoneIcon className="w-3.5 h-3.5 text-zinc-400" />
                              <span>{r.phone}</span>
                            </p>
                          </div>

                          <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 shrink-0">
                            <TruckIcon className="w-5 h-5" />
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 space-y-2 text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="text-zinc-500 dark:text-zinc-400">Service Zone:</span>
                            <span className="font-semibold text-zinc-800 dark:text-zinc-200 text-right">
                              {r.operatingCity}, {r.operatingCounty}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-zinc-500 dark:text-zinc-400">Vehicle Type:</span>
                            <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                              {vehicle?.vehicleType || "MOTORBIKE"}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-zinc-500 dark:text-zinc-400">Plate Number:</span>
                            <span className="font-mono font-bold text-orange-600 dark:text-orange-400">
                              {vehicle?.plateNumber || "Pending"}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-zinc-500 dark:text-zinc-400">ID / License:</span>
                            <span className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                              {doc?.idNumber || "Submitted"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRider(r);
                          setReviewAction(null);
                          setReviewReason("");
                        }}
                        className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white font-bold text-xs uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2"
                      >
                        <EyeIcon className="w-4 h-4" />
                        <span>Inspect Documents & Review</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 2: ALL RIDERS DIRECTORY                                       */}
        {/* ================================================================= */}
        {activeTab === "RIDERS" && (
          <section className="space-y-4">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 sm:p-4 flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
              <div className="relative w-full md:w-80">
                <MagnifyingGlassIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search rider name, phone, city, plate..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 text-xs sm:text-sm focus:outline-none focus:border-orange-500 transition-colors"
                />
              </div>

              <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800/80 p-1 rounded-xl border border-zinc-200/80 dark:border-zinc-700/80 overflow-x-auto">
                {["ALL", "APPROVED", "PENDING", "SUSPENDED"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                      statusFilter === st
                        ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white border border-zinc-200/80 dark:border-zinc-700"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 dark:bg-zinc-950/70 text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800 uppercase text-[11px] font-bold tracking-wider">
                    <tr>
                      <th className="px-5 py-3.5">Rider</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5">Dispatch State</th>
                      <th className="px-5 py-3.5">Vehicle</th>
                      <th className="px-5 py-3.5">Service Region</th>
                      <th className="px-5 py-3.5">Registered</th>
                      <th className="px-5 py-3.5 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                    {filteredRiders.map((r) => {
                      const vehicle = r.vehicles?.[0];
                      return (
                        <tr
                          key={r.id}
                          className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="px-5 py-4">
                            <p className="font-bold text-zinc-900 dark:text-white text-sm">
                              {r.fullName}
                            </p>
                            <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">{r.phone}</p>
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wide border ${
                                r.verificationStatus === "APPROVED"
                                  ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20"
                                  : r.verificationStatus === "SUSPENDED"
                                  ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/20"
                                  : "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20"
                              }`}
                            >
                              {r.verificationStatus}
                            </span>
                          </td>

                          <td className="px-5 py-4">
                            {r.isOnline ? (
                              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-bold">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                <span>ONLINE</span>
                              </span>
                            ) : (
                              <span className="text-zinc-400 dark:text-zinc-500 font-medium">
                                Offline
                              </span>
                            )}
                          </td>

                          <td className="px-5 py-4">
                            <p className="font-bold text-zinc-800 dark:text-zinc-200">
                              {vehicle?.make} {vehicle?.model || "Motorbike"}
                            </p>
                            <p className="font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {vehicle?.plateNumber || "—"}
                            </p>
                          </td>

                          <td className="px-5 py-4 text-zinc-700 dark:text-zinc-300">
                            <span className="inline-flex items-center gap-1">
                              <MapPinIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                              <span>
                                {r.operatingCity}, {r.operatingCounty}
                              </span>
                            </span>
                          </td>

                          <td className="px-5 py-4 text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {new Date(r.createdAt).toLocaleDateString()}
                          </td>

                          <td className="px-5 py-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRider(r);
                                setReviewAction(null);
                                setReviewReason("");
                              }}
                              className="p-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 transition-colors inline-flex"
                              title="Inspect Profile"
                            >
                              <EyeIcon className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {!filteredRiders.length && (
                      <tr>
                        <td
                          colSpan={7}
                          className="text-center py-12 text-zinc-500 dark:text-zinc-400"
                        >
                          No riders found matching your search or status filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 3: LIVE OPERATIONS & ACTIVE DELIVERIES                        */}
        {/* ================================================================= */}
        {activeTab === "OPERATIONS" && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
                Live Dispatches Across Stores
              </h2>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                External marketplace delivery requests and rider assignments
              </span>
            </div>

            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 dark:bg-zinc-950/70 text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800 uppercase text-[11px] font-bold tracking-wider">
                    <tr>
                      <th className="px-5 py-3.5">Order Ref</th>
                      <th className="px-5 py-3.5">Store</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5">Route</th>
                      <th className="px-5 py-3.5">Assigned Rider</th>
                      <th className="px-5 py-3.5">Rider Fee</th>
                      <th className="px-5 py-3.5">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                    {(metrics?.recentDeliveries || []).map((del) => (
                      <tr
                        key={del.id}
                        className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                      >
                        <td className="px-5 py-4 font-mono font-extrabold text-zinc-900 dark:text-white">
                          #{del.id.slice(-6).toUpperCase()}
                        </td>

                        <td className="px-5 py-4 font-semibold text-zinc-800 dark:text-zinc-200">
                          {del.company?.name || "Partner Store"}
                        </td>

                        <td className="px-5 py-4">
                          <span className="inline-flex px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
                            {del.status?.replace(/_/g, " ")}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <div className="space-y-0.5 max-w-xs">
                            <p className="text-zinc-500 dark:text-zinc-400 truncate">
                              From: {del.pickupAddress}
                            </p>
                            <p className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                              To: {del.dropoffAddress}
                            </p>
                          </div>
                        </td>

                        <td className="px-5 py-4">
                          {del.assignment?.riderProfile ? (
                            <div>
                              <p className="font-bold text-zinc-900 dark:text-white">
                                {del.assignment.riderProfile.fullName}
                              </p>
                              <p className="text-zinc-500 dark:text-zinc-400">
                                {del.assignment.riderProfile.phone}
                              </p>
                              {del.assignment.riderProfile.vehicles?.[0] && (
                                <p className="text-[11px] text-zinc-500 font-mono">
                                  {del.assignment.riderProfile.vehicles[0].plateNumber}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold">
                              Searching rider...
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4 font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          KES {(del.finalAgreedFee || del.offeredRiderFee || 0).toLocaleString()}
                        </td>

                        <td className="px-5 py-4 text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {new Date(del.createdAt).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}

                    {(!metrics?.recentDeliveries || metrics.recentDeliveries.length === 0) && (
                      <tr>
                        <td
                          colSpan={7}
                          className="text-center py-12 text-zinc-500 dark:text-zinc-400"
                        >
                          No active dispatches right now.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 4: DISPUTES                                                   */}
        {/* ================================================================= */}
        {activeTab === "DISPUTES" && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
                Delivery Disputes & Escalations
              </h2>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Reported issues from stores or riders
              </span>
            </div>

            {disputes.length === 0 ? (
              <div className="p-12 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircleIcon className="w-6 h-6" />
                </div>
                <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
                  No Open Disputes
                </h3>
                <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                  All deliveries are running smoothly with no unresolved disputes.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {disputes.map((dsp) => (
                  <div
                    key={dsp.id}
                    className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
                        Dispute #{dsp.id.slice(-6).toUpperCase()}
                      </span>
                      <h3 className="font-bold text-zinc-900 dark:text-white text-sm">
                        {dsp.reason}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{dsp.details}</p>
                    </div>
                    <span className="self-start sm:self-center px-3 py-1 rounded-lg text-xs font-bold uppercase bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                      {dsp.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 5: ESCROW & PLATFORM FEE CONFIGURATION                        */}
        {/* ================================================================= */}
        {activeTab === "CONFIG" && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h2 className="text-base font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
                  <Cog6ToothIcon className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                  <span>Ghuba Escrow & Platform Transaction Cost Controls</span>
                </h2>
                <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Configure platform transaction fee rates on rider trips and monitor escrow liquidity.
                </p>
              </div>

              <button
                type="button"
                onClick={() => fetchData()}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-bold hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowPathIcon className="w-3.5 h-3.5" />
                <span>Refresh Stats</span>
              </button>
            </div>

            {/* Financial Escrow Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Total Escrow Deposited
                </span>
                <p className="text-2xl font-extrabold text-zinc-900 dark:text-white tabular-nums">
                  KES {(escrowStats?.totalEscrowDeposited || 0).toLocaleString()}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Store prepayments held in Ghuba escrow
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Platform Commission
                </span>
                <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  KES {(escrowStats?.totalPlatformCommission || 0).toLocaleString()}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Earned from transaction fee share
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                  Released to Riders
                </span>
                <p className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 tabular-nums">
                  KES {(escrowStats?.totalEscrowReleased || 0).toLocaleString()}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Net payouts settled to rider wallets
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Active in Escrow
                </span>
                <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  KES {(escrowStats?.activeEscrowLocked || 0).toLocaleString()}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Locked pending delivery confirmation
                </p>
              </div>
            </div>

            {/* Config Form & Settlement Rules */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-6">
                <div>
                  <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white uppercase tracking-wider">
                    Platform Fee Settings
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    Adjust the transaction fee percentage and minimum rider trip floor across active dispatches.
                  </p>
                </div>

                <form onSubmit={handleSaveConfig} className="space-y-6">
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-zinc-700 dark:text-zinc-200">
                        Platform Transaction Fee (%)
                      </label>
                      <span className="text-sm font-mono font-extrabold text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-500/10 px-3 py-1 rounded-lg border border-orange-200/80 dark:border-orange-500/20 tabular-nums">
                        {platformFeePercent}%
                      </span>
                    </div>

                    <input
                      type="range"
                      min="0"
                      max="20"
                      step="0.5"
                      value={platformFeePercent}
                      onChange={(e) => setPlatformFeePercent(parseFloat(e.target.value))}
                      className="w-full h-2 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-orange-600"
                    />

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">Presets:</span>
                      {[2.0, 3.0, 4.0, 5.0, 7.5, 10.0].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setPlatformFeePercent(preset)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors tabular-nums ${
                            platformFeePercent === preset
                              ? "bg-orange-600 text-white"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                          }`}
                        >
                          {preset}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-200">
                      Minimum Rider Trip Floor Fee (KES)
                    </label>
                    <input
                      type="number"
                      min="50"
                      step="10"
                      value={minRiderFee}
                      onChange={(e) => setMinRiderFee(parseFloat(e.target.value) || 50)}
                      className="w-full px-4 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white font-mono text-sm focus:outline-none focus:border-orange-500 transition-colors"
                    />
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Stores cannot dispatch delivery requests below this minimum trip floor.
                    </p>
                  </div>

                  {/* Example Breakdown Simulator */}
                  <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Sample Trip Calculation (KES {exampleFee.toFixed(0)} Fee)
                    </p>
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-500 dark:text-zinc-400">
                        Offered / Accepted Rider Fee:
                      </span>
                      <span className="font-mono font-bold text-zinc-900 dark:text-white tabular-nums">
                        KES {exampleFee.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-500 dark:text-zinc-400">
                        Platform Fee ({platformFeePercent}%):
                      </span>
                      <span className="font-mono font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                        KES {commissionAmount.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs border-t border-zinc-200 dark:border-zinc-800 pt-2">
                      <span className="text-zinc-800 dark:text-zinc-200 font-bold">
                        Net Rider Payout:
                      </span>
                      <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        KES {netRiderPayout.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingConfig}
                      className="w-full sm:w-auto justify-center px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white font-bold text-xs uppercase tracking-wider transition-colors inline-flex items-center gap-2 disabled:opacity-60"
                    >
                      {savingConfig ? (
                        <>
                          <ArrowPathIcon className="w-4 h-4 animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircleIcon className="w-4 h-4" />
                          <span>Save Configuration</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>

              {/* Settlement Protocol Cards */}
              <div className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-4">
                <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white uppercase tracking-wider">
                  Escrow Settlement Rules
                </h3>

                <div className="space-y-3 text-xs">
                  <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 space-y-1">
                    <p className="font-bold text-emerald-700 dark:text-emerald-400">
                      1. Ghuba Escrow (Prepaid)
                    </p>
                    <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
                      Funds are locked in escrow upon request or bid acceptance. Once delivery OTP is confirmed, {platformFeePercent}% is retained as platform fee and the balance credits the rider.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 space-y-1">
                    <p className="font-bold text-amber-700 dark:text-amber-400">
                      2. Cash on Pickup (COP)
                    </p>
                    <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
                      Rider collects the delivery fee from the store at pickup while the {platformFeePercent}% transaction fee is deducted from the rider&apos;s platform wallet.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 space-y-1">
                    <p className="font-bold text-blue-700 dark:text-blue-400">
                      3. Cash on Delivery (COD)
                    </p>
                    <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
                      Rider collects payment from the customer at dropoff, and the {platformFeePercent}% platform fee is settled against the rider&apos;s wallet balance.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* ================================================================= */}
      {/* MODAL: RIDER APPLICATION DOSSIER & REVIEW                         */}
      {/* ================================================================= */}
      {selectedRider && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-5 sm:p-6 space-y-5 my-8">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                  Rider Verification Dossier
                </span>
                <h3 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white mt-0.5">
                  {selectedRider.fullName}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {selectedRider.phone} • {selectedRider.operatingCity},{" "}
                  {selectedRider.operatingCounty}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRider(null)}
                aria-label="Close modal"
                className="p-2 rounded-xl text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <XCircleIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Identity & Vehicle Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
                <p className="font-bold text-zinc-900 dark:text-white uppercase text-[11px] tracking-wider">
                  Identity Credentials
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  ID Type:{" "}
                  <strong className="text-zinc-900 dark:text-white">
                    {selectedRider.verifications?.[0]?.idType || "NATIONAL_ID"}
                  </strong>
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  ID Number:{" "}
                  <strong className="text-zinc-900 dark:text-white font-mono">
                    {selectedRider.verifications?.[0]?.idNumber || "—"}
                  </strong>
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  Driving License:{" "}
                  <strong className="text-zinc-900 dark:text-white font-mono">
                    {selectedRider.verifications?.[0]?.drivingLicenseNo || "N/A"}
                  </strong>
                </p>

                <div className="pt-2 space-y-1.5">
                  {selectedRider.verifications?.[0]?.idFrontUrl && (
                    <a
                      href={selectedRider.verifications[0].idFrontUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-orange-600 dark:text-orange-400 hover:underline font-semibold inline-flex items-center gap-1.5"
                    >
                      <DocumentTextIcon className="w-4 h-4" />
                      <span>View ID Document Photo</span>
                    </a>
                  )}
                  {selectedRider.verifications?.[0]?.selfieUrl && (
                    <div>
                      <a
                        href={selectedRider.verifications[0].selfieUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-orange-600 dark:text-orange-400 hover:underline font-semibold inline-flex items-center gap-1.5"
                      >
                        <UserCircleIcon className="w-4 h-4" />
                        <span>View Verification Selfie</span>
                      </a>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
                <p className="font-bold text-zinc-900 dark:text-white uppercase text-[11px] tracking-wider">
                  Vehicle Verification
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  Type:{" "}
                  <strong className="text-zinc-900 dark:text-white">
                    {selectedRider.vehicles?.[0]?.vehicleType || "MOTORBIKE"}
                  </strong>
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  Make & Model:{" "}
                  <strong className="text-zinc-900 dark:text-white">
                    {selectedRider.vehicles?.[0]?.make} {selectedRider.vehicles?.[0]?.model}
                  </strong>
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  Plate:{" "}
                  <strong className="text-zinc-900 dark:text-white font-mono">
                    {selectedRider.vehicles?.[0]?.plateNumber || "—"}
                  </strong>
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  Insurance Policy:{" "}
                  <strong className="text-zinc-900 dark:text-white font-mono">
                    {selectedRider.vehicles?.[0]?.insuranceNumber || "Active"}
                  </strong>
                </p>
              </div>
            </div>

            {/* Decision Controls */}
            <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500 dark:text-zinc-400 font-medium">
                  Current Status:
                </span>
                <span className="font-extrabold text-zinc-900 dark:text-white uppercase">
                  {selectedRider.verificationStatus}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setReviewAction("APPROVE")}
                  className={`py-2.5 px-2 rounded-xl font-bold text-xs transition-colors ${
                    reviewAction === "APPROVE"
                      ? "bg-emerald-600 text-white"
                      : "bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => setReviewAction("REJECT")}
                  className={`py-2.5 px-2 rounded-xl font-bold text-xs transition-colors ${
                    reviewAction === "REJECT"
                      ? "bg-rose-600 text-white"
                      : "bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => setReviewAction("SUSPEND")}
                  className={`py-2.5 px-2 rounded-xl font-bold text-xs transition-colors ${
                    reviewAction === "SUSPEND"
                      ? "bg-amber-600 text-white"
                      : "bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  Suspend
                </button>
              </div>

              {reviewAction && (
                <form
                  onSubmit={handleReviewSubmit}
                  className="space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800"
                >
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    Audit Note / Reason for {reviewAction}:
                  </label>
                  <input
                    type="text"
                    required={reviewAction !== "APPROVE"}
                    placeholder={
                      reviewAction === "APPROVE"
                        ? "Optional approval note"
                        : "Reason required for audit log"
                    }
                    value={reviewReason}
                    onChange={(e) => setReviewReason(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white text-xs focus:outline-none focus:border-orange-500"
                  />

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setReviewAction(null)}
                      className="px-4 py-2 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-bold hover:bg-zinc-300/70 dark:hover:bg-zinc-700 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs uppercase tracking-wider transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {submittingReview ? (
                        <>
                          <ArrowPathIcon className="w-4 h-4 animate-spin" />
                          <span>Updating...</span>
                        </>
                      ) : (
                        <span>Confirm Action</span>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}