"use client";

import React, { useState, useEffect } from "react";
import {
  ShieldCheckIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  KeyIcon,
  GlobeAltIcon,
  PlayIcon,
  CommandLineIcon,
  ArrowTopRightOnSquareIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  EyeIcon,
  EyeSlashIcon,
} from "@heroicons/react/24/outline";

interface IntegrationItem {
  id: string;
  provider: string;
  serviceName: string;
  category: string;
  scope: string;
  envVariables: string[];
  credentialTypes: string[];
  portalUrl: string;
  docUrl: string;
  accountType: string;
  prerequisites: Array<{ title: string; description: string }>;
  runtimeStatus: string;
  configuredVariables: Array<{
    key: string;
    exists: boolean;
    isConfigured: boolean;
    masked: string;
  }>;
  verificationProcedure: string;
}

interface AuditLog {
  id: string;
  timestamp: string;
  action: string;
  providerId: string;
  status: string;
  details?: any;
}

export default function IntegrationsClient() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Health check state
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, any>>({});

  // Supervised onboarding modal
  const [onboardingModal, setOnboardingModal] = useState<{
    open: boolean;
    provider: IntegrationItem | null;
    loading: boolean;
    message?: string;
  }>({ open: false, provider: null, loading: false });

  // Credential configuration modal
  const [configModal, setConfigModal] = useState<{
    open: boolean;
    provider: IntegrationItem | null;
    formValues: Record<string, string>;
    allowOverwrite: boolean;
    saving: boolean;
    feedback?: { success: boolean; message: string; changes?: any[] };
  }>({
    open: false,
    provider: null,
    formValues: {},
    allowOverwrite: false,
    saving: false,
  });

  const [visibleSecrets, setVisibleSecrets] = useState<Record<string, boolean>>({});

  const fetchData = async () => {
    try {
      setRefreshing(true);
      const res = await fetch("/api/super-admin/integrations");
      const data = await res.json();
      if (data.success) {
        setIntegrations(data.integrations || []);
        setAuditLogs(data.recentAuditLogs || []);
        if (data.latestTestResults?.results) {
          const map: Record<string, any> = {};
          data.latestTestResults.results.forEach((r: any) => {
            map[r.providerId] = r;
          });
          setTestResults(map);
        }
      }
    } catch (err) {
      console.error("Failed to load integrations", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRunHealthCheck = async (providerId: string) => {
    setTestingId(providerId);
    try {
      const res = await fetch("/api/super-admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "VERIFY_PROVIDER", providerId }),
      });
      const data = await res.json();
      if (data.success && data.result) {
        setTestResults((prev) => ({ ...prev, [providerId]: data.result }));
      }
    } catch (err) {
      console.error("Health check error", err);
    } finally {
      setTestingId(null);
    }
  };

  const handleRunAllHealthChecks = async () => {
    setTestingId("ALL");
    try {
      const res = await fetch("/api/super-admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "VERIFY_ALL" }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.results)) {
        const map: Record<string, any> = {};
        data.results.forEach((r: any) => {
          map[r.providerId] = r;
        });
        setTestResults(map);
      }
    } catch (err) {
      console.error("All checks error", err);
    } finally {
      setTestingId(null);
    }
  };

  const handleLaunchOnboarding = async (provider: IntegrationItem) => {
    setOnboardingModal({ open: true, provider, loading: true });
    try {
      const res = await fetch("/api/super-admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "LAUNCH_SUPERVISED_ONBOARDING",
          providerId: provider.id,
        }),
      });
      const data = await res.json();
      setOnboardingModal({
        open: true,
        provider,
        loading: false,
        message: data.message || "Supervised browser launched.",
      });
    } catch (err: any) {
      setOnboardingModal({
        open: true,
        provider,
        loading: false,
        message: `Failed to launch browser: ${err.message}`,
      });
    }
  };

  const handleOpenConfigModal = (provider: IntegrationItem) => {
    const initialValues: Record<string, string> = {};
    provider.envVariables.forEach((k) => {
      initialValues[k] = "";
    });
    setVisibleSecrets({});
    setConfigModal({
      open: true,
      provider,
      formValues: initialValues,
      allowOverwrite: false,
      saving: false,
    });
  };

  const handleSaveCredentials = async () => {
    if (!configModal.provider) return;
    setConfigModal((prev) => ({ ...prev, saving: true, feedback: undefined }));
    try {
      const cleanUpdates: Record<string, string> = {};
      Object.entries(configModal.formValues).forEach(([k, v]) => {
        if (v && v.trim().length > 0) {
          cleanUpdates[k] = v.trim();
        }
      });

      if (Object.keys(cleanUpdates).length === 0) {
        setConfigModal((prev) => ({
          ...prev,
          saving: false,
          feedback: { success: false, message: "Please enter at least one credential value." },
        }));
        return;
      }

      const res = await fetch("/api/super-admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "STAGE_CREDENTIALS",
          providerId: configModal.provider.id,
          credentials: cleanUpdates,
          allowOverwrite: configModal.allowOverwrite,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setConfigModal((prev) => ({
          ...prev,
          saving: false,
          feedback: { success: true, message: data.message, changes: data.changes },
        }));
        fetchData();
      } else {
        setConfigModal((prev) => ({
          ...prev,
          saving: false,
          feedback: { success: false, message: data.error || "Failed to commit credentials." },
        }));
      }
    } catch (err: any) {
      setConfigModal((prev) => ({
        ...prev,
        saving: false,
        feedback: { success: false, message: err.message },
      }));
    }
  };

  const categories = [
    { key: "ALL", label: "All Integrations" },
    { key: "AI_INFRASTRUCTURE", label: "AI Infrastructure" },
    { key: "META_WHATSAPP", label: "Meta & WhatsApp" },
    { key: "PAYMENTS", label: "Payments & Settlement" },
    { key: "SOCIAL_PLATFORMS", label: "Social Networks" },
    { key: "AUTHENTICATION", label: "Identity & SSO" },
    { key: "COMMUNICATIONS", label: "Email & SMS" },
    { key: "STORAGE_CDN", label: "S3 & Backups" },
    { key: "INFRASTRUCTURE_OPS", label: "Core Infra" },
  ];

  const filteredIntegrations = integrations.filter((item) => {
    const matchesCategory =
      selectedCategory === "ALL" || item.category === selectedCategory;
    const matchesSearch =
      searchQuery.trim() === "" ||
      item.provider.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.serviceName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.envVariables.some((v) => v.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const totalCount = integrations.length;
  const configuredCount = integrations.filter(
    (i) => i.runtimeStatus === "CONFIGURED" || i.runtimeStatus === "VERIFIED"
  ).length;
  const attentionCount = Math.max(0, totalCount - configuredCount);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50 font-sans transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-16 space-y-6 sm:space-y-8">
        {/* --- TOP BANNER & HEADER --- */}
        <header className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                  <ShieldCheckIcon className="w-3.5 h-3.5" />
                  <span>Zero-Trust Vault Active</span>
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Playwright-Assisted Registration &amp; Audit
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
                Integrations &amp; API Credential Control Center
              </h1>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
                Register, configure, cryptographically verify, and deploy platform-wide API credentials. Secret keys remain masked in transit and display.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={fetchData}
                disabled={refreshing}
                className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 text-xs font-bold text-zinc-700 dark:text-zinc-200 transition-colors disabled:opacity-50"
              >
                <ArrowPathIcon className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={handleRunAllHealthChecks}
                disabled={testingId !== null}
                className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white text-xs font-bold tracking-wide transition-colors disabled:opacity-50"
              >
                <CommandLineIcon className="h-4 w-4" />
                <span>{testingId === "ALL" ? "Testing All..." : "Run All Health Checks"}</span>
              </button>
            </div>
          </div>
        </header>

        {/* --- KPI STATS GRID --- */}
        <section
          aria-label="Integration Vault Metrics"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                Total Integrations
              </div>
              <div className="text-2xl font-extrabold text-zinc-900 dark:text-white mt-1 tabular-nums">
                {totalCount.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200/80 dark:border-blue-500/20">
              <GlobeAltIcon className="h-6 w-6" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                Configured Locally
              </div>
              <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                {configuredCount.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/20">
              <CheckCircleIcon className="h-6 w-6" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                Action Required
              </div>
              <div className="text-2xl font-extrabold text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
                {attentionCount.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200/80 dark:border-amber-500/20">
              <ExclamationTriangleIcon className="h-6 w-6" />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                Security Cipher
              </div>
              <div className="text-lg font-extrabold text-zinc-900 dark:text-white mt-1">
                AES-256-GCM
              </div>
            </div>
            <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-200/80 dark:border-purple-500/20">
              <ShieldCheckIcon className="h-6 w-6" />
            </div>
          </div>
        </section>

        {/* --- FILTER & SEARCH BAR --- */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row gap-3.5 justify-between items-stretch lg:items-center">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {categories.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                  selectedCategory === cat.key
                    ? "bg-orange-600 text-white"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <MagnifyingGlassIcon className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search provider, env var, scope..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-orange-500 transition-colors"
            />
          </div>
        </div>

        {/* --- INTEGRATIONS CARDS LIST --- */}
        {loading ? (
          <div className="p-12 text-center rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
            <ArrowPathIcon className="h-8 w-8 animate-spin mx-auto mb-3 text-orange-600" />
            <p className="text-xs font-medium">Loading integration registry...</p>
          </div>
        ) : filteredIntegrations.length === 0 ? (
          <div className="p-12 text-center rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
            <p className="text-sm font-bold">No integrations found matching your query.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredIntegrations.map((item) => {
              const isExpanded = expandedId === item.id;
              const testResult = testResults[item.id];
              const isCurrentlyTesting = testingId === item.id;

              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden transition-colors hover:border-zinc-300 dark:hover:border-zinc-700"
                >
                  {/* Card Header Row */}
                  <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
                      <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-orange-600 dark:text-orange-400 shrink-0 border border-zinc-200 dark:border-zinc-700">
                        <KeyIcon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
                            {item.serviceName}
                          </h3>
                          <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                            ({item.provider})
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-md font-bold uppercase tracking-wider bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                            {item.scope}
                          </span>

                          {item.runtimeStatus === "CONFIGURED" ||
                          item.runtimeStatus === "VERIFIED" ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20 inline-flex items-center gap-1">
                              <CheckCircleIcon className="h-3 w-3" /> Configured
                            </span>
                          ) : item.runtimeStatus === "CONFIGURED_PARTIAL" ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                              Partial Config
                            </span>
                          ) : (
                            <span className="text-[10px] px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
                              Registration Needed
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                          <span>Account: {item.accountType}</span>
                          <span className="hidden sm:inline">•</span>
                          <span className="font-mono text-[11px] truncate">
                            Vars: {item.envVariables.join(", ")}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-zinc-200/70 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => handleRunHealthCheck(item.id)}
                        disabled={isCurrentlyTesting}
                        className="flex-1 sm:flex-initial justify-center px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 text-xs font-bold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <ArrowPathIcon
                          className={`h-3.5 w-3.5 ${isCurrentlyTesting ? "animate-spin" : ""}`}
                        />
                        <span>{isCurrentlyTesting ? "Testing..." : "Health Check"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleLaunchOnboarding(item)}
                        className="flex-1 sm:flex-initial justify-center px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <PlayIcon className="h-3.5 w-3.5" />
                        <span>Playwright Assist</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenConfigModal(item)}
                        className="flex-1 sm:flex-initial justify-center px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <LockClosedIcon className="h-3.5 w-3.5" />
                        <span>Configure</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                        className="p-1.5 rounded-xl text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
                        aria-label={isExpanded ? "Collapse details" : "Expand details"}
                      >
                        {isExpanded ? (
                          <ChevronUpIcon className="h-4 w-4" />
                        ) : (
                          <ChevronDownIcon className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Health Check Result Banner */}
                  {testResult && (
                    <div
                      className={`mx-5 mb-4 p-3 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 border ${
                        testResult.success
                          ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                          : "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300"
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-2">
                        {testResult.success ? (
                          <CheckCircleIcon className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5 sm:mt-0" />
                        ) : (
                          <ExclamationTriangleIcon className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5 sm:mt-0" />
                        )}
                        <span>
                          <strong>Status [{testResult.credentialStatus}]:</strong>{" "}
                          {testResult.message}
                        </span>
                      </div>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums shrink-0">
                        {new Date(testResult.testedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  )}

                  {/* Expanded Details Section */}
                  {isExpanded && (
                    <div className="border-t border-zinc-200 dark:border-zinc-800 p-5 bg-zinc-50 dark:bg-zinc-950/60 space-y-4">
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Environment Variables & Masked Values */}
                        <div className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
                          <h4 className="text-xs font-extrabold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                            Environment Variables &amp; Status
                          </h4>
                          <div className="space-y-2">
                            {item.configuredVariables.map((cv) => (
                              <div
                                key={cv.key}
                                className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-xs"
                              >
                                <span className="font-mono text-orange-700 dark:text-orange-400 font-bold truncate">
                                  {cv.key}
                                </span>
                                <span className="font-mono text-zinc-600 dark:text-zinc-400 text-[11px] shrink-0">
                                  {cv.masked}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Prerequisites & Official Portals */}
                        <div className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
                          <h4 className="text-xs font-extrabold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                            Official Portals &amp; Documentation
                          </h4>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <a
                              href={item.portalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold text-blue-700 dark:text-blue-400 border border-zinc-200 dark:border-zinc-700 inline-flex items-center gap-1.5 transition-colors"
                            >
                              <span>Open Developer Portal</span>
                              <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                            </a>
                            <a
                              href={item.docUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 inline-flex items-center gap-1.5 transition-colors"
                            >
                              <span>Official Documentation</span>
                              <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                            </a>
                          </div>

                          <div className="pt-1">
                            <h5 className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1.5">
                              Setup Prerequisites:
                            </h5>
                            <ul className="list-disc list-inside space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                              {item.prerequisites.map((p, idx) => (
                                <li key={idx}>
                                  <strong className="text-zinc-900 dark:text-white">{p.title}:</strong>{" "}
                                  {p.description}
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
                        <strong className="text-zinc-900 dark:text-white">
                          Automated Verification Procedure:
                        </strong>{" "}
                        {item.verificationProcedure}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* --- AUDIT LOG STREAM SECTION --- */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <div className="flex items-center gap-2">
              <CommandLineIcon className="h-5 w-5 text-orange-600 dark:text-orange-400" />
              <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white uppercase tracking-wider">
                Recent Credential Lifecycle Audit Trail
              </h3>
            </div>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Append-Only Event Stream
            </span>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
              No audit events recorded yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-xs"
                >
                  <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider shrink-0 ${
                        log.status === "SUCCESS"
                          ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20"
                          : "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20"
                      }`}
                    >
                      {log.action}
                    </span>
                    <span className="font-bold text-zinc-900 dark:text-white">{log.providerId}</span>
                    {log.details?.message && (
                      <span className="text-zinc-500 dark:text-zinc-400 text-[11px] truncate max-w-md">
                        {log.details.message}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ========================================================= */}
      {/* MODAL: SUPERVISED ONBOARDING ASSISTANCE                     */}
      {/* ========================================================= */}
      {onboardingModal.open && onboardingModal.provider && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
                  <PlayIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
                    Supervised Onboarding: {onboardingModal.provider.serviceName}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Playwright Isolated Browser Assistant
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setOnboardingModal({ open: false, provider: null, loading: false })
                }
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            {onboardingModal.loading ? (
              <div className="py-8 text-center space-y-3">
                <ArrowPathIcon className="h-8 w-8 animate-spin mx-auto text-blue-600 dark:text-blue-400" />
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  Launching secure, isolated browser session...
                </p>
              </div>
            ) : (
              <div className="space-y-4 text-xs text-zinc-700 dark:text-zinc-300">
                <p className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 text-blue-800 dark:text-blue-300 font-medium">
                  {onboardingModal.message}
                </p>
                <div className="space-y-2">
                  <h4 className="font-extrabold text-zinc-900 dark:text-white uppercase tracking-wider text-[11px]">
                    Workflow Steps:
                  </h4>
                  <ol className="list-decimal list-inside space-y-1.5 text-zinc-600 dark:text-zinc-400">
                    <li>A supervised browser window opens to the official provider portal.</li>
                    <li>Complete your developer login, 2FA, or verification challenge manually.</li>
                    <li>Generate or locate the required API keys or webhook secrets.</li>
                    <li>Paste credentials into the SalesmanPro vault configuration modal.</li>
                  </ol>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() =>
                  setOnboardingModal({ open: false, provider: null, loading: false })
                }
                className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold text-zinc-800 dark:text-zinc-200 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: CREDENTIAL STAGING & VAULT ENTRY                   */}
      {/* ========================================================= */}
      {configModal.open && configModal.provider && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-500/20">
                  <LockClosedIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
                    Configure Credentials: {configModal.provider.serviceName}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Zero-Leakage Local Vault Staging
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setConfigModal({
                    open: false,
                    provider: null,
                    formValues: {},
                    allowOverwrite: false,
                    saving: false,
                  })
                }
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            {configModal.feedback && (
              <div
                className={`p-3.5 rounded-xl text-xs font-medium border ${
                  configModal.feedback.success
                    ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                    : "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300"
                }`}
              >
                {configModal.feedback.message}
              </div>
            )}

            <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
              {configModal.provider.envVariables.map((variableKey) => {
                const isShown = !!visibleSecrets[variableKey];
                return (
                  <div key={variableKey} className="space-y-1">
                    <label className="text-xs font-mono font-bold text-orange-700 dark:text-orange-400 block">
                      {variableKey}
                    </label>
                    <div className="relative">
                      <input
                        type={isShown ? "text" : "password"}
                        placeholder={`Enter ${variableKey} value...`}
                        value={configModal.formValues[variableKey] || ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setConfigModal((prev) => ({
                            ...prev,
                            formValues: { ...prev.formValues, [variableKey]: val },
                          }));
                        }}
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:border-orange-500"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleSecrets((prev) => ({
                            ...prev,
                            [variableKey]: !prev[variableKey],
                          }))
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                        aria-label={isShown ? "Hide secret" : "Show secret"}
                      >
                        {isShown ? (
                          <EyeSlashIcon className="h-4 w-4" />
                        ) : (
                          <EyeIcon className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}

              <div className="pt-2 flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id="allowOverwriteCheck"
                  checked={configModal.allowOverwrite}
                  onChange={(e) =>
                    setConfigModal((prev) => ({
                      ...prev,
                      allowOverwrite: e.target.checked,
                    }))
                  }
                  className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 text-orange-600 focus:ring-orange-500"
                />
                <label
                  htmlFor="allowOverwriteCheck"
                  className="text-xs text-zinc-600 dark:text-zinc-400 select-none"
                >
                  Allow overwriting existing configured values (a timestamped backup is always created automatically)
                </label>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Committed atomically with an automated timestamped backup.
              </span>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setConfigModal({
                      open: false,
                      provider: null,
                      formValues: {},
                      allowOverwrite: false,
                      saving: false,
                    })
                  }
                  className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold text-zinc-700 dark:text-zinc-300 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveCredentials}
                  disabled={configModal.saving}
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
                >
                  {configModal.saving ? "Staging..." : "Commit Credentials"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}