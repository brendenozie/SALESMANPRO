"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  BellAlertIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ArrowPathIcon,
  PaperAirplaneIcon,
  DevicePhoneMobileIcon,
  ComputerDesktopIcon,
  GlobeAltIcon,
  MagnifyingGlassIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";

type CommandTab = "DELIVERIES" | "EVENTS" | "DEVICES" | "BROADCAST";

export default function NotificationOpsClient() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<CommandTab>("DELIVERIES");
  const [searchQuery, setSearchQuery] = useState("");
  const [retryingId, setRetryingId] = useState<string | null>(null);

  // Broadcast state
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastSeverity, setBroadcastSeverity] = useState<"INFO" | "WARNING" | "CRITICAL">("INFO");
  const [broadcastScope, setBroadcastScope] = useState<"ALL" | "SUPER_ADMINS" | "STORE_ADMINS">("ALL");
  const [broadcastChannels, setBroadcastChannels] = useState<string[]>([
    "IN_APP",
    "PUSH_ANDROID",
    "PUSH_DESKTOP",
  ]);
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastSuccess, setBroadcastSuccess] = useState<string | null>(null);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);

  const fetchTelemetry = useCallback(async () => {
    try {
      setRefreshing(true);
      const res = await fetch("/api/super-admin/notifications");
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setData(json);
        }
      }
    } catch (err) {
      console.error("Failed to load notification telemetry:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchTelemetry();
    const interval = setInterval(fetchTelemetry, 30000);
    return () => clearInterval(interval);
  }, [fetchTelemetry]);

  const handleRetry = async (attemptId: string) => {
    try {
      setRetryingId(attemptId);
      const res = await fetch("/api/super-admin/notifications/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId }),
      });
      if (res.ok) {
        await fetchTelemetry();
      }
    } catch (err) {
      console.error("Failed to retry delivery:", err);
    } finally {
      setRetryingId(null);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) return;

    try {
      setBroadcasting(true);
      setBroadcastSuccess(null);
      setBroadcastError(null);

      const res = await fetch("/api/super-admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: broadcastTitle.trim(),
          message: broadcastMessage.trim(),
          severity: broadcastSeverity,
          targetScope: broadcastScope,
          channels: broadcastChannels,
        }),
      });

      const json = await res.json();
      if (json.success) {
        setBroadcastSuccess(
          `Broadcast published to ${json.recipientCount ?? "all"} recipients.`
        );
        setBroadcastTitle("");
        setBroadcastMessage("");
        await fetchTelemetry();
      } else {
        setBroadcastError(json.message || "Failed to publish broadcast");
      }
    } catch (err: any) {
      setBroadcastError(err?.message || "Network error");
    } finally {
      setBroadcasting(false);
    }
  };

  const toggleChannel = (ch: string) => {
    setBroadcastChannels((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]
    );
  };

  const stats = data?.stats || {
    totalNotifications: 0,
    totalRecipients: 0,
    totalDevices: 0,
    deliveriesByStatus: {},
    devicesByPlatform: {},
  };

  const deliveredCount = stats.deliveriesByStatus["DELIVERED"] || 0;
  const failedCount = stats.deliveriesByStatus["FAILED"] || 0;
  const queuedCount = stats.deliveriesByStatus["QUEUED"] || 0;
  const totalDeliveries = deliveredCount + failedCount + queuedCount;
  const successRate =
    totalDeliveries > 0 ? Math.round((deliveredCount / totalDeliveries) * 100) : 100;

  const tabs: Array<{ id: CommandTab; label: string; meta?: string }> = [
    {
      id: "DELIVERIES",
      label: "Delivery Monitor",
      meta: failedCount > 0 ? `${failedCount} Failed` : "Healthy",
    },
    {
      id: "EVENTS",
      label: "Event Audit Log",
    },
    {
      id: "DEVICES",
      label: "Device Registry",
      meta: `${stats.totalDevices}`,
    },
    {
      id: "BROADCAST",
      label: "Broadcast Publisher",
    },
  ];

  const availableChannels = [
    { id: "IN_APP", label: "In-App Center" },
    { id: "EMAIL", label: "Email Relay" },
    { id: "PUSH_ANDROID", label: "Android FCM" },
    { id: "PUSH_DESKTOP", label: "Desktop Toast" },
  ];

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50 font-sans transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-16 space-y-6 sm:space-y-8">
        {/* --- TOP HEADER --- */}
        <header className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-500/10 border border-orange-200/80 dark:border-orange-500/20 text-orange-600 dark:text-orange-400 shrink-0">
                <BellAlertIcon className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
                    Notification Command Center
                  </h1>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
                    Telemetry & Dispatch
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Monitor delivery reliability, multi-platform devices, event logs, and system broadcasts.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab("BROADCAST")}
                className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-4 py-2.5 bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
              >
                <PaperAirplaneIcon className="h-4 w-4" />
                <span>New Broadcast</span>
              </button>

              <button
                type="button"
                onClick={fetchTelemetry}
                disabled={refreshing || loading}
                className="p-2.5 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-60"
                title="Refresh Telemetry"
                aria-label="Refresh Telemetry"
              >
                <ArrowPathIcon
                  className={`h-4 w-4 ${refreshing ? "animate-spin text-orange-600 dark:text-orange-400" : ""}`}
                />
              </button>
            </div>
          </div>
        </header>

        {/* --- KPI SUMMARY GRID --- */}
        <section
          aria-label="Notification Telemetry Summary"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Total Published
              </span>
              <BellAlertIcon className="h-5 w-5 text-orange-600 dark:text-orange-400" />
            </div>
            <p className="text-3xl font-extrabold text-zinc-900 dark:text-white mt-3 tracking-tight tabular-nums">
              {stats.totalNotifications.toLocaleString()}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Events across all tenants
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Delivery Success Rate
              </span>
              <CheckCircleIcon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-3 tracking-tight tabular-nums">
              {successRate}%
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
              {deliveredCount.toLocaleString()} delivered • {failedCount.toLocaleString()} failed
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Recipients Reached
              </span>
              <ShieldCheckIcon className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <p className="text-3xl font-extrabold text-zinc-900 dark:text-white mt-3 tracking-tight tabular-nums">
              {stats.totalRecipients.toLocaleString()}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Targeted recipient deliveries
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Registered Devices
              </span>
              <DevicePhoneMobileIcon className="h-5 w-5 text-zinc-500 dark:text-zinc-400" />
            </div>
            <p className="text-3xl font-extrabold text-zinc-900 dark:text-white mt-3 tracking-tight tabular-nums">
              {stats.totalDevices.toLocaleString()}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
              <span>Android: {stats.devicesByPlatform["ANDROID"] || 0}</span>
              <span>Desktop: {stats.devicesByPlatform["WINDOWS_DESKTOP"] || 0}</span>
              <span>Web: {stats.devicesByPlatform["WEB"] || 0}</span>
            </div>
          </div>
        </section>

        {/* --- SCROLLABLE NAVIGATION TABS --- */}
        <nav
          aria-label="Notification Command Sections"
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-1.5 overflow-x-auto"
        >
          <div className="flex items-center gap-1.5 min-w-max">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                    isActive
                      ? "bg-orange-600 text-white"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.meta && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                        isActive
                          ? "bg-white/20 text-white"
                          : tab.id === "DELIVERIES" && failedCount > 0
                          ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                      }`}
                    >
                      {tab.meta}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* ================================================================= */}
        {/* TAB 1: DELIVERY MONITOR                                           */}
        {/* ================================================================= */}
        {activeTab === "DELIVERIES" && (
          <section className="space-y-5">
            {failedCount > 0 ? (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300 flex items-start sm:items-center gap-3">
                <ExclamationCircleIcon className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5 sm:mt-0" />
                <div>
                  <p className="text-sm font-bold text-rose-950 dark:text-white">
                    {failedCount} Failed Channel {failedCount === 1 ? "Delivery" : "Deliveries"} Detected
                  </p>
                  <p className="text-xs text-rose-700 dark:text-rose-300/80 mt-0.5">
                    Inspect error details below and trigger manual retries where needed.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 flex items-start sm:items-center gap-3">
                <CheckCircleIcon className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
                <div>
                  <p className="text-sm font-bold text-emerald-950 dark:text-white">
                    All Notification Channels Operational
                  </p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-300/80 mt-0.5">
                    Email relay, Android FCM push, and Windows Desktop toast channels are reporting healthy delivery.
                  </p>
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <div className="p-4 sm:px-5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                  Failed Deliveries Log
                </h2>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Automatic retries capped at 3 attempts
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 dark:bg-zinc-950/70 text-zinc-500 dark:text-zinc-400 font-bold uppercase text-[11px] tracking-wider border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="p-3.5 sm:px-5">Notification</th>
                      <th className="p-3.5 sm:px-5">Channel</th>
                      <th className="p-3.5 sm:px-5">Destination</th>
                      <th className="p-3.5 sm:px-5">Error Message</th>
                      <th className="p-3.5 sm:px-5">Attempts</th>
                      <th className="p-3.5 sm:px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 text-zinc-600 dark:text-zinc-400">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-zinc-500">
                          Loading delivery telemetry...
                        </td>
                      </tr>
                    ) : !data?.failedDeliveries || data.failedDeliveries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-zinc-500 dark:text-zinc-400">
                          No failed deliveries recorded.
                        </td>
                      </tr>
                    ) : (
                      data.failedDeliveries.map((attempt: any) => (
                        <tr
                          key={attempt.id}
                          className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="p-3.5 sm:px-5">
                            <p className="font-bold text-zinc-900 dark:text-white">
                              {attempt.notification?.title || "Notification"}
                            </p>
                            <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {attempt.notification?.eventType || "EVENT"}
                            </p>
                          </td>
                          <td className="p-3.5 sm:px-5">
                            <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                              {attempt.channel}
                            </span>
                          </td>
                          <td className="p-3.5 sm:px-5 font-mono text-zinc-700 dark:text-zinc-300 text-[11px]">
                            {attempt.destination
                              ? `${attempt.destination.slice(0, 24)}${
                                  attempt.destination.length > 24 ? "..." : ""
                                }`
                              : "—"}
                          </td>
                          <td className="p-3.5 sm:px-5 text-rose-700 dark:text-rose-400 font-mono text-[11px] max-w-xs truncate">
                            {attempt.error || "Unknown error"}
                          </td>
                          <td className="p-3.5 sm:px-5 font-bold text-zinc-800 dark:text-zinc-200 tabular-nums">
                            {attempt.attempts}
                          </td>
                          <td className="p-3.5 sm:px-5 text-right">
                            <button
                              type="button"
                              onClick={() => handleRetry(attempt.id)}
                              disabled={retryingId === attempt.id}
                              className="px-3 py-1.5 bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/30 hover:bg-orange-100 dark:hover:bg-orange-500/20 text-orange-700 dark:text-orange-400 font-bold rounded-lg text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {retryingId === attempt.id ? "Retrying..." : "Retry Now"}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 2: EVENT AUDIT LOG                                            */}
        {/* ================================================================= */}
        {activeTab === "EVENTS" && (
          <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            <div className="p-4 sm:px-5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                Recent Notification Events
              </h2>
              <div className="relative w-full sm:w-72">
                <MagnifyingGlassIcon className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Filter by title or event type..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-orange-500 transition-colors"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 dark:bg-zinc-950/70 text-zinc-500 dark:text-zinc-400 font-bold uppercase text-[11px] tracking-wider border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="p-3.5 sm:px-5">Severity</th>
                    <th className="p-3.5 sm:px-5">Title & Message</th>
                    <th className="p-3.5 sm:px-5">Event Type</th>
                    <th className="p-3.5 sm:px-5">Read Ratio</th>
                    <th className="p-3.5 sm:px-5">Channels</th>
                    <th className="p-3.5 sm:px-5">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 text-zinc-600 dark:text-zinc-400">
                  {(data?.recentNotifications || [])
                    .filter((n: any) =>
                      searchQuery
                        ? n.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          n.eventType?.toLowerCase().includes(searchQuery.toLowerCase())
                        : true
                    )
                    .map((item: any) => {
                      const readCount = item.recipients?.filter((r: any) => r.read).length || 0;
                      const totalRecipients = item.recipients?.length || 0;

                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="p-3.5 sm:px-5">
                            {item.severity === "CRITICAL" ? (
                              <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30">
                                CRITICAL
                              </span>
                            ) : item.severity === "WARNING" ? (
                              <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
                                WARNING
                              </span>
                            ) : (
                              <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30">
                                INFO
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 sm:px-5 max-w-sm">
                            <p className="font-bold text-zinc-900 dark:text-white truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                              {item.message}
                            </p>
                          </td>
                          <td className="p-3.5 sm:px-5 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                            {item.eventType || "CUSTOM"}
                          </td>
                          <td className="p-3.5 sm:px-5 tabular-nums">
                            <span className="font-bold text-zinc-900 dark:text-white">
                              {readCount}
                            </span>
                            <span className="text-zinc-500 dark:text-zinc-400">
                              {" "}
                              / {totalRecipients} read
                            </span>
                          </td>
                          <td className="p-3.5 sm:px-5">
                            <div className="flex flex-wrap items-center gap-1">
                              {item.deliveries?.map((d: any) => (
                                <span
                                  key={d.id}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    d.status === "DELIVERED"
                                      ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                      : d.status === "FAILED"
                                      ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400"
                                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                                  }`}
                                >
                                  {d.channel.replace("PUSH_", "")}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="p-3.5 sm:px-5 text-zinc-500 dark:text-zinc-400 text-[11px] tabular-nums whitespace-nowrap">
                            {new Date(item.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 3: DEVICE REGISTRY                                            */}
        {/* ================================================================= */}
        {activeTab === "DEVICES" && (
          <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            <div className="p-4 sm:px-5 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                Registered Multi-Platform Devices
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Active Android devices, Windows Desktop terminals, and Web sessions.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 dark:bg-zinc-950/70 text-zinc-500 dark:text-zinc-400 font-bold uppercase text-[11px] tracking-wider border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="p-3.5 sm:px-5">Platform</th>
                    <th className="p-3.5 sm:px-5">User</th>
                    <th className="p-3.5 sm:px-5">Device</th>
                    <th className="p-3.5 sm:px-5">Version</th>
                    <th className="p-3.5 sm:px-5">Token Prefix</th>
                    <th className="p-3.5 sm:px-5">Status</th>
                    <th className="p-3.5 sm:px-5">Last Seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 text-zinc-600 dark:text-zinc-400">
                  {(data?.recentDevices || []).map((device: any) => (
                    <tr
                      key={device.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="p-3.5 sm:px-5">
                        <div className="flex items-center gap-2">
                          {device.platform === "ANDROID" ? (
                            <DevicePhoneMobileIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : device.platform === "WINDOWS_DESKTOP" ? (
                            <ComputerDesktopIcon className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          ) : (
                            <GlobeAltIcon className="h-4 w-4 text-orange-600 dark:text-orange-400 shrink-0" />
                          )}
                          <span className="font-bold text-zinc-900 dark:text-white">
                            {device.platform}
                          </span>
                        </div>
                      </td>
                      <td className="p-3.5 sm:px-5">
                        <p className="font-bold text-zinc-900 dark:text-white">
                          {device.user?.name || "User"}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {device.user?.email}
                        </p>
                      </td>
                      <td className="p-3.5 sm:px-5 text-zinc-700 dark:text-zinc-300">
                        {device.deviceName || "Default Device"}
                      </td>
                      <td className="p-3.5 sm:px-5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                        {device.appVersion || "2.1.0"}
                      </td>
                      <td className="p-3.5 sm:px-5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {device.pushToken?.slice(0, 16) || "—"}...
                      </td>
                      <td className="p-3.5 sm:px-5">
                        {device.isActive ? (
                          <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30">
                            ACTIVE
                          </span>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                            REVOKED
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 sm:px-5 text-zinc-500 dark:text-zinc-400 text-[11px] tabular-nums whitespace-nowrap">
                        {new Date(device.lastSeenAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 4: BROADCAST PUBLISHER                                        */}
        {/* ================================================================= */}
        {activeTab === "BROADCAST" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-7 space-y-5">
              <div>
                <h2 className="text-lg font-extrabold text-zinc-900 dark:text-white tracking-tight">
                  Manual Broadcast Dispatcher
                </h2>
                <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Send system announcements, maintenance notices, or alerts across selected channels.
                </p>
              </div>

              {broadcastSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                  {broadcastSuccess}
                </div>
              )}

              {broadcastError && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300 text-xs font-bold">
                  {broadcastError}
                </div>
              )}

              <form onSubmit={handleBroadcast} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                    Announcement Title
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Scheduled Maintenance Window Tonight at 23:00 EAT"
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    className="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:border-orange-500 transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                    Notification Message
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Enter full operational details for recipients..."
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    className="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:border-orange-500 transition-colors"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                      Severity Level
                    </label>
                    <select
                      value={broadcastSeverity}
                      onChange={(e) => setBroadcastSeverity(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-orange-500 transition-colors"
                    >
                      <option value="INFO">INFO — Standard notice</option>
                      <option value="WARNING">WARNING — Elevated alert</option>
                      <option value="CRITICAL">CRITICAL — Urgent priority</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                      Target Audience
                    </label>
                    <select
                      value={broadcastScope}
                      onChange={(e) => setBroadcastScope(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-orange-500 transition-colors"
                    >
                      <option value="ALL">All Active Users</option>
                      <option value="SUPER_ADMINS">Super Administrators Only</option>
                      <option value="STORE_ADMINS">Store Owners & Managers</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                    Dispatch Channels
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {availableChannels.map((channel) => {
                      const selected = broadcastChannels.includes(channel.id);
                      return (
                        <button
                          type="button"
                          key={channel.id}
                          onClick={() => toggleChannel(channel.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            selected
                              ? "bg-orange-600 border-orange-600 text-white"
                              : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                          }`}
                        >
                          {channel.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={broadcasting || broadcastChannels.length === 0}
                  className="w-full py-3 bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white font-bold rounded-xl text-xs sm:text-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <PaperAirplaneIcon className="h-4 w-4" />
                  <span>
                    {broadcasting
                      ? "Dispatching Broadcast..."
                      : "Transmit Notification Broadcast"}
                  </span>
                </button>
              </form>
            </div>

            {/* Live Dispatch Preview Card */}
            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Dispatch Preview
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                    broadcastSeverity === "CRITICAL"
                      ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400"
                      : broadcastSeverity === "WARNING"
                      ? "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400"
                      : "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400"
                  }`}
                >
                  {broadcastSeverity}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <p className="text-sm font-extrabold text-zinc-900 dark:text-white break-words">
                  {broadcastTitle.trim() || "Announcement Title Preview"}
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed break-words">
                  {broadcastMessage.trim() ||
                    "Your broadcast message will appear here before transmission."}
                </p>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">Audience Scope:</span>
                  <span className="font-bold text-zinc-800 dark:text-zinc-200">
                    {broadcastScope.replace("_", " ")}
                  </span>
                </div>
                <div className="flex justify-between items-start gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400 shrink-0">
                    Selected Channels:
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-zinc-800 dark:text-zinc-200 text-right">
                    {broadcastChannels.length > 0
                      ? broadcastChannels.join(", ")
                      : "None selected"}
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}