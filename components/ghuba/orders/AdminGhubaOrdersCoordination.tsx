"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import {
  ShoppingBagIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  TruckIcon,
  CurrencyDollarIcon,
  ChatBubbleLeftRightIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  PaperAirplaneIcon,
  DocumentTextIcon,
  XMarkIcon,
  BuildingStorefrontIcon,
  UserGroupIcon,
  FunnelIcon,
  InformationCircleIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";
import {
  GhubaStoreOrderPackage,
  GhubaFulfillmentStage,
  GhubaOrderAuditEntry,
} from "@/types/ghuba-order";

interface AdminGhubaOrdersCoordinationProps {
  slug: string;
  initialOrderId?: string;
  initialSearch?: string;
}

export default function AdminGhubaOrdersCoordination({
  slug,
  initialOrderId,
  initialSearch,
}: AdminGhubaOrdersCoordinationProps) {
  const searchParams = useSearchParams();
  const queryOrderId = initialOrderId || searchParams?.get("orderId") || "";
  const querySearch = initialSearch || searchParams?.get("search") || "";

  const [packages, setPackages] = useState<GhubaStoreOrderPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>("ALL");
  const [search, setSearch] = useState(querySearch || queryOrderId);
  const [selectedOrder, setSelectedOrder] = useState<GhubaStoreOrderPackage | null>(null);
  const [orderNotFoundMessage, setOrderNotFoundMessage] = useState<string | null>(null);

  // Filters
  const [responsibilityFilter, setResponsibilityFilter] = useState<string>("ALL");
  const [paymentFilter, setPaymentFilter] = useState<string>("ALL");

  // Modals state
  const [showResponsibilityModal, setShowResponsibilityModal] = useState(false);
  const [newResponsibility, setNewResponsibility] = useState<"STORE_MANAGED" | "GHUBA_MANAGED">("GHUBA_MANAGED");
  const [responsibilityInstructions, setResponsibilityInstructions] = useState("");

  const [showRiderModal, setShowRiderModal] = useState(false);
  const [riderName, setRiderName] = useState("");
  const [riderPhone, setRiderPhone] = useState("");

  const [showSettleModal, setShowSettleModal] = useState(false);
  const [paymentReference, setPaymentReference] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("MPESA_B2C");
  const [settlementNotes, setSettlementNotes] = useState("");
  const [cashReceivedByGhuba, setCashReceivedByGhuba] = useState(false);

  const [submittingAction, setSubmittingAction] = useState(false);

  // Drawer state
  const [activeDrawer, setActiveDrawer] = useState<"NONE" | "CHAT" | "TIMELINE">("NONE");
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(false);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setOrderNotFoundMessage(null);
    try {
      const res = await fetch(`/api/ghuba/orders/coordination`);
      if (res.ok) {
        const json = await res.json();
        const loadedPackages: GhubaStoreOrderPackage[] = json.data || [];
        setPackages(loadedPackages);

        // If an orderId was specifically targeted, check if it's in the loaded list
        if (queryOrderId) {
          const match = loadedPackages.find(
            (p) =>
              p.orderId === queryOrderId ||
              p.orderNumber?.toLowerCase() === queryOrderId.toLowerCase()
          );
          if (match) {
            setSelectedOrder(match);
          } else {
            // Also try fetching specific order directly via ?orderId=
            const specificRes = await fetch(
              `/api/ghuba/orders/coordination?orderId=${encodeURIComponent(queryOrderId)}`
            );
            if (specificRes.ok) {
              const specificJson = await specificRes.json();
              if (specificJson.data && specificJson.data.length > 0) {
                const specificPackage = specificJson.data[0];
                setSelectedOrder(specificPackage);
                setPackages((prev) => [
                  specificPackage,
                  ...prev.filter((p) => p.orderId !== specificPackage.orderId),
                ]);
                return;
              }
            }
            setOrderNotFoundMessage(
              `Order #${queryOrderId} could not be located in active database records. Displaying all available marketplace coordination orders.`
            );
          }
        }
      } else {
        toast.error("Failed to load Ghuba marketplace orders");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load Ghuba marketplace orders");
    } finally {
      setLoading(false);
    }
  }, [queryOrderId]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const loadMessages = async (orderId: string, companyId: string) => {
    setLoadingMessages(true);
    try {
      const res = await fetch(`/api/ghuba/orders/messages?orderId=${orderId}&companyId=${companyId}`);
      if (res.ok) {
        const json = await res.json();
        setMessages(json.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !newMessage.trim()) return;

    try {
      const res = await fetch(`/api/ghuba/orders/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: selectedOrder.orderId,
          companyId: selectedOrder.companyId,
          message: newMessage.trim(),
        }),
      });

      if (res.ok) {
        const json = await res.json();
        setMessages((prev) => [...prev, json.data]);
        setNewMessage("");
        toast.success("Message dispatched to store owner");
      }
    } catch (err) {
      toast.error("Failed to send message");
    }
  };

  const handleAction = async (action: string, payload: any = {}) => {
    if (!selectedOrder) return;
    setSubmittingAction(true);

    try {
      const res = await fetch(`/api/ghuba/orders/coordination`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          orderId: selectedOrder.orderId,
          companyId: selectedOrder.companyId,
          ...payload,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Action failed");
      }

      toast.success("Action executed successfully");
      setShowResponsibilityModal(false);
      setShowRiderModal(false);
      setShowSettleModal(false);
      await fetchOrders();
    } catch (err: any) {
      toast.error(err.message || "Failed to execute coordination action");
    } finally {
      setSubmittingAction(false);
    }
  };

  // Operational Indicators
  const metrics = useMemo(() => {
    const unconfirmed = packages.filter((p) => p.overallStage === "AWAITING_STORE_CONFIRMATION").length;
    const unavailable = packages.filter((p) => p.overallStage === "UNAVAILABLE" || p.overallStage === "DECLINED").length;
    const readyForPickup = packages.filter((p) => p.overallStage === "READY_FOR_DISPATCH" && p.fulfillmentResponsibility === "GHUBA_MANAGED").length;
    const settlementPending = packages.filter((p) => p.settlementEligibilityStatus === "REQUESTED").length;
    const totalGmv = packages.reduce((sum, p) => sum + (p.isPaid ? p.orderAmount : 0), 0);
    const totalCommissions = packages.reduce((sum, p) => sum + (p.isPaid ? p.totalGhubaCommission : 0), 0);

    return {
      unconfirmed,
      unavailable,
      readyForPickup,
      settlementPending,
      totalGmv,
      totalCommissions,
    };
  }, [packages]);

  const filteredPackages = useMemo(() => {
    return packages.filter((pkg) => {
      const matchesSearch =
        !search ||
        pkg.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
        pkg.storeName.toLowerCase().includes(search.toLowerCase()) ||
        pkg.customerName.toLowerCase().includes(search.toLowerCase()) ||
        pkg.items.some((i) => i.productName.toLowerCase().includes(search.toLowerCase()));

      if (!matchesSearch) return false;

      if (responsibilityFilter !== "ALL" && pkg.fulfillmentResponsibility !== responsibilityFilter) {
        return false;
      }

      if (paymentFilter === "PAID" && !pkg.isPaid) return false;
      if (paymentFilter === "UNPAID" && pkg.isPaid) return false;

      if (activeTab === "ALL") return true;
      if (activeTab === "AWAITING") return pkg.overallStage === "AWAITING_STORE_CONFIRMATION" || pkg.overallStage === "NEW_ORDER";
      if (activeTab === "PREPARING") return pkg.overallStage === "PREPARING" || pkg.overallStage === "ACCEPTED";
      if (activeTab === "READY_COLLECTION") return pkg.overallStage === "READY_FOR_DISPATCH";
      if (activeTab === "DISPATCHED") return pkg.overallStage === "DISPATCHED";
      if (activeTab === "COMPLETED") return pkg.overallStage === "COMPLETED";
      if (activeTab === "SETTLEMENT") return pkg.settlementEligibilityStatus === "REQUESTED" || pkg.settlementEligibilityStatus === "ELIGIBLE" || pkg.overallStage === "SETTLED";
      if (activeTab === "ISSUES") return pkg.overallStage === "DECLINED" || pkg.overallStage === "UNAVAILABLE" || pkg.overallStage === "DISPUTED";

      return true;
    });
  }, [packages, search, activeTab, responsibilityFilter, paymentFilter]);

  return (
    <div className="space-y-6">
      {/* Top Header & Overview */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-zinc-900 dark:text-zinc-100 flex items-center space-x-2">
            <BuildingStorefrontIcon className="w-6 h-6 text-emerald-500" />
            <span>Ghuba Marketplace Order Fulfilment & Coordination</span>
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Super Admin operational dispatch, multi-store availability coordination, courier management, and settlement gateway.
          </p>
        </div>
        <button
          onClick={fetchOrders}
          className="flex items-center space-x-1.5 px-4 py-2 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 rounded-xl text-xs font-bold hover:opacity-90 transition shrink-0"
        >
          <ArrowPathIcon className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {orderNotFoundMessage && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <InformationCircleIcon className="w-5 h-5 text-amber-500 shrink-0" />
            <span>{orderNotFoundMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setOrderNotFoundMessage(null);
              setSearch("");
            }}
            className="px-3 py-1 bg-amber-500 text-slate-950 font-bold rounded-lg shrink-0 hover:bg-amber-400 transition"
          >
            Show All Orders
          </button>
        </div>
      )}

      {/* Operational Indicators / KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <span className="text-[11px] font-semibold text-zinc-400 block">Orders Awaiting Store Confirm</span>
          <span className={`text-2xl font-black ${metrics.unconfirmed > 0 ? "text-amber-500" : "text-zinc-900 dark:text-zinc-100"}`}>
            {metrics.unconfirmed}
          </span>
          <p className="text-[10px] text-zinc-400 mt-1">Store response pending</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <span className="text-[11px] font-semibold text-zinc-400 block">Ready for Ghuba Collection</span>
          <span className={`text-2xl font-black ${metrics.readyForPickup > 0 ? "text-purple-500" : "text-zinc-900 dark:text-zinc-100"}`}>
            {metrics.readyForPickup}
          </span>
          <p className="text-[10px] text-zinc-400 mt-1">Awaiting rider pickup assignment</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <span className="text-[11px] font-semibold text-zinc-400 block">Pending Settlement Requests</span>
          <span className={`text-2xl font-black ${metrics.settlementPending > 0 ? "text-blue-500" : "text-zinc-900 dark:text-zinc-100"}`}>
            {metrics.settlementPending}
          </span>
          <p className="text-[10px] text-zinc-400 mt-1">Stores awaiting payout approval</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <span className="text-[11px] font-semibold text-zinc-400 block">Earned Marketplace Fees</span>
          <span className="text-2xl font-black text-emerald-500">
            KES {metrics.totalCommissions.toLocaleString()}
          </span>
          <p className="text-[10px] text-zinc-400 mt-1">Ghuba platform revenue</p>
        </div>
      </div>

      {/* Operational Stage Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        {[
          { id: "ALL", label: "All Orders", count: packages.length },
          { id: "AWAITING", label: "Awaiting Store Confirm", count: metrics.unconfirmed, alert: metrics.unconfirmed > 0 },
          { id: "PREPARING", label: "Preparing", count: packages.filter((p) => p.overallStage === "PREPARING").length },
          { id: "READY_COLLECTION", label: "Ready for Collection", count: packages.filter((p) => p.overallStage === "READY_FOR_DISPATCH").length },
          { id: "DISPATCHED", label: "In Transit", count: packages.filter((p) => p.overallStage === "DISPATCHED").length },
          { id: "COMPLETED", label: "Delivered & Complete", count: packages.filter((p) => p.overallStage === "COMPLETED").length },
          { id: "SETTLEMENT", label: "Settlement Requests", count: metrics.settlementPending, alert: metrics.settlementPending > 0 },
          { id: "ISSUES", label: "Unavailable / Declined", count: metrics.unavailable, alert: metrics.unavailable > 0 },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-2 rounded-xl text-xs font-medium transition flex items-center space-x-2 ${
              activeTab === tab.id
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-sm"
                : "bg-zinc-100 dark:bg-zinc-800/60 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800"
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                activeTab === tab.id
                  ? "bg-white/20 text-white dark:bg-zinc-900/20 dark:text-zinc-900"
                  : tab.alert
                  ? "bg-amber-500 text-white font-bold"
                  : "bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300"
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3 bg-zinc-50 dark:bg-zinc-900 p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800">
        <div className="relative flex-1 w-full max-w-md">
          <MagnifyingGlassIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Search Order #, Store Name, Customer, Product..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            value={responsibilityFilter}
            onChange={(e) => setResponsibilityFilter(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none"
          >
            <option value="ALL">All Fulfilment Models</option>
            <option value="GHUBA_MANAGED">Ghuba-Managed</option>
            <option value="STORE_MANAGED">Store-Managed</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none"
          >
            <option value="ALL">All Payment Statuses</option>
            <option value="PAID">Verified Paid Only</option>
            <option value="UNPAID">Unpaid / COD Only</option>
          </select>
        </div>
      </div>

      {/* Orders Operational Table */}
      {loading ? (
        <div className="p-12 text-center text-zinc-400 text-sm">Loading coordination pipeline...</div>
      ) : filteredPackages.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800">
          <ShoppingBagIcon className="w-10 h-10 text-zinc-400 mx-auto mb-2 opacity-50" />
          <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">No orders matching current operational filters</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPackages.map((pkg) => (
            <div
              key={`${pkg.orderId}-${pkg.companyId}`}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm hover:border-zinc-300 dark:hover:border-zinc-700 transition"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                {/* Left: Store, Product & Order Details */}
                <div className="space-y-2 flex-1">
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-lg">
                      {pkg.orderNumber}
                    </span>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center space-x-1">
                      <BuildingStorefrontIcon className="w-3.5 h-3.5" />
                      <span>{pkg.storeName}</span>
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700">•</span>
                    <span className="text-xs text-zinc-400">
                      Customer: <strong className="text-zinc-700 dark:text-zinc-300 font-medium">{pkg.customerName}</strong> ({pkg.customerPhone || "No Phone"})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-300">
                    <span className="font-medium">
                      Items:{" "}
                      {pkg.items
                        .map((i) => `${i.productName} (x${i.quantity})`)
                        .join(", ")}
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700">•</span>
                    <span>Destination: <strong>{pkg.deliveryLocation}</strong></span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                        pkg.isPaid
                          ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/30"
                          : "bg-amber-500/10 text-amber-500 border border-amber-500/30"
                      }`}
                    >
                      {pkg.isPaid ? `Verified Paid (${pkg.paymentOption.toUpperCase()})` : `Unpaid / COD`}
                    </span>

                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                        pkg.fulfillmentResponsibility === "GHUBA_MANAGED"
                          ? "bg-purple-500/10 text-purple-500 border border-purple-500/30"
                          : "bg-blue-500/10 text-blue-500 border border-blue-500/30"
                      }`}
                    >
                      {pkg.fulfillmentResponsibility.replace(/_/g, " ")}
                    </span>

                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                        pkg.overallStage === "AWAITING_STORE_CONFIRMATION"
                          ? "bg-amber-500 text-white animate-pulse"
                          : pkg.overallStage === "READY_FOR_DISPATCH"
                          ? "bg-indigo-500 text-white"
                          : pkg.overallStage === "DISPATCHED"
                          ? "bg-purple-500 text-white"
                          : pkg.overallStage === "COMPLETED"
                          ? "bg-emerald-500 text-white"
                          : "bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300"
                      }`}
                    >
                      Stage: {pkg.overallStage.replace(/_/g, " ")}
                    </span>

                    {pkg.estimatedPrepTime && (
                      <span className="text-[10px] text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-md font-medium">
                        Prep Time: {pkg.estimatedPrepTime}
                      </span>
                    )}
                  </div>
                </div>

                {/* Center: Financial Breakdown */}
                <div className="bg-zinc-50 dark:bg-zinc-800/40 p-3 rounded-xl text-right shrink-0 min-w-[200px]">
                  <div className="text-[11px] text-zinc-500">Gross Store Sale: KES {pkg.orderAmount.toLocaleString()}</div>
                  <div className="text-[11px] text-zinc-500">Ghuba Fee: - KES {pkg.totalGhubaCommission.toLocaleString()}</div>
                  <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 pt-1 mt-1 border-t border-zinc-200 dark:border-zinc-700">
                    Net Store Payout: KES {pkg.expectedSettlementAmount.toLocaleString()}
                  </div>
                  <div className="text-[10px] font-semibold text-zinc-400 mt-0.5">
                    Settlement: {pkg.settlementEligibilityStatus}
                  </div>
                  {pkg.settlementEligibilityStatus === "REQUESTED" && pkg.payout.reason && (
                    <div className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5 max-w-[14rem]">
                      {pkg.payout.reason}
                    </div>
                  )}
                </div>

                {/* Right: Operational Actions */}
                <div className="flex flex-wrap lg:flex-col gap-2 shrink-0 lg:w-48">
                  {/* Responsibility Toggle */}
                  <button
                    onClick={() => {
                      setSelectedOrder(pkg);
                      setNewResponsibility(
                        pkg.fulfillmentResponsibility === "GHUBA_MANAGED" ? "STORE_MANAGED" : "GHUBA_MANAGED"
                      );
                      setShowResponsibilityModal(true);
                    }}
                    className="flex-1 lg:w-full py-1.5 px-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-zinc-700 dark:text-zinc-300 rounded-xl text-[11px] font-semibold transition"
                  >
                    Switch Responsibility
                  </button>

                  {/* Rider Assign or Handover */}
                  {pkg.overallStage === "READY_FOR_DISPATCH" && pkg.fulfillmentResponsibility === "GHUBA_MANAGED" && (
                    <button
                      onClick={() => {
                        setSelectedOrder(pkg);
                        setShowRiderModal(true);
                      }}
                      className="flex-1 lg:w-full py-1.5 px-3 bg-purple-600 text-white hover:bg-purple-700 rounded-xl text-[11px] font-semibold transition shadow-sm"
                    >
                      Assign Ghuba Rider
                    </button>
                  )}

                  {/* Approve Settlement */}
                  {pkg.settlementEligibilityStatus === "REQUESTED" && pkg.payout.state !== "BLOCKED" && (
                    <button
                      onClick={() => {
                        setSelectedOrder(pkg);
                        setCashReceivedByGhuba(false);
                        setShowSettleModal(true);
                      }}
                      className="flex-1 lg:w-full py-1.5 px-3 bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl text-[11px] font-semibold transition shadow-sm flex items-center justify-center space-x-1"
                    >
                      <CurrencyDollarIcon className="w-3.5 h-3.5" />
                      <span>Approve Settlement</span>
                    </button>
                  )}

                  {/* Direct Store Chat */}
                  <button
                    onClick={() => {
                      setSelectedOrder(pkg);
                      loadMessages(pkg.orderId, pkg.companyId);
                      setActiveDrawer("CHAT");
                    }}
                    className="flex-1 lg:w-full py-1.5 px-3 bg-zinc-100 dark:bg-zinc-800 text-emerald-600 dark:text-emerald-400 hover:bg-zinc-200 rounded-xl text-[11px] font-semibold transition flex items-center justify-center space-x-1"
                  >
                    <ChatBubbleLeftRightIcon className="w-3.5 h-3.5" />
                    <span>Message Store</span>
                  </button>

                  {/* Timeline Audit */}
                  <button
                    onClick={() => {
                      setSelectedOrder(pkg);
                      setActiveDrawer("TIMELINE");
                    }}
                    className="flex-1 lg:w-full py-1.5 px-3 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 rounded-xl text-[11px] font-semibold transition flex items-center justify-center space-x-1"
                  >
                    <DocumentTextIcon className="w-3.5 h-3.5" />
                    <span>Audit Trail</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL: Switch Responsibility */}
      {showResponsibilityModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Assign Fulfilment Responsibility
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              Order #{selectedOrder.orderNumber}. Designate whether Ghuba Marketplace coordinates pickup and last-mile delivery or the product store manages it.
            </p>

            <div className="mt-4 space-y-3">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Responsible Party
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewResponsibility("GHUBA_MANAGED")}
                  className={`p-3 rounded-xl border text-xs font-semibold text-left transition ${
                    newResponsibility === "GHUBA_MANAGED"
                      ? "border-purple-500 bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-300"
                      : "border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  <strong className="block text-sm">Ghuba Managed</strong>
                  <span>Ghuba assigns rider and coordinates last-mile</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNewResponsibility("STORE_MANAGED")}
                  className={`p-3 rounded-xl border text-xs font-semibold text-left transition ${
                    newResponsibility === "STORE_MANAGED"
                      ? "border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-300"
                      : "border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  <strong className="block text-sm">Store Managed</strong>
                  <span>Store dispatches with own delivery partner</span>
                </button>
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mt-2 block">
                  Fulfilment Instructions for Store
                </label>
                <textarea
                  rows={2}
                  value={responsibilityInstructions}
                  onChange={(e) => setResponsibilityInstructions(e.target.value)}
                  placeholder="e.g., Rider Dennis will arrive at 2:00 PM. Please package securely."
                  className="w-full mt-1 p-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end space-x-2">
              <button
                onClick={() => setShowResponsibilityModal(false)}
                className="px-4 py-2 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction("set_responsibility", {
                    responsibility: newResponsibility,
                    instructions: responsibilityInstructions,
                  })
                }
                disabled={submittingAction}
                className="px-4 py-2 text-xs font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 rounded-xl hover:opacity-90 transition"
              >
                {submittingAction ? "Updating..." : "Save Responsibility"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Assign Rider */}
      {showRiderModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Assign Ghuba Delivery Rider
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              Order #{selectedOrder.orderNumber}. Assign courier to collect from {selectedOrder.storeName}.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Rider Full Name
                </label>
                <input
                  type="text"
                  value={riderName}
                  onChange={(e) => setRiderName(e.target.value)}
                  placeholder="e.g., Samuel Kariuki (Ghuba Fleet #12)"
                  className="w-full mt-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Rider Contact Phone
                </label>
                <input
                  type="text"
                  value={riderPhone}
                  onChange={(e) => setRiderPhone(e.target.value)}
                  placeholder="e.g., +254 700 123 456"
                  className="w-full mt-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end space-x-2">
              <button
                onClick={() => setShowRiderModal(false)}
                className="px-4 py-2 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction("handover_rider", {
                    riderName,
                    riderPhone,
                  })
                }
                disabled={submittingAction || !riderName.trim()}
                className="px-4 py-2 text-xs font-semibold bg-purple-600 text-white rounded-xl hover:bg-purple-700 transition"
              >
                {submittingAction ? "Assigning..." : "Assign & Notify Store"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Approve Settlement */}
      {showSettleModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center space-x-2">
              <CurrencyDollarIcon className="w-5 h-5 text-emerald-500" />
              <span>Approve & Settle Store Payment</span>
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              Store {selectedOrder.storeName} for Order #{selectedOrder.orderNumber}.
            </p>

            <div className="mt-4 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Gross Sale:</span>
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                  KES {selectedOrder.orderAmount.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Ghuba Commission (5%):</span>
                <span className="font-semibold text-emerald-600">
                  + KES {selectedOrder.totalGhubaCommission.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-zinc-200 dark:border-zinc-700">
                <span className="font-bold text-zinc-900 dark:text-zinc-100">
                  Net Amount Transferred to Store:
                </span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">
                  KES {selectedOrder.expectedSettlementAmount.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Payout Method
                </label>
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none"
                >
                  <option value="MPESA_B2C">M-Pesa B2C Payout</option>
                  <option value="BANK_TRANSFER">Bank EFT / RTGS Transfer</option>
                  <option value="PAYSTACK_TRANSFER">Paystack Dedicated Transfer</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Transaction Payment Reference (Receipt Code)
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g., QHD98327189"
                  className="w-full mt-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Notes
                </label>
                <input
                  type="text"
                  value={settlementNotes}
                  onChange={(e) => setSettlementNotes(e.target.value)}
                  placeholder="e.g., Approved after customer receipt confirmation."
                  className="w-full mt-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none"
                />
              </div>

              {selectedOrder.payout.state === "NEEDS_CASH_CONFIRMATION" && (
                <label className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
                  <input
                    type="checkbox"
                    checked={cashReceivedByGhuba}
                    onChange={(e) => setCashReceivedByGhuba(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    This is a cash order. I confirm Ghuba has received the customer&apos;s cash. This is recorded under my name.
                  </span>
                </label>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end space-x-2">
              <button
                onClick={() => setShowSettleModal(false)}
                className="px-4 py-2 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction("approve_settlement", {
                    paymentReference,
                    payoutMethod,
                    notes: settlementNotes,
                    cashReceivedByGhuba,
                  })
                }
                disabled={
                  submittingAction ||
                  !paymentReference.trim() ||
                  (selectedOrder.payout.state === "NEEDS_CASH_CONFIRMATION" && !cashReceivedByGhuba)
                }
                className="px-4 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition disabled:opacity-50"
              >
                {submittingAction ? "Executing..." : "Confirm & Record Settlement"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DRAWER: Direct Chat with Store Owner */}
      {activeDrawer === "CHAT" && selectedOrder && (
        <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col">
          <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <BuildingStorefrontIcon className="w-5 h-5 text-emerald-500" />
              <div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Direct Store Coordination Channel
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Store: {selectedOrder.storeName} • Order #{selectedOrder.orderNumber}
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveDrawer("NONE")}
              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {loadingMessages ? (
              <div className="text-center text-xs text-zinc-400 py-8">Loading messages...</div>
            ) : messages.length === 0 ? (
              <div className="text-center text-xs text-zinc-400 py-8">
                No coordination messages yet. Dispatch a message to {selectedOrder.storeName}.
              </div>
            ) : (
              messages.map((m) => {
                const isMine = m.senderRole === "GHUBA_ADMIN";
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                  >
                    <div className="flex items-center space-x-1 text-[10px] text-zinc-400 mb-1">
                      <span className="font-semibold">{m.senderName}</span>
                      <span>•</span>
                      <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    <div
                      className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-xs ${
                        isMine
                          ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 rounded-br-none"
                          : "bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/20 text-emerald-900 dark:text-emerald-200 rounded-bl-none"
                      }`}
                    >
                      {m.message}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Quick Admin Template Chips */}
          <div className="p-2 border-t border-zinc-100 dark:border-zinc-800 flex gap-1.5 overflow-x-auto text-[11px]">
            {[
              "Kindly confirm product availability",
              "Ghuba will arrange rider pickup",
              "Please confirm estimated preparation time",
              "Settlement payment approved and transferred",
            ].map((chip) => (
              <button
                key={chip}
                onClick={() => setNewMessage(chip)}
                className="whitespace-nowrap px-2.5 py-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 transition"
              >
                {chip}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendMessage} className="p-3 border-t border-zinc-200 dark:border-zinc-800 flex gap-2">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Send instruction or request to store..."
              className="flex-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              disabled={!newMessage.trim()}
              className="p-2 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 rounded-xl hover:opacity-90 transition disabled:opacity-50"
            >
              <PaperAirplaneIcon className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* DRAWER: Activity Timeline */}
      {activeDrawer === "TIMELINE" && selectedOrder && (
        <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col">
          <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <DocumentTextIcon className="w-5 h-5 text-indigo-500" />
              <div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Comprehensive Activity Audit Log
                </h3>
                <p className="text-[11px] text-zinc-500">Order #{selectedOrder.orderNumber}</p>
              </div>
            </div>
            <button
              onClick={() => setActiveDrawer("NONE")}
              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="relative border-l-2 border-zinc-200 dark:border-zinc-800 ml-4 space-y-6">
              <div className="relative pl-6">
                <span className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900" />
                <span className="text-[10px] text-zinc-400 font-mono">
                  {new Date(selectedOrder.createdAt).toLocaleString()}
                </span>
                <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 mt-0.5">
                  Order Ingested on Ghuba
                </h4>
                <p className="text-[11px] text-zinc-500">
                  Customer {selectedOrder.customerName} checked out products from {selectedOrder.storeName}.
                </p>
              </div>

              <div className="relative pl-6">
                <span className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-blue-500 border-2 border-white dark:border-zinc-900" />
                <span className="text-[10px] text-zinc-400 font-mono">Payment Verification</span>
                <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 mt-0.5">
                  Status: {selectedOrder.isPaid ? "Payment Verified" : "Pending / COD"}
                </h4>
                <p className="text-[11px] text-zinc-500">
                  Method: {selectedOrder.paymentOption.toUpperCase()}. Total Amount: KES {selectedOrder.orderAmount.toLocaleString()}
                </p>
              </div>

              <div className="relative pl-6">
                <span className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-purple-500 border-2 border-white dark:border-zinc-900" />
                <span className="text-[10px] text-zinc-400 font-mono">Fulfilment Model</span>
                <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 mt-0.5">
                  {selectedOrder.fulfillmentResponsibility.replace(/_/g, " ")}
                </h4>
                <p className="text-[11px] text-zinc-500">
                  {selectedOrder.fulfillmentResponsibility === "GHUBA_MANAGED"
                    ? "Ghuba marketplace coordinates collection and delivery."
                    : "Product store directly handles packaging and delivery."}
                </p>
              </div>

              <div className="relative pl-6">
                <span className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-amber-500 border-2 border-white dark:border-zinc-900" />
                <span className="text-[10px] text-zinc-400 font-mono">Store Confirmation</span>
                <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 mt-0.5">
                  Status: {selectedOrder.storeConfirmationStatus}
                </h4>
                <p className="text-[11px] text-zinc-500">
                  Stage: {selectedOrder.overallStage}
                </p>
              </div>

              <div className="relative pl-6">
                <span className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900" />
                <span className="text-[10px] text-zinc-400 font-mono">Settlement Status</span>
                <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 mt-0.5">
                  {selectedOrder.settlementEligibilityStatus}
                </h4>
                <p className="text-[11px] text-zinc-500">
                  Net Store Balance: KES {selectedOrder.expectedSettlementAmount.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

