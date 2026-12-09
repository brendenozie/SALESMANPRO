"use client";

import React, { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import {
  CurrencyDollarIcon,
  GlobeAltIcon,
  ShoppingBagIcon,
  BuildingStorefrontIcon,
  CheckCircleIcon,
  ClockIcon,
  XCircleIcon,
  ArrowUturnLeftIcon,
  ArrowPathIcon,
  FunnelIcon,
  SparklesIcon,
  ArrowTrendingUpIcon,
  ScaleIcon,
  BanknotesIcon,
  DevicePhoneMobileIcon,
  CreditCardIcon,
  ChatBubbleLeftRightIcon,
  ShieldCheckIcon,
  MagnifyingGlassIcon,
  EyeIcon,
  XMarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowDownTrayIcon,
  InformationCircleIcon,
  CheckIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";
import { PlatformGlobalMetrics } from "@/lib/payments/reportingService";

interface SuperAdminPaymentsClientProps {
  initialMetrics: PlatformGlobalMetrics;
}

type PaymentsTab = "OVERVIEW" | "WITHDRAWALS" | "TRANSACTIONS" | "OPERATIONS";

export default function SuperAdminPaymentsClient({
  initialMetrics,
}: SuperAdminPaymentsClientProps) {
  // Navigation State
  const [activeTab, setActiveTab] = useState<PaymentsTab>("OVERVIEW");

  // Overview / Metrics State
  const [metrics, setMetrics] = useState<PlatformGlobalMetrics>(initialMetrics);
  const [period, setPeriod] = useState<string>("30days");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [isLoadingMetrics, setIsLoadingMetrics] = useState(false);

  // -------------------------------------------------------------
  // WITHDRAWAL APPROVAL QUEUE STATE
  // -------------------------------------------------------------
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [withdrawalAggregates, setWithdrawalAggregates] = useState<{
    totalPendingCount: number;
    totalPendingAmount: number;
    totalApprovedCount: number;
    totalApprovedAmount: number;
    totalPaidCount: number;
    totalPaidAmount: number;
    totalRejectedCount: number;
  }>({
    totalPendingCount: 0,
    totalPendingAmount: 0,
    totalApprovedCount: 0,
    totalApprovedAmount: 0,
    totalPaidCount: 0,
    totalPaidAmount: 0,
    totalRejectedCount: 0,
  });
  const [withdrawalPagination, setWithdrawalPagination] = useState({
    page: 1,
    pageSize: 20,
    totalCount: 0,
    totalPages: 1,
  });
  const [withdrawalStatus, setWithdrawalStatus] = useState<string>("ALL");
  const [withdrawalSearch, setWithdrawalSearch] = useState<string>("");
  const [isLoadingWithdrawals, setIsLoadingWithdrawals] = useState<boolean>(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Withdrawal Modals State
  const [rejectModal, setRejectModal] = useState<{
    open: boolean;
    withdrawal: any | null;
    reason: string;
    isSubmitting: boolean;
    error: string | null;
  }>({
    open: false,
    withdrawal: null,
    reason: "",
    isSubmitting: false,
    error: null,
  });

  const [executeModal, setExecuteModal] = useState<{
    open: boolean;
    withdrawal: any | null;
    providerReference: string;
    notes: string;
    isSubmitting: boolean;
    error: string | null;
  }>({
    open: false,
    withdrawal: null,
    providerReference: "",
    notes: "",
    isSubmitting: false,
    error: null,
  });

  const [withdrawalDetailsModal, setWithdrawalDetailsModal] = useState<{
    open: boolean;
    withdrawal: any | null;
  }>({
    open: false,
    withdrawal: null,
  });

  // -------------------------------------------------------------
  // PAYMENT OPERATIONS & TILL VERIFICATION STATE
  // -------------------------------------------------------------
  const [operationsData, setOperationsData] = useState<any | null>(null);
  const [isLoadingOperations, setIsLoadingOperations] = useState<boolean>(false);
  const [tillActionModal, setTillActionModal] = useState<{
    open: boolean;
    type: "ORDER" | "SUBSCRIPTION";
    action: "ADMIN_CONFIRM" | "SUPER_VERIFY" | "REJECT";
    item: any | null;
    statementRef: string;
    notes: string;
    isSubmitting: boolean;
    error: string | null;
  }>({
    open: false,
    type: "ORDER",
    action: "SUPER_VERIFY",
    item: null,
    statementRef: "",
    notes: "",
    isSubmitting: false,
    error: null,
  });

  // -------------------------------------------------------------
  // GLOBAL TRANSACTION EXPLORER STATE
  // -------------------------------------------------------------
  const [transactions, setTransactions] = useState<any[]>([]);
  const [txCompanies, setTxCompanies] = useState<Array<{ id: string; name: string; slug: string }>>([]);
  const [txPagination, setTxPagination] = useState({
    page: 1,
    pageSize: 25,
    totalCount: 0,
    totalPages: 1,
  });
  const [txCompanyId, setTxCompanyId] = useState<string>("ALL");
  const [txChannel, setTxChannel] = useState<string>("ALL");
  const [txProvider, setTxProvider] = useState<string>("ALL");
  const [txStatus, setTxStatus] = useState<string>("ALL");
  const [txSearch, setTxSearch] = useState<string>("");
  const [txPeriod, setTxPeriod] = useState<string>("30days");
  const [txCustomStart, setTxCustomStart] = useState<string>("");
  const [txCustomEnd, setTxCustomEnd] = useState<string>("");
  const [isLoadingTx, setIsLoadingTx] = useState<boolean>(false);
  const [isExportingTx, setIsExportingTx] = useState<boolean>(false);

  const [selectedTx, setSelectedTx] = useState<any | null>(null);

  // -------------------------------------------------------------
  // DATA FETCHING HANDLERS
  // -------------------------------------------------------------
  const fetchMetrics = useCallback(
    async (selectedPeriod = period) => {
      setIsLoadingMetrics(true);
      try {
        const params = new URLSearchParams({ period: selectedPeriod });
        if (selectedPeriod === "custom") {
          if (customStart) params.append("startDate", customStart);
          if (customEnd) params.append("endDate", customEnd);
        }

        const res = await fetch(`/api/super-admin/payments?${params.toString()}`);
        if (res.ok) {
          const json = await res.json();
          if (json.data) {
            setMetrics(json.data);
          }
        }
      } catch (err) {
        console.error("Failed to load platform payment metrics:", err);
      } finally {
        setIsLoadingMetrics(false);
      }
    },
    [period, customStart, customEnd]
  );

  const fetchWithdrawals = useCallback(
    async (page = 1) => {
      setIsLoadingWithdrawals(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: "20",
          status: withdrawalStatus,
        });
        if (withdrawalSearch.trim()) {
          params.append("search", withdrawalSearch.trim());
        }

        const res = await fetch(`/api/super-admin/withdrawals?${params.toString()}`);
        if (res.ok) {
          const json = await res.json();
          if (json.data) {
            setWithdrawals(json.data.withdrawals || []);
            if (json.data.aggregates) {
              setWithdrawalAggregates(json.data.aggregates);
            }
            if (json.data.pagination) {
              setWithdrawalPagination(json.data.pagination);
            }
          }
        }
      } catch (err) {
        console.error("Failed to load super admin withdrawals:", err);
      } finally {
        setIsLoadingWithdrawals(false);
      }
    },
    [withdrawalStatus, withdrawalSearch]
  );

  const fetchTransactions = useCallback(
    async (page = 1) => {
      setIsLoadingTx(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: "25",
          companyId: txCompanyId,
          channel: txChannel,
          provider: txProvider,
          status: txStatus,
          period: txPeriod,
        });
        if (txSearch.trim()) {
          params.append("search", txSearch.trim());
        }
        if (txPeriod === "custom") {
          if (txCustomStart) params.append("startDate", txCustomStart);
          if (txCustomEnd) params.append("endDate", txCustomEnd);
        }

        const res = await fetch(`/api/super-admin/transactions?${params.toString()}`);
        if (res.ok) {
          const json = await res.json();
          if (json.data) {
            setTransactions(json.data.transactions || []);
            if (json.data.companies) {
              setTxCompanies(json.data.companies);
            }
            if (json.data.pagination) {
              setTxPagination(json.data.pagination);
            }
          }
        }
      } catch (err) {
        console.error("Failed to load super admin transactions:", err);
      } finally {
        setIsLoadingTx(false);
      }
    },
    [txCompanyId, txChannel, txProvider, txStatus, txSearch, txPeriod, txCustomStart, txCustomEnd]
  );

  const fetchOperations = useCallback(async () => {
    setIsLoadingOperations(true);
    try {
      const res = await fetch("/api/super-admin/payments/operations");
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setOperationsData(json);
        }
      }
    } catch (err) {
      console.error("Failed to load operations telemetry:", err);
    } finally {
      setIsLoadingOperations(false);
    }
  }, []);

  const submitTillAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tillActionModal.item) return;

    setTillActionModal((prev) => ({ ...prev, isSubmitting: true, error: null }));
    try {
      let endpoint = "";
      let payload: any = {};

      const isSub = tillActionModal.type === "SUBSCRIPTION";
      const idKey = isSub ? "subscriptionId" : "orderId";

      if (tillActionModal.action === "ADMIN_CONFIRM") {
        endpoint = "/api/payments/till/admin-confirm";
        payload = {
          [idKey]: tillActionModal.item.id,
          notes: tillActionModal.notes || "Admin review confirmed",
        };
      } else if (tillActionModal.action === "SUPER_VERIFY") {
        endpoint = "/api/payments/till/super-verify";
        payload = {
          [idKey]: tillActionModal.item.id,
          verifiedStatementReference: tillActionModal.statementRef,
          notes: tillActionModal.notes || "Authoritative statement match verified by Super-Admin",
        };
      } else if (tillActionModal.action === "REJECT") {
        endpoint = "/api/payments/till/reject";
        payload = {
          [idKey]: tillActionModal.item.id,
          rejectionReason: tillActionModal.notes || "Payment verification failed",
        };
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || "Failed to process Till payment action");
      }

      setTillActionModal({
        open: false,
        type: "ORDER",
        action: "SUPER_VERIFY",
        item: null,
        statementRef: "",
        notes: "",
        isSubmitting: false,
        error: null,
      });

      await fetchOperations();
    } catch (err: any) {
      setTillActionModal((prev) => ({
        ...prev,
        isSubmitting: false,
        error: err.message || "Action failed",
      }));
    }
  };

  // Lazy load data when switching tabs
  useEffect(() => {
    if (activeTab === "WITHDRAWALS" && withdrawals.length === 0) {
      fetchWithdrawals(1);
    } else if (activeTab === "TRANSACTIONS" && transactions.length === 0) {
      fetchTransactions(1);
    } else if (activeTab === "OPERATIONS" && !operationsData) {
      fetchOperations();
    }
  }, [
    activeTab,
    withdrawals.length,
    transactions.length,
    operationsData,
    fetchWithdrawals,
    fetchTransactions,
    fetchOperations,
  ]);

  // -------------------------------------------------------------
  // WITHDRAWAL ACTIONS (APPROVE / REJECT / EXECUTE)
  // -------------------------------------------------------------
  const handleApproveWithdrawal = async (withdrawalId: string) => {
    if (
      !confirm(
        "Are you sure you want to APPROVE this withdrawal request? This confirms compliance and moves it to ready-for-payout state."
      )
    ) {
      return;
    }
    setActionLoadingId(withdrawalId);
    try {
      const res = await fetch(`/api/super-admin/withdrawals/${withdrawalId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: "Approved by Super Admin via Payments Hub" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to approve withdrawal");
      }
      fetchWithdrawals(withdrawalPagination.page);
    } catch (err: any) {
      alert(`Approval error: ${err.message || "Failed to approve"}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const submitRejectWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModal.withdrawal) return;
    if (!rejectModal.reason.trim()) {
      setRejectModal((prev) => ({ ...prev, error: "Rejection reason is required." }));
      return;
    }

    setRejectModal((prev) => ({ ...prev, isSubmitting: true, error: null }));
    try {
      const res = await fetch(`/api/super-admin/withdrawals/${rejectModal.withdrawal.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: rejectModal.reason.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to reject withdrawal");
      }

      setRejectModal({
        open: false,
        withdrawal: null,
        reason: "",
        isSubmitting: false,
        error: null,
      });
      fetchWithdrawals(withdrawalPagination.page);
    } catch (err: any) {
      setRejectModal((prev) => ({
        ...prev,
        isSubmitting: false,
        error: err.message || "Failed to reject withdrawal",
      }));
    }
  };

  const submitExecutePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!executeModal.withdrawal) return;
    if (!executeModal.providerReference.trim()) {
      setExecuteModal((prev) => ({
        ...prev,
        error:
          "Provider Reference / Transaction Receipt ID is strictly required to verify disbursement.",
      }));
      return;
    }

    setExecuteModal((prev) => ({ ...prev, isSubmitting: true, error: null }));
    try {
      const res = await fetch(`/api/super-admin/withdrawals/${executeModal.withdrawal.id}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerReference: executeModal.providerReference.trim(),
          metadata: {
            notes: executeModal.notes.trim() || undefined,
            executedByRole: "SUPER_ADMIN",
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to disburse funds");
      }

      setExecuteModal({
        open: false,
        withdrawal: null,
        providerReference: "",
        notes: "",
        isSubmitting: false,
        error: null,
      });
      fetchWithdrawals(withdrawalPagination.page);
    } catch (err: any) {
      setExecuteModal((prev) => ({
        ...prev,
        isSubmitting: false,
        error: err.message || "Failed to disburse funds",
      }));
    }
  };

  // CSV Export for Global Transactions
  const handleExportTransactions = () => {
    if (!transactions || transactions.length === 0) {
      alert("No transactions available to export.");
      return;
    }
    setIsExportingTx(true);
    try {
      const headers = [
        "Transaction ID",
        "Order #",
        "Company",
        "Sales Channel",
        "Provider",
        "Amount",
        "Platform Fee",
        "Net Store Amount",
        "Status",
        "Customer",
        "Created At",
      ];

      const csvRows = transactions.map((t) => [
        `"${t.reference || t.id}"`,
        `"${t.orderNumber || ""}"`,
        `"${t.companyName || ""}"`,
        `"${t.channel || ""}"`,
        `"${t.provider || ""}"`,
        t.amount || 0,
        t.fee || 0,
        t.netStoreAmount || 0,
        `"${t.status || ""}"`,
        `"${t.customerPhone || t.customerEmail || ""}"`,
        `"${t.createdAt ? new Date(t.createdAt).toISOString() : ""}"`,
      ]);

      const csvContent =
        "data:text/csv;charset=utf-8," +
        [headers.join(","), ...csvRows.map((e) => e.join(","))].join("\n");

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute(
        "download",
        `salesmanpro_global_transactions_${new Date().toISOString().slice(0, 10)}.csv`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Export error:", err);
    } finally {
      setIsExportingTx(false);
    }
  };

  const formatMoney = (amount: number = 0) => {
    return `KES ${Number(amount || 0).toLocaleString("en-KE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const getStatusBadge = (st: string) => {
    const s = String(st).toUpperCase();
    if (s === "PAID" || s === "COMPLETED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
          <CheckCircleIcon className="w-3.5 h-3.5" /> Paid
        </span>
      );
    }
    if (s === "APPROVED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
          <CheckIcon className="w-3.5 h-3.5" /> Approved
        </span>
      );
    }
    if (s === "PROCESSING") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-purple-50 dark:bg-purple-500/10 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-500/20">
          <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" /> Processing
        </span>
      );
    }
    if (s === "PENDING" || s === "REQUESTED" || s === "UNDER_REVIEW") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
          <ClockIcon className="w-3.5 h-3.5" /> Pending Review
        </span>
      );
    }
    if (s === "REJECTED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
          <XCircleIcon className="w-3.5 h-3.5" /> Rejected
        </span>
      );
    }
    if (s === "REFUNDED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20">
          <ArrowUturnLeftIcon className="w-3.5 h-3.5" /> Refunded
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
        <XCircleIcon className="w-3.5 h-3.5" /> {s}
      </span>
    );
  };

  const getChannelBadge = (ch: string) => {
    const c = String(ch).toUpperCase();
    if (c.includes("GHUBA")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-purple-50 dark:bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-500/20">
          <BuildingStorefrontIcon className="w-3.5 h-3.5" /> Ghuba
        </span>
      );
    }
    if (c.includes("WHATSAPP")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20">
          <ChatBubbleLeftRightIcon className="w-3.5 h-3.5" /> WhatsApp
        </span>
      );
    }
    if (c.includes("POS")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20">
          <BanknotesIcon className="w-3.5 h-3.5" /> POS Retail
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
        Storefront Online
      </span>
    );
  };

  const getProviderIcon = (prov: string) => {
    const p = String(prov).toUpperCase();
    if (p.includes("MPESA"))
      return <DevicePhoneMobileIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    if (p.includes("PAYSTACK") || p.includes("STRIPE") || p.includes("PAYPAL") || p.includes("CARD")) {
      return <CreditCardIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
    }
    if (p.includes("CASH") || p.includes("COD") || p.includes("PICKUP")) {
      return <BanknotesIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
    }
    return <BuildingStorefrontIcon className="w-4 h-4 text-purple-600 dark:text-purple-400" />;
  };

  const pendingTillCount =
    (operationsData?.tillQueue?.totalPendingOrders || 0) +
    (operationsData?.tillQueue?.totalPendingSubscriptions || 0);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50 font-sans transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-16 space-y-6 sm:space-y-8">
        {/* --- TOP HEADER & PRIMARY TABS --- */}
        <header className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 border border-orange-200/80 dark:border-orange-500/20">
                  <GlobeAltIcon className="w-3.5 h-3.5" />
                  <span>Platform Finance</span>
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Global Financial Visibility &amp; Settlement Layer
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                Global Platform Payment Intelligence
              </h1>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-3xl">
                Monitor total transaction volume, Ghuba vs. direct store processing, merchant withdrawal approvals, and global ledger activity.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/super-admin/ai"
                className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-bold rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 transition-colors"
              >
                <SparklesIcon className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span>AI Infrastructure</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  if (activeTab === "OVERVIEW") fetchMetrics(period);
                  else if (activeTab === "WITHDRAWALS") fetchWithdrawals(withdrawalPagination.page);
                  else if (activeTab === "TRANSACTIONS") fetchTransactions(txPagination.page);
                  else if (activeTab === "OPERATIONS") fetchOperations();
                }}
                disabled={
                  isLoadingMetrics || isLoadingWithdrawals || isLoadingTx || isLoadingOperations
                }
                className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white transition-colors disabled:opacity-50"
              >
                <ArrowPathIcon
                  className={`w-4 h-4 ${
                    isLoadingMetrics || isLoadingWithdrawals || isLoadingTx || isLoadingOperations
                      ? "animate-spin"
                      : ""
                  }`}
                />
                <span>Refresh Data</span>
              </button>
            </div>
          </div>

          {/* Scrollable Primary Navigation Tabs */}
          <nav
            aria-label="Payment Hub Sections"
            className="pt-2 border-t border-zinc-200 dark:border-zinc-800 overflow-x-auto"
          >
            <div className="flex items-center gap-1.5 min-w-max">
              <button
                type="button"
                onClick={() => setActiveTab("OVERVIEW")}
                className={`py-2.5 px-4 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  activeTab === "OVERVIEW"
                    ? "bg-orange-600 text-white"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                <ArrowTrendingUpIcon className="w-4 h-4" />
                <span>Platform Overview</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("WITHDRAWALS")}
                className={`py-2.5 px-4 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  activeTab === "WITHDRAWALS"
                    ? "bg-orange-600 text-white"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                <BanknotesIcon className="w-4 h-4" />
                <span>Withdrawal Queue</span>
                {withdrawalAggregates.totalPendingCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                      activeTab === "WITHDRAWALS"
                        ? "bg-white/20 text-white"
                        : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400"
                    }`}
                  >
                    {withdrawalAggregates.totalPendingCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("TRANSACTIONS")}
                className={`py-2.5 px-4 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  activeTab === "TRANSACTIONS"
                    ? "bg-orange-600 text-white"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                <MagnifyingGlassIcon className="w-4 h-4" />
                <span>Transaction Explorer</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("OPERATIONS")}
                className={`py-2.5 px-4 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  activeTab === "OPERATIONS"
                    ? "bg-orange-600 text-white"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                <ShieldCheckIcon className="w-4 h-4" />
                <span>Operations &amp; Till Audit</span>
                {pendingTillCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                      activeTab === "OPERATIONS"
                        ? "bg-white/20 text-white"
                        : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400"
                    }`}
                  >
                    {pendingTillCount}
                  </span>
                )}
              </button>
            </div>
          </nav>
        </header>

        {/* ========================================================= */}
        {/* TAB 1: OVERVIEW & TELEMETRY                               */}
        {/* ========================================================= */}
        {activeTab === "OVERVIEW" && (
          <div className="space-y-6">
            {/* Date Filter Bar */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                <FunnelIcon className="w-4 h-4 text-zinc-400 mr-1 shrink-0" />
                {[
                  { id: "today", label: "Today" },
                  { id: "yesterday", label: "Yesterday" },
                  { id: "7days", label: "7 Days" },
                  { id: "30days", label: "30 Days" },
                  { id: "thisMonth", label: "This Month" },
                  { id: "lastMonth", label: "Last Month" },
                  { id: "all", label: "All Time" },
                  { id: "custom", label: "Custom" },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPeriod(p.id);
                      if (p.id !== "custom") fetchMetrics(p.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                      period === p.id
                        ? "bg-orange-600 text-white"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {period === "custom" && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-200 focus:outline-none focus:border-orange-500"
                  />
                  <span className="text-xs text-zinc-500">to</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-200 focus:outline-none focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => fetchMetrics("custom")}
                    className="px-3.5 py-1.5 text-xs rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold"
                  >
                    Apply
                  </button>
                </div>
              )}
            </div>

            {/* Ghuba Marketplace Settlement Hero Card */}
            <section className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 border-l-4 border-l-emerald-600">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                    <SparklesIcon className="w-3.5 h-3.5" />
                    <span>Marketplace Settlement Metric</span>
                  </span>
                  <h2 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
                    Total Funds Received Through Ghuba
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
                    Aggregated Gross Merchandise Value (GMV) processed on behalf of stores through the Ghuba marketplace.
                  </p>
                </div>

                <div className="text-left md:text-right md:min-w-[240px] pt-4 md:pt-0 border-t md:border-t-0 border-zinc-200 dark:border-zinc-800">
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                    Ghuba Payment Volume
                  </div>
                  <div className="mt-1 text-2xl sm:text-3xl lg:text-4xl font-extrabold text-zinc-900 dark:text-white tracking-tight tabular-nums">
                    {formatMoney(metrics.ghubaPaymentVolume)}
                  </div>
                  <div className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Retained Platform Fees:{" "}
                    <span className="text-zinc-900 dark:text-zinc-200 font-bold">
                      {formatMoney(metrics.ghubaFees)}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Global Financial Distinction KPI Grid */}
            <section
              aria-label="Global Financial Breakdown"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
            >
              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Total Payment Volume
                  </span>
                  <span className="p-2 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <CurrencyDollarIcon className="w-5 h-5" />
                  </span>
                </div>
                <div className="mt-3 text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight tabular-nums">
                  {formatMoney(metrics.totalPaymentVolume)}
                </div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {metrics.successfulPaymentsCount.toLocaleString()} successful transactions
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Direct Store Volume
                  </span>
                  <span className="p-2 rounded-xl bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400">
                    <BuildingStorefrontIcon className="w-5 h-5" />
                  </span>
                </div>
                <div className="mt-3 text-2xl font-extrabold text-teal-700 dark:text-teal-300 tracking-tight tabular-nums">
                  {formatMoney(metrics.directStorePaymentVolume)}
                </div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Stores&apos; own M-Pesa, Paystack, Stripe &amp; POS
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Platform SaaS Revenue
                  </span>
                  <span className="p-2 rounded-xl bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400">
                    <ArrowTrendingUpIcon className="w-5 h-5" />
                  </span>
                </div>
                <div className="mt-3 text-2xl font-extrabold text-purple-700 dark:text-purple-300 tracking-tight tabular-nums">
                  {formatMoney(metrics.platformRevenue)}
                </div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Software subscriptions &amp; platform charges
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Store Net Amounts
                  </span>
                  <span className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <ScaleIcon className="w-5 h-5" />
                  </span>
                </div>
                <div className="mt-3 text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 tracking-tight tabular-nums">
                  {formatMoney(metrics.storeNetAmounts)}
                </div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Merchant earnings net of fees &amp; refunds
                </div>
              </div>
            </section>

            {/* Breakdowns & Gateways */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Payment Channels */}
              <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <h2 className="text-base font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
                  <ShoppingBagIcon className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                  <span>Volume by Sales Channel</span>
                </h2>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Origin of transactions across storefronts, marketplace, WhatsApp, and POS.
                </p>

                <div className="mt-5 space-y-3">
                  {Object.entries(metrics.channelBreakdown || {}).map(([chan, entry]) => {
                    const data = entry as { volume: number; count: number };
                    const pct =
                      metrics.totalPaymentVolume > 0
                        ? Math.round((data.volume / metrics.totalPaymentVolume) * 100)
                        : 0;
                    return (
                      <div
                        key={chan}
                        className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                          <span className="font-bold text-zinc-900 dark:text-white tracking-wide">
                            {chan}
                          </span>
                          <span className="text-zinc-800 dark:text-zinc-200 font-bold tabular-nums">
                            {formatMoney(data.volume)}{" "}
                            <span className="text-zinc-500 dark:text-zinc-400 font-normal">
                              ({data.count} txns, {pct}%)
                            </span>
                          </span>
                        </div>
                        <div className="w-full bg-zinc-200 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-orange-600 h-full rounded-full transition-all duration-300"
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Payment Providers */}
              <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <h2 className="text-base font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
                  <CreditCardIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <span>Volume by Payment Gateway</span>
                </h2>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Performance and volume across M-Pesa, Paystack, Stripe, and PayPal rails.
                </p>

                <div className="mt-5 space-y-3">
                  {Object.keys(metrics.providerBreakdown || {}).length === 0 ? (
                    <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                      No provider transaction volume in this period.
                    </div>
                  ) : (
                    Object.entries(metrics.providerBreakdown).map(([prov, entry]) => {
                      const data = entry as { volume: number; count: number };
                      const pct =
                        metrics.totalPaymentVolume > 0
                          ? Math.round((data.volume / metrics.totalPaymentVolume) * 100)
                          : 0;
                      return (
                        <div
                          key={prov}
                          className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                            <span className="font-bold text-zinc-900 dark:text-white tracking-wide">
                              {prov}
                            </span>
                            <span className="text-zinc-800 dark:text-zinc-200 font-bold tabular-nums">
                              {formatMoney(data.volume)}{" "}
                              <span className="text-zinc-500 dark:text-zinc-400 font-normal">
                                ({data.count} txns, {pct}%)
                              </span>
                            </span>
                          </div>
                          <div className="w-full bg-zinc-200 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                            <div
                              className="bg-emerald-600 h-full rounded-full transition-all duration-300"
                              style={{ width: `${Math.min(pct, 100)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </section>

            {/* Global Transaction Status Distribution */}
            <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <h2 className="text-base font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
                <ShieldCheckIcon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>Global Transaction Health &amp; Status</span>
              </h2>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Distribution of completed, pending, failed, and refunded payments across the network.
              </p>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center gap-3.5">
                  <CheckCircleIcon className="w-7 h-7 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-xl font-extrabold text-zinc-900 dark:text-white tabular-nums">
                      {metrics.successfulPaymentsCount.toLocaleString()}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      Completed Payments
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center gap-3.5">
                  <ClockIcon className="w-7 h-7 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div>
                    <div className="text-xl font-extrabold text-zinc-900 dark:text-white tabular-nums">
                      {metrics.pendingPaymentsCount.toLocaleString()}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      Pending Authorization
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center gap-3.5">
                  <XCircleIcon className="w-7 h-7 text-rose-600 dark:text-rose-400 shrink-0" />
                  <div>
                    <div className="text-xl font-extrabold text-zinc-900 dark:text-white tabular-nums">
                      {metrics.failedPaymentsCount.toLocaleString()}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      Failed / Cancelled
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center gap-3.5">
                  <ArrowUturnLeftIcon className="w-7 h-7 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <div>
                    <div className="text-lg font-extrabold text-zinc-900 dark:text-white tabular-nums">
                      {formatMoney(metrics.totalRefunds)}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">Total Refunds</div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: WITHDRAWAL APPROVAL QUEUE                          */}
        {/* ========================================================= */}
        {activeTab === "WITHDRAWALS" && (
          <div className="space-y-6">
            {/* Withdrawal Aggregates KPI Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 border-l-4 border-l-amber-500">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Pending Review
                  </span>
                  <ClockIcon className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-zinc-900 dark:text-white tabular-nums">
                  {formatMoney(withdrawalAggregates.totalPendingAmount)}
                </div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {withdrawalAggregates.totalPendingCount} request(s) awaiting approval
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 border-l-4 border-l-blue-600">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                    Approved &amp; Ready
                  </span>
                  <CheckIcon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-zinc-900 dark:text-white tabular-nums">
                  {formatMoney(withdrawalAggregates.totalApprovedAmount)}
                </div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {withdrawalAggregates.totalApprovedCount} request(s) cleared for payout
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 border-l-4 border-l-emerald-600">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Lifetime Disbursed
                  </span>
                  <BanknotesIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-zinc-900 dark:text-white tabular-nums">
                  {formatMoney(withdrawalAggregates.totalPaidAmount)}
                </div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {withdrawalAggregates.totalPaidCount} successful disbursements
                </div>
              </div>
            </div>

            {/* Queue Filter Bar */}
            <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mr-1 shrink-0">
                  <FunnelIcon className="w-3.5 h-3.5" /> Status:
                </span>
                {[
                  { id: "ALL", label: "All" },
                  { id: "REQUESTED", label: "Pending" },
                  { id: "APPROVED", label: "Approved" },
                  { id: "PROCESSING", label: "Processing" },
                  { id: "PAID", label: "Paid" },
                  { id: "REJECTED", label: "Rejected" },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setWithdrawalStatus(st.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                      withdrawalStatus === st.id
                        ? "bg-orange-600 text-white"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 w-full lg:w-auto">
                <div className="relative flex-1 lg:w-72">
                  <MagnifyingGlassIcon className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search store, ref, phone..."
                    value={withdrawalSearch}
                    onChange={(e) => setWithdrawalSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") fetchWithdrawals(1);
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-9 pr-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-orange-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => fetchWithdrawals(1)}
                  className="px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white text-xs font-bold shrink-0"
                >
                  Search
                </button>
              </div>
            </div>

            {/* Withdrawals Table */}
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-zinc-50 dark:bg-zinc-950/70 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <th className="py-3.5 px-4">Request Ref</th>
                      <th className="py-3.5 px-4">Merchant / Store</th>
                      <th className="py-3.5 px-4">Payout Method</th>
                      <th className="py-3.5 px-4 text-right">Requested</th>
                      <th className="py-3.5 px-4 text-right">Net Payout</th>
                      <th className="py-3.5 px-4 text-center">Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                    {isLoadingWithdrawals ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-zinc-500 dark:text-zinc-400">
                          <ArrowPathIcon className="w-6 h-6 animate-spin mx-auto text-orange-600 mb-2" />
                          Loading withdrawal approval queue...
                        </td>
                      </tr>
                    ) : withdrawals.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-zinc-500 dark:text-zinc-400">
                          No withdrawal requests found matching the active filter.
                        </td>
                      </tr>
                    ) : (
                      withdrawals.map((w) => (
                        <tr
                          key={w.id}
                          className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-bold text-zinc-900 dark:text-white block">
                              {w.reference}
                            </span>
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                              {new Date(w.createdAt).toLocaleDateString("en-KE", {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-bold text-zinc-900 dark:text-white block">
                              {w.company?.name || "Unknown Store"}
                            </span>
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              By: {w.requestedBy?.name || w.requestedBy?.email || "Store Admin"}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-200 block">
                              {w.payoutMethod}
                            </span>
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                              {w.destinationDetails?.phone
                                ? `M-Pesa: ${w.destinationDetails.phone}`
                                : w.destinationDetails?.accountNumber
                                ? `${w.destinationDetails.bankName || "Bank"}: ••••${w.destinationDetails.accountNumber.slice(-4)}`
                                : "Registered Rails"}
                            </span>
                            {w.destinationDetails?.recipientName && (
                              <span className="text-[10px] text-zinc-500 block">
                                Name: {w.destinationDetails.recipientName}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                            {formatMoney(w.amount)}
                          </td>

                          <td className="py-3.5 px-4 text-right font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatMoney(w.netPayout)}
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            {getStatusBadge(w.status)}
                            {w.providerReference && (
                              <span className="block text-[10px] font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                                Ref: {w.providerReference}
                              </span>
                            )}
                            {w.rejectionReason && (
                              <span
                                className="block text-[10px] text-rose-600 dark:text-rose-400 mt-1 max-w-[140px] truncate mx-auto"
                                title={w.rejectionReason}
                              >
                                {w.rejectionReason}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setWithdrawalDetailsModal({ open: true, withdrawal: w })
                                }
                                className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                                title="Inspect Details"
                              >
                                <EyeIcon className="w-4 h-4" />
                              </button>

                              {(w.status === "REQUESTED" || w.status === "UNDER_REVIEW") && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleApproveWithdrawal(w.id)}
                                    disabled={actionLoadingId === w.id}
                                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-50"
                                  >
                                    {actionLoadingId === w.id ? "..." : "Approve"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRejectModal({
                                        open: true,
                                        withdrawal: w,
                                        reason: "",
                                        isSubmitting: false,
                                        error: null,
                                      })
                                    }
                                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 transition-colors"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}

                              {w.status === "APPROVED" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExecuteModal({
                                        open: true,
                                        withdrawal: w,
                                        providerReference: "",
                                        notes: "",
                                        isSubmitting: false,
                                        error: null,
                                      })
                                    }
                                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap"
                                  >
                                    Disburse
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRejectModal({
                                        open: true,
                                        withdrawal: w,
                                        reason: "",
                                        isSubmitting: false,
                                        error: null,
                                      })
                                    }
                                    className="px-2 py-1.5 rounded-lg text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              {withdrawalPagination.totalPages > 1 && (
                <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                  <div className="tabular-nums">
                    Page {withdrawalPagination.page} of {withdrawalPagination.totalPages} (
                    {withdrawalPagination.totalCount} requests)
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fetchWithdrawals(withdrawalPagination.page - 1)}
                      disabled={withdrawalPagination.page <= 1}
                      className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 disabled:opacity-40"
                    >
                      <ChevronLeftIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => fetchWithdrawals(withdrawalPagination.page + 1)}
                      disabled={withdrawalPagination.page >= withdrawalPagination.totalPages}
                      className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 disabled:opacity-40"
                    >
                      <ChevronRightIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: GLOBAL TRANSACTION EXPLORER                        */}
        {/* ========================================================= */}
        {activeTab === "TRANSACTIONS" && (
          <div className="space-y-6">
            {/* Filter Bar */}
            <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block mb-1">
                    Merchant Store
                  </label>
                  <select
                    value={txCompanyId}
                    onChange={(e) => setTxCompanyId(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-200 focus:outline-none focus:border-orange-500"
                  >
                    <option value="ALL">All Stores</option>
                    {txCompanies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block mb-1">
                    Sales Channel
                  </label>
                  <select
                    value={txChannel}
                    onChange={(e) => setTxChannel(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-200 focus:outline-none focus:border-orange-500"
                  >
                    <option value="ALL">All Channels</option>
                    <option value="GHUBA_MARKETPLACE">Ghuba Marketplace</option>
                    <option value="STOREFRONT_ONLINE">Storefront Direct</option>
                    <option value="WHATSAPP_COMMERCE">WhatsApp Commerce</option>
                    <option value="POS_RETAIL">POS Retail</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block mb-1">
                    Payment Gateway
                  </label>
                  <select
                    value={txProvider}
                    onChange={(e) => setTxProvider(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-200 focus:outline-none focus:border-orange-500"
                  >
                    <option value="ALL">All Gateways</option>
                    <option value="MPESA">M-Pesa</option>
                    <option value="PAYSTACK">Paystack</option>
                    <option value="STRIPE">Stripe</option>
                    <option value="PAYPAL">PayPal</option>
                    <option value="CASH">Cash / COD</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block mb-1">
                    Status
                  </label>
                  <select
                    value={txStatus}
                    onChange={(e) => setTxStatus(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-200 focus:outline-none focus:border-orange-500"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="PENDING">Pending</option>
                    <option value="FAILED">Failed</option>
                    <option value="REFUNDED">Refunded</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block mb-1">
                    Timeframe
                  </label>
                  <select
                    value={txPeriod}
                    onChange={(e) => setTxPeriod(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-200 focus:outline-none focus:border-orange-500"
                  >
                    <option value="today">Today</option>
                    <option value="7days">Last 7 Days</option>
                    <option value="30days">Last 30 Days</option>
                    <option value="thisMonth">This Month</option>
                    <option value="all">All Time</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                <div className="relative flex-1">
                  <MagnifyingGlassIcon className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search by transaction ID, order #, customer phone/email..."
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") fetchTransactions(1);
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-9 pr-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fetchTransactions(1)}
                    className="flex-1 sm:flex-initial justify-center px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold transition-colors"
                  >
                    Apply Filters
                  </button>

                  <button
                    type="button"
                    onClick={handleExportTransactions}
                    disabled={isExportingTx || transactions.length === 0}
                    className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-bold border border-zinc-200 dark:border-zinc-700 transition-colors disabled:opacity-50"
                  >
                    <ArrowDownTrayIcon className="w-4 h-4" />
                    <span>{isExportingTx ? "Exporting..." : "Export CSV"}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Transactions Table */}
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-zinc-50 dark:bg-zinc-950/70 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <th className="py-3.5 px-4">Transaction / Order</th>
                      <th className="py-3.5 px-4">Store</th>
                      <th className="py-3.5 px-4">Channel &amp; Gateway</th>
                      <th className="py-3.5 px-4">Customer</th>
                      <th className="py-3.5 px-4 text-right">Gross</th>
                      <th className="py-3.5 px-4 text-right">Net Store</th>
                      <th className="py-3.5 px-4 text-center">Status</th>
                      <th className="py-3.5 px-4 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                    {isLoadingTx ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-zinc-500 dark:text-zinc-400">
                          <ArrowPathIcon className="w-6 h-6 animate-spin mx-auto text-orange-600 mb-2" />
                          Querying global platform transactions...
                        </td>
                      </tr>
                    ) : transactions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-zinc-500 dark:text-zinc-400">
                          No transactions found matching your criteria.
                        </td>
                      </tr>
                    ) : (
                      transactions.map((tx) => (
                        <tr
                          key={tx.id}
                          className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-bold text-zinc-900 dark:text-white block">
                              {tx.reference}
                            </span>
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                              {tx.orderNumber ? `Order #${tx.orderNumber}` : tx.sourceModel} •{" "}
                              {new Date(tx.createdAt).toLocaleDateString("en-KE", {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 font-bold text-zinc-800 dark:text-zinc-200">
                            {tx.companyName || "Unknown Store"}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {getChannelBadge(tx.channel)}
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-950 px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-800">
                                {getProviderIcon(tx.provider)} {tx.provider}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-zinc-700 dark:text-zinc-300">
                            <span className="block font-mono text-[11px]">
                              {tx.customerPhone || tx.customerEmail || "Guest Checkout"}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-right font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
                            {formatMoney(tx.amount)}
                          </td>

                          <td className="py-3.5 px-4 text-right font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatMoney(tx.netStoreAmount)}
                          </td>

                          <td className="py-3.5 px-4 text-center">{getStatusBadge(tx.status)}</td>

                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedTx(tx)}
                              className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                              title="Inspect Transaction"
                            >
                              <EyeIcon className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              {txPagination.totalPages > 1 && (
                <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                  <div className="tabular-nums">
                    Page {txPagination.page} of {txPagination.totalPages} ({txPagination.totalCount}{" "}
                    transactions)
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fetchTransactions(txPagination.page - 1)}
                      disabled={txPagination.page <= 1}
                      className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 disabled:opacity-40"
                    >
                      <ChevronLeftIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => fetchTransactions(txPagination.page + 1)}
                      disabled={txPagination.page >= txPagination.totalPages}
                      className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 disabled:opacity-40"
                    >
                      <ChevronRightIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 4: PAYMENT OPERATIONS & TILL VERIFICATION             */}
        {/* ========================================================= */}
        {activeTab === "OPERATIONS" && (
          <div className="space-y-6">
            {/* Operational Status Banner */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 border-l-4 border-l-orange-600 rounded-2xl p-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-500/20">
                      <ShieldCheckIcon className="w-3.5 h-3.5" />
                      <span>Authoritative Payment Operations</span>
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      Safaricom Daraja 2.0 • Paystack • Multi-tenant Ledger Isolation
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
                    Payment Infrastructure Readiness &amp; Audit Queue
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                    Gateway telemetry, two-stage manual Till confirmation queue, AI credit purchase monitoring, and settlement integrity.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={fetchOperations}
                  disabled={isLoadingOperations}
                  className="self-start md:self-auto px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 transition-colors inline-flex items-center gap-2"
                >
                  <ArrowPathIcon
                    className={`w-3.5 h-3.5 ${isLoadingOperations ? "animate-spin" : ""}`}
                  />
                  <span>Refresh Operations</span>
                </button>
              </div>
            </div>

            {/* 1. GATEWAY HEALTH & ISOLATION STATUS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Safaricom M-Pesa STK Push */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/20">
                        <DevicePhoneMobileIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                          Safaricom Daraja 2.0
                        </h3>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          STK Push &amp; M-Pesa Rails
                        </p>
                      </div>
                    </div>
                    {operationsData?.gateways?.mpesa?.status === "CONFIGURED" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                        <CheckCircleIcon className="w-3 h-3" /> Configured
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                        <ClockIcon className="w-3 h-3" /> Incomplete
                      </span>
                    )}
                  </div>

                  <div className="mt-4 space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-zinc-200/70 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Environment:</span>
                      <span className="font-bold text-zinc-900 dark:text-zinc-200">
                        {operationsData?.gateways?.mpesa?.environment || "Detecting..."}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-200/70 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Shortcode:</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {operationsData?.gateways?.mpesa?.shortcode || "N/A"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-200/70 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Transaction Type:</span>
                      <span className="font-mono text-zinc-700 dark:text-zinc-300">
                        {operationsData?.gateways?.mpesa?.transactionType || "CustomerPayBillOnline"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-zinc-500 dark:text-zinc-400">Callback Host:</span>
                      <span className="font-mono text-zinc-700 dark:text-zinc-300">
                        {operationsData?.gateways?.mpesa?.callbackUrlHost || "salesmanpro.store"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  <span className="font-bold text-amber-700 dark:text-amber-400">Notice:</span> STK Push credentials enable incoming customer payments. Automated B2C rider payouts require separate B2C Initiator credentials.
                </div>
              </div>

              {/* Paystack Gateway */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200/80 dark:border-blue-500/20">
                        <CreditCardIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                          Paystack Gateway
                        </h3>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Cards, Apple Pay &amp; Bank Rails
                        </p>
                      </div>
                    </div>
                    {operationsData?.gateways?.paystack?.status === "CONFIGURED" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                        <CheckCircleIcon className="w-3 h-3" /> Configured
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                        <ClockIcon className="w-3 h-3" /> Incomplete
                      </span>
                    )}
                  </div>

                  <div className="mt-4 space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-zinc-200/70 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Environment:</span>
                      <span className="font-bold text-zinc-900 dark:text-zinc-200">
                        {operationsData?.gateways?.paystack?.environment || "Detecting..."}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-200/70 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Public Key:</span>
                      <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {operationsData?.gateways?.paystack?.publicKeyPrefix
                          ? `${operationsData.gateways.paystack.publicKeyPrefix}***`
                          : "N/A"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-200/70 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">HMAC Webhook:</span>
                      <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                        Active &amp; Validated
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-zinc-500 dark:text-zinc-400">Isolation Policy:</span>
                      <span className="text-zinc-700 dark:text-zinc-300">Canonical Resolver</span>
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  <span className="font-bold text-blue-700 dark:text-blue-400">Ghuba Managed:</span>{" "}
                  All Ghuba-managed checkouts automatically route to platform Paystack keys while crediting store settlement balances.
                </div>
              </div>

              {/* Platform Fallback Till */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-200/80 dark:border-orange-500/20">
                        <BuildingStorefrontIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                          Platform Till Fallback
                        </h3>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Buy Goods / Till Rails
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-500/20">
                      <ShieldCheckIcon className="w-3 h-3" /> Two-Stage Audit
                    </span>
                  </div>

                  <div className="mt-4 space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-zinc-200/70 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Till Number:</span>
                      <span className="font-mono font-bold text-orange-600 dark:text-orange-400">
                        {operationsData?.gateways?.till?.tillNumber || "4934444"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-200/70 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Account Name:</span>
                      <span className="text-zinc-800 dark:text-zinc-200 font-semibold">
                        {operationsData?.gateways?.till?.accountName || "SalesmanPro / Ghuba"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-zinc-200/70 dark:border-zinc-800">
                      <span className="text-zinc-500 dark:text-zinc-400">Stage 1 Approval:</span>
                      <span className="text-zinc-700 dark:text-zinc-300">Admin Receipt Review</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-zinc-500 dark:text-zinc-400">Stage 2 Approval:</span>
                      <span className="text-orange-600 dark:text-orange-400 font-bold">
                        Super-Admin Statement Match
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  <span className="font-bold text-rose-600 dark:text-rose-400">Fraud Safeguard:</span>{" "}
                  Orders remain unfulfilled until Stage 2 Super-Admin verification against official Safaricom statements is complete.
                </div>
              </div>
            </div>

            {/* 2. TWO-STAGE TILL VERIFICATION QUEUE */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
                    <ClockIcon className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                    <span>Manual Till Verification Queue</span>
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Two-stage audit: Admin checks customer submission &rarr; Super-Admin matches bank statement to verify payment.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-lg text-xs font-bold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20 tabular-nums">
                    {operationsData?.tillQueue?.totalPendingOrders ?? 0} Pending Order(s)
                  </span>
                  <span className="px-3 py-1 rounded-lg text-xs font-bold bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/20 tabular-nums">
                    {operationsData?.tillQueue?.totalPendingSubscriptions ?? 0} Subscription(s)
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 dark:bg-zinc-950/70 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 uppercase font-bold text-[11px] tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4">Order / Tracking</th>
                      <th className="py-3.5 px-4">Customer &amp; Store</th>
                      <th className="py-3.5 px-4">Claimed Ref</th>
                      <th className="py-3.5 px-4">Amount</th>
                      <th className="py-3.5 px-4">Verification Stage</th>
                      <th className="py-3.5 px-4">Date</th>
                      <th className="py-3.5 px-4 text-right">Audit Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 font-medium">
                    {!operationsData?.tillQueue?.pendingOrders ||
                    operationsData.tillQueue.pendingOrders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-zinc-500 dark:text-zinc-400">
                          <CheckCircleIcon className="w-8 h-8 text-emerald-500/40 mx-auto mb-2" />
                          No pending Till order payments requiring verification.
                        </td>
                      </tr>
                    ) : (
                      operationsData.tillQueue.pendingOrders.map((ord: any) => (
                        <tr
                          key={ord.id}
                          className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-zinc-900 dark:text-white font-mono">
                              {ord.trackingNumber || ord.id.slice(-8)}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {ord.name || "Customer Order"}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="text-zinc-800 dark:text-zinc-200">
                              {ord.customerPhone || ord.customerEmail || "N/A"}
                            </div>
                            <div className="text-[11px] font-semibold text-purple-700 dark:text-purple-400">
                              {ord.company?.name || "Merchant Store"}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-bold text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-500/10 px-2 py-0.5 rounded border border-orange-200 dark:border-orange-500/20">
                              {ord.mpesaReference ||
                                ord.notes?.match(/Ref:\s*([A-Z0-9]+)/i)?.[1] ||
                                "CLAIMED"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatMoney(ord.totalAmount)}
                          </td>
                          <td className="py-3.5 px-4">
                            {ord.verificationStage === "STAGE_2_SUPER_ADMIN_VERIFY" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-extrabold bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/20">
                                <ShieldCheckIcon className="w-3 h-3" />
                                Stage 2: Super-Admin Verify
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20">
                                <ClockIcon className="w-3 h-3" />
                                Stage 1: Admin Review
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {new Date(ord.createdAt).toLocaleDateString("en-KE")}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {ord.verificationStage === "STAGE_1_ADMIN_CONFIRM" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setTillActionModal({
                                      open: true,
                                      type: "ORDER",
                                      action: "ADMIN_CONFIRM",
                                      item: ord,
                                      statementRef: "",
                                      notes: "",
                                      isSubmitting: false,
                                      error: null,
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 transition-colors whitespace-nowrap"
                                >
                                  Admin Confirm
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setTillActionModal({
                                    open: true,
                                    type: "ORDER",
                                    action: "SUPER_VERIFY",
                                    item: ord,
                                    statementRef: ord.mpesaReference || "",
                                    notes: "",
                                    isSubmitting: false,
                                    error: null,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap"
                              >
                                Super-Admin Verify
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setTillActionModal({
                                    open: true,
                                    type: "ORDER",
                                    action: "REJECT",
                                    item: ord,
                                    statementRef: "",
                                    notes: "",
                                    isSubmitting: false,
                                    error: null,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20 transition-colors"
                              >
                                Reject
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. AI CREDITS & SETTLEMENT BALANCES OVERVIEW */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* AI Credit Platform Telemetry */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-200/80 dark:border-purple-500/20">
                      <SparklesIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                        AI Credit Purchase Telemetry
                      </h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Platform-owned AI top-up revenue
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-extrabold text-purple-700 dark:text-purple-400 tabular-nums">
                    {operationsData?.aiCredits?.totalPurchasedCredits?.toLocaleString() ?? 0} Credits
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 my-4">
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase font-bold">
                      Purchases
                    </div>
                    <div className="text-lg font-extrabold text-zinc-900 dark:text-white mt-1 tabular-nums">
                      {operationsData?.aiCredits?.totalPurchaseTransactions ?? 0}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase font-bold">
                      Purchased
                    </div>
                    <div className="text-lg font-extrabold text-purple-700 dark:text-purple-400 mt-1 tabular-nums">
                      {operationsData?.aiCredits?.totalPurchasedCredits?.toLocaleString() ?? 0}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase font-bold">
                      Consumed
                    </div>
                    <div className="text-lg font-extrabold text-zinc-700 dark:text-zinc-300 mt-1 tabular-nums">
                      {operationsData?.aiCredits?.totalUsedCredits?.toLocaleString() ?? 0}
                    </div>
                  </div>
                </div>

                <div className="text-xs">
                  <div className="font-bold text-zinc-700 dark:text-zinc-300 mb-2">
                    Recent AI Top-Up Transactions
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {!operationsData?.aiCredits?.recentPurchases ||
                    operationsData.aiCredits.recentPurchases.length === 0 ? (
                      <div className="text-zinc-500 dark:text-zinc-400 py-4 text-center">
                        No AI credit purchases recorded yet.
                      </div>
                    ) : (
                      operationsData.aiCredits.recentPurchases.map((tx: any) => (
                        <div
                          key={tx.id}
                          className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-bold text-zinc-900 dark:text-white">
                              {tx.companyName}
                            </span>
                            <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono block">
                              Ref: {tx.reference || tx.id.slice(-8)}
                            </span>
                          </div>
                          <div className="text-right space-y-0.5">
                            <span className="font-extrabold text-purple-700 dark:text-purple-400 tabular-nums block">
                              +{tx.credits} Credits
                            </span>
                            <div>{getStatusBadge(tx.status)}</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Merchant Settlement Funds vs Platform Revenue */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/20">
                      <ScaleIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                        Ghuba Collections &amp; Settlement Liabilities
                      </h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Separation of platform vs. merchant funds
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 tabular-nums">
                    {operationsData?.settlements?.totalStoresTracked ?? 0} Stores
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-4">
                  <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase font-bold">
                      Lifetime Gross Collected
                    </div>
                    <div className="text-base font-extrabold text-zinc-900 dark:text-white mt-1 tabular-nums">
                      {formatMoney(operationsData?.settlements?.lifetimeMerchantGrossCollected)}
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Platform collection account
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase font-bold">
                      Disbursed to Merchants
                    </div>
                    <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                      {formatMoney(operationsData?.settlements?.totalPaidOutToMerchants)}
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Verified completed withdrawals
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase font-bold">
                      Outstanding Liabilities
                    </div>
                    <div className="text-base font-extrabold text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
                      {formatMoney(operationsData?.settlements?.outstandingMerchantLiabilities)}
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Available merchant balances
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase font-bold">
                      Pending Rider Payouts
                    </div>
                    <div className="text-base font-extrabold text-blue-700 dark:text-blue-400 mt-1 tabular-nums">
                      {formatMoney(operationsData?.riderPayouts?.pendingPayoutAmount)}
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                      {operationsData?.riderPayouts?.pendingPayoutRequests ?? 0} Rider payout requests
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    Canonical Accounting Principle:
                  </span>{" "}
                  When Ghuba collects KES 5,000 for a merchant, the gross enters Ghuba&apos;s platform account while <span className="font-mono text-zinc-800 dark:text-zinc-200">TransactionLedger</span> isolates the merchant liability from platform fee income.
                </div>
              </div>
            </div>

            {/* 4. RECENT SYSTEM PAYMENT FAILURES */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6">
              <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white flex items-center gap-2 mb-3">
                <ExclamationTriangleIcon className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>Recent Payment Failure Logs (Platform-Wide)</span>
              </h3>
              {!operationsData?.recentFailures || operationsData.recentFailures.length === 0 ? (
                <div className="text-zinc-500 dark:text-zinc-400 text-xs py-6 text-center">
                  No payment failures detected in recent transactions.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[10px] uppercase font-bold text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-950/70 border-b border-zinc-200 dark:border-zinc-800">
                      <tr>
                        <th className="py-2.5 px-3">Order / Tracking</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">Gateway</th>
                        <th className="py-2.5 px-3">Amount</th>
                        <th className="py-2.5 px-3">Transaction ID</th>
                        <th className="py-2.5 px-3">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                      {operationsData.recentFailures.map((f: any) => (
                        <tr
                          key={f.id}
                          className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-mono font-bold text-zinc-900 dark:text-white">
                            {f.trackingNumber}
                          </td>
                          <td className="py-2.5 px-3 text-zinc-700 dark:text-zinc-300">
                            {f.customerName}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-zinc-500 dark:text-zinc-400">
                            {f.provider}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                            {formatMoney(f.amount)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-zinc-500 dark:text-zinc-400">
                            {f.transactionId || f.id.slice(-8)}
                          </td>
                          <td className="py-2.5 px-3 text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {new Date(f.date).toLocaleDateString("en-KE")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* MODAL: REJECT WITHDRAWAL REQUEST                          */}
      {/* ========================================================= */}
      {rejectModal.open && rejectModal.withdrawal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 w-full max-w-lg rounded-2xl shadow-xl overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
                  <XCircleIcon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
                    Reject Withdrawal Request
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Ref:{" "}
                    <span className="font-mono text-zinc-800 dark:text-zinc-200">
                      {rejectModal.withdrawal.reference}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setRejectModal({
                    open: false,
                    withdrawal: null,
                    reason: "",
                    isSubmitting: false,
                    error: null,
                  })
                }
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={submitRejectWithdrawal} className="p-5 sm:p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300 space-y-1">
                <div>
                  Store:{" "}
                  <span className="font-bold text-zinc-900 dark:text-white">
                    {rejectModal.withdrawal.company?.name}
                  </span>
                </div>
                <div>
                  Amount to Unlock:{" "}
                  <span className="font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                    {formatMoney(rejectModal.withdrawal.amount)}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 pt-1">
                  Rejecting this request automatically unlocks the reserved funds and returns them to the merchant&apos;s available balance.
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5">
                  Rejection Reason <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. M-Pesa recipient phone mismatch with registered store director."
                  value={rejectModal.reason}
                  onChange={(e) => setRejectModal((prev) => ({ ...prev, reason: e.target.value }))}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-rose-500"
                />
              </div>

              {rejectModal.error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {rejectModal.error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setRejectModal({
                      open: false,
                      withdrawal: null,
                      reason: "",
                      isSubmitting: false,
                      error: null,
                    })
                  }
                  className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rejectModal.isSubmitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors disabled:opacity-50"
                >
                  {rejectModal.isSubmitting ? "Rejecting..." : "Confirm Rejection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: EXECUTE DISBURSEMENT / PAYOUT                      */}
      {/* ========================================================= */}
      {executeModal.open && executeModal.withdrawal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 w-full max-w-lg rounded-2xl shadow-xl overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                  <BanknotesIcon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
                    Disburse Payout &amp; Mark Paid
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Ref:{" "}
                    <span className="font-mono text-zinc-800 dark:text-zinc-200">
                      {executeModal.withdrawal.reference}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setExecuteModal({
                    open: false,
                    withdrawal: null,
                    providerReference: "",
                    notes: "",
                    isSubmitting: false,
                    error: null,
                  })
                }
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={submitExecutePayout} className="p-5 sm:p-6 space-y-4">
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">Store:</span>
                  <span className="font-bold text-zinc-900 dark:text-white">
                    {executeModal.withdrawal.company?.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">Destination Rails:</span>
                  <span className="font-mono text-zinc-800 dark:text-zinc-200">
                    {executeModal.withdrawal.payoutMethod}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">Account / Phone:</span>
                  <span className="font-mono font-bold text-zinc-900 dark:text-white">
                    {executeModal.withdrawal.destinationDetails?.phone ||
                      `${executeModal.withdrawal.destinationDetails?.bankName}: ${executeModal.withdrawal.destinationDetails?.accountNumber}`}
                  </span>
                </div>
                <div className="flex justify-between border-t border-zinc-200 dark:border-zinc-800 pt-2">
                  <span className="text-zinc-600 dark:text-zinc-400 font-semibold">
                    Net Disbursement:
                  </span>
                  <span className="font-extrabold text-emerald-700 dark:text-emerald-400 text-sm tabular-nums">
                    {formatMoney(executeModal.withdrawal.netPayout)}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5">
                  External Provider Reference / Receipt Code{" "}
                  <span className="text-emerald-600 dark:text-emerald-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. QDF56789XX (Safaricom B2C Ref) or WIRE-98234-KE"
                  value={executeModal.providerReference}
                  onChange={(e) =>
                    setExecuteModal((prev) => ({ ...prev, providerReference: e.target.value }))
                  }
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Required audit proof verifying actual fund transfer through Safaricom B2C or bank wire rails.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5">
                  Optional Settlement Notes
                </label>
                <input
                  type="text"
                  placeholder="e.g. Disbursed via standard batch B2C."
                  value={executeModal.notes}
                  onChange={(e) => setExecuteModal((prev) => ({ ...prev, notes: e.target.value }))}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-zinc-900 dark:text-zinc-200 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-orange-500"
                />
              </div>

              {executeModal.error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {executeModal.error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setExecuteModal({
                      open: false,
                      withdrawal: null,
                      providerReference: "",
                      notes: "",
                      isSubmitting: false,
                      error: null,
                    })
                  }
                  className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={executeModal.isSubmitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-50"
                >
                  {executeModal.isSubmitting ? "Disbursing..." : "Confirm Payout Execution"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: WITHDRAWAL DETAILS                                 */}
      {/* ========================================================= */}
      {withdrawalDetailsModal.open && withdrawalDetailsModal.withdrawal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 w-full max-w-lg rounded-2xl shadow-xl overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
                <InformationCircleIcon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>Withdrawal Audit Details</span>
              </h3>
              <button
                type="button"
                onClick={() => setWithdrawalDetailsModal({ open: false, withdrawal: null })}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Reference:</span>
                <span className="font-mono font-bold text-zinc-900 dark:text-white">
                  {withdrawalDetailsModal.withdrawal.reference}
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Status:</span>
                <span>{getStatusBadge(withdrawalDetailsModal.withdrawal.status)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Store / Company:</span>
                <span className="font-bold text-zinc-900 dark:text-white">
                  {withdrawalDetailsModal.withdrawal.company?.name}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Requested By:</span>
                <span className="text-zinc-800 dark:text-zinc-200">
                  {withdrawalDetailsModal.withdrawal.requestedBy?.name ||
                    withdrawalDetailsModal.withdrawal.requestedBy?.email}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Amount:</span>
                <span className="font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
                  {formatMoney(withdrawalDetailsModal.withdrawal.amount)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Net Payout:</span>
                <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatMoney(withdrawalDetailsModal.withdrawal.netPayout)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Payout Method:</span>
                <span className="font-mono text-zinc-800 dark:text-zinc-200">
                  {withdrawalDetailsModal.withdrawal.payoutMethod}
                </span>
              </div>
              <div className="flex justify-between gap-4 py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400 shrink-0">Destination:</span>
                <span className="font-mono text-zinc-900 dark:text-white text-right break-all">
                  {JSON.stringify(withdrawalDetailsModal.withdrawal.destinationDetails)}
                </span>
              </div>
              {withdrawalDetailsModal.withdrawal.providerReference && (
                <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                  <span className="text-zinc-500 dark:text-zinc-400">Provider Receipt:</span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {withdrawalDetailsModal.withdrawal.providerReference}
                  </span>
                </div>
              )}
              {withdrawalDetailsModal.withdrawal.rejectionReason && (
                <div className="py-2 text-rose-700 dark:text-rose-400">
                  <span className="font-bold block mb-1">Rejection Reason:</span>
                  <p className="bg-rose-50 dark:bg-rose-950/30 p-2.5 rounded-xl border border-rose-200 dark:border-rose-500/20">
                    {withdrawalDetailsModal.withdrawal.rejectionReason}
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 bg-zinc-50 dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 text-right">
              <button
                type="button"
                onClick={() => setWithdrawalDetailsModal({ open: false, withdrawal: null })}
                className="px-4 py-2 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300/70 dark:hover:bg-zinc-700 text-xs font-bold text-zinc-800 dark:text-zinc-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: TRANSACTION DETAILS                                */}
      {/* ========================================================= */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 w-full max-w-lg rounded-2xl shadow-xl overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
                <InformationCircleIcon className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                <span>Global Transaction Details</span>
              </h3>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Transaction ID / Ref:</span>
                <span className="font-mono font-bold text-zinc-900 dark:text-white">
                  {selectedTx.reference}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Order #:</span>
                <span className="font-mono text-zinc-800 dark:text-zinc-200">
                  {selectedTx.orderNumber || "N/A"}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Store / Company:</span>
                <span className="font-bold text-zinc-900 dark:text-white">
                  {selectedTx.companyName}
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Sales Channel:</span>
                <span>{getChannelBadge(selectedTx.channel)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Gateway Provider:</span>
                <span className="font-mono text-zinc-800 dark:text-zinc-200">
                  {selectedTx.provider}
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Status:</span>
                <span>{getStatusBadge(selectedTx.status)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Gross Amount:</span>
                <span className="font-bold text-zinc-900 dark:text-white tabular-nums">
                  {formatMoney(selectedTx.amount)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Platform / Gateway Fee:</span>
                <span className="font-semibold text-purple-700 dark:text-purple-400 tabular-nums">
                  {formatMoney(selectedTx.fee)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Store Net Amount:</span>
                <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatMoney(selectedTx.netStoreAmount)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Customer Contact:</span>
                <span className="font-mono text-zinc-800 dark:text-zinc-200">
                  {selectedTx.customerPhone || selectedTx.customerEmail || "Guest"}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-200/70 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Created Timestamp:</span>
                <span className="text-zinc-700 dark:text-zinc-300 tabular-nums">
                  {new Date(selectedTx.createdAt).toLocaleString("en-KE")}
                </span>
              </div>
              {selectedTx.notes && (
                <div className="pt-2 text-zinc-700 dark:text-zinc-300">
                  <span className="font-bold block mb-1 text-zinc-500 dark:text-zinc-400">
                    Notes / Remarks:
                  </span>
                  <p className="bg-zinc-50 dark:bg-zinc-950 p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    {selectedTx.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 bg-zinc-50 dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 text-right">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="px-4 py-2 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300/70 dark:hover:bg-zinc-700 text-xs font-bold text-zinc-800 dark:text-zinc-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: TILL PAYMENT ACTION (ADMIN / SUPER-ADMIN / REJECT) */}
      {/* ========================================================= */}
      {tillActionModal.open && tillActionModal.item && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 w-full max-w-lg rounded-2xl shadow-xl overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded-xl border ${
                    tillActionModal.action === "SUPER_VERIFY"
                      ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20"
                      : tillActionModal.action === "ADMIN_CONFIRM"
                      ? "bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-500/20"
                      : "bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-500/20"
                  }`}
                >
                  <ShieldCheckIcon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
                    {tillActionModal.action === "SUPER_VERIFY"
                      ? "Super-Admin Till Verification"
                      : tillActionModal.action === "ADMIN_CONFIRM"
                      ? "Stage 1 Admin Receipt Review"
                      : "Reject Till Payment"}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Order Ref:{" "}
                    <span className="font-mono text-zinc-800 dark:text-zinc-200">
                      {tillActionModal.item.trackingNumber || tillActionModal.item.id}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setTillActionModal({
                    open: false,
                    type: "ORDER",
                    action: "SUPER_VERIFY",
                    item: null,
                    statementRef: "",
                    notes: "",
                    isSubmitting: false,
                    error: null,
                  })
                }
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={submitTillAction} className="p-5 sm:p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300 space-y-1">
                <div>
                  Customer:{" "}
                  <span className="font-bold text-zinc-900 dark:text-white">
                    {tillActionModal.item.customerPhone ||
                      tillActionModal.item.customerEmail ||
                      tillActionModal.item.name}
                  </span>
                </div>
                <div>
                  Claimed Reference:{" "}
                  <span className="font-mono font-bold text-orange-700 dark:text-orange-400">
                    {tillActionModal.item.mpesaReference || "N/A"}
                  </span>
                </div>
                <div>
                  Payable Amount:{" "}
                  <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatMoney(tillActionModal.item.totalAmount)}
                  </span>
                </div>
                {tillActionModal.action === "SUPER_VERIFY" && (
                  <div className="text-[11px] text-amber-700 dark:text-amber-400 pt-1.5 font-medium">
                    Match the claimed M-Pesa reference against your official Safaricom Daraja Till statement before final approval.
                  </div>
                )}
              </div>

              {tillActionModal.action === "SUPER_VERIFY" && (
                <div>
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5">
                    Verified Statement Reference{" "}
                    <span className="text-emerald-600 dark:text-emerald-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. QDF56789XX (Matched in Safaricom Portal)"
                    value={tillActionModal.statementRef}
                    onChange={(e) =>
                      setTillActionModal((prev) => ({ ...prev, statementRef: e.target.value }))
                    }
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                  />
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                    Authoritative proof that funds settled into the platform Till account.
                  </p>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5">
                  {tillActionModal.action === "REJECT"
                    ? "Rejection Reason *"
                    : "Audit Remarks / Notes"}
                </label>
                <textarea
                  rows={2}
                  required={tillActionModal.action === "REJECT"}
                  placeholder={
                    tillActionModal.action === "REJECT"
                      ? "e.g. Code does not appear on official statement, or amount mismatch."
                      : "Optional audit notes..."
                  }
                  value={tillActionModal.notes}
                  onChange={(e) =>
                    setTillActionModal((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-orange-500"
                />
              </div>

              {tillActionModal.error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {tillActionModal.error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setTillActionModal({
                      open: false,
                      type: "ORDER",
                      action: "SUPER_VERIFY",
                      item: null,
                      statementRef: "",
                      notes: "",
                      isSubmitting: false,
                      error: null,
                    })
                  }
                  className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={tillActionModal.isSubmitting}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 text-white ${
                    tillActionModal.action === "REJECT"
                      ? "bg-rose-600 hover:bg-rose-500"
                      : "bg-emerald-600 hover:bg-emerald-500"
                  }`}
                >
                  {tillActionModal.isSubmitting
                    ? "Processing..."
                    : tillActionModal.action === "SUPER_VERIFY"
                    ? "Confirm Verification"
                    : tillActionModal.action === "ADMIN_CONFIRM"
                    ? "Confirm Admin Review"
                    : "Confirm Rejection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}