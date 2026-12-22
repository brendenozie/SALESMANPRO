"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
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
  ChevronRightIcon,
  BuildingStorefrontIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";
import {
  GhubaStoreOrderPackage,
  GhubaFulfillmentStage,
  GhubaOrderAuditEntry,
} from "@/types/ghuba-order";

interface StoreGhubaOrdersViewProps {
  companyId: string;
  initialOrderId?: string;
}

export default function StoreGhubaOrdersView({
  companyId,
  initialOrderId,
}: StoreGhubaOrdersViewProps) {
  const [packages, setPackages] = useState<GhubaStoreOrderPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<GhubaStoreOrderPackage | null>(null);

  // Modals state
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [prepTimeInput, setPrepTimeInput] = useState("30 mins");
  const [showDeclineModal, setShowDeclineModal] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [courierName, setCourierName] = useState("");
  const [courierTracking, setCourierTracking] = useState("");
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [riderName, setRiderName] = useState("");
  const [riderPhone, setRiderPhone] = useState("");
  const [showSettlementModal, setShowSettlementModal] = useState(false);
  const [settlementNotes, setSettlementNotes] = useState("");
  const [submittingAction, setSubmittingAction] = useState(false);

  // Drawer state for Chat and Timeline
  const [activeDrawer, setActiveDrawer] = useState<"NONE" | "CHAT" | "TIMELINE">("NONE");
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [audits, setAudits] = useState<GhubaOrderAuditEntry[]>([]);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/ghuba/orders/coordination?companyId=${encodeURIComponent(companyId)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        const message = json.error || `Failed to load Ghuba marketplace orders (HTTP ${res.status})`;
        setLoadError(message);
        toast.error(message);
        return;
      }

      let list: GhubaStoreOrderPackage[] = Array.isArray(json.data) ? json.data : [];

      if (initialOrderId) {
        let match = list.find((p) => p.orderId === initialOrderId);
        if (!match) {
          const singleRes = await fetch(
            `/api/ghuba/orders/coordination?companyId=${encodeURIComponent(companyId)}&orderId=${encodeURIComponent(initialOrderId)}`
          );
          if (singleRes.ok) {
            const singleJson = await singleRes.json().catch(() => ({}));
            const singleList: GhubaStoreOrderPackage[] = Array.isArray(singleJson.data) ? singleJson.data : [];
            if (singleList.length > 0) {
              match = singleList[0];
              list = [match, ...list.filter((p) => p.orderId !== match!.orderId)];
            }
          }
        }
        if (match) setSelectedOrder(match);
      }

      setPackages(list);
    } catch (err: any) {
      console.error("Failed to load Ghuba orders:", err);
      const message = err?.message || "Failed to load Ghuba marketplace orders";
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [companyId, initialOrderId]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const loadMessages = async (orderId: string) => {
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
          companyId,
          message: newMessage.trim(),
        }),
      });

      if (res.ok) {
        const json = await res.json();
        setMessages((prev) => [...prev, json.data]);
        setNewMessage("");
        toast.success("Message sent to Ghuba Admin");
      }
    } catch (err) {
      toast.error("Failed to send message");
    }
  };

  // Stage counts for badges
  const stageCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: packages.length,
      AWAITING_STORE_CONFIRMATION: 0,
      PREPARING: 0,
      READY_FOR_DISPATCH: 0,
      DISPATCHED: 0,
      COMPLETED: 0,
      SETTLEMENT_REQUESTED: 0,
      SETTLED: 0,
      DECLINED: 0,
    };

    packages.forEach((p) => {
      if (counts[p.overallStage] !== undefined) {
        counts[p.overallStage]++;
      } else if (p.overallStage === "NEW_ORDER") {
        counts.AWAITING_STORE_CONFIRMATION++;
      }
    });

    return counts;
  }, [packages]);

  const filteredPackages = useMemo(() => {
    return packages.filter((pkg) => {
      const matchesSearch =
        !search ||
        pkg.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
        pkg.customerName.toLowerCase().includes(search.toLowerCase()) ||
        pkg.items.some((i) => i.productName.toLowerCase().includes(search.toLowerCase()));

      if (!matchesSearch) return false;

      if (activeTab === "ALL") return true;
      if (activeTab === "AWAITING") return pkg.overallStage === "AWAITING_STORE_CONFIRMATION" || pkg.overallStage === "NEW_ORDER";
      if (activeTab === "PREPARING") return pkg.overallStage === "PREPARING" || pkg.overallStage === "ACCEPTED";
      if (activeTab === "READY") return pkg.overallStage === "READY_FOR_DISPATCH";
      if (activeTab === "DISPATCHED") return pkg.overallStage === "DISPATCHED";
      if (activeTab === "COMPLETED") return pkg.overallStage === "COMPLETED";
      if (activeTab === "SETTLEMENT") return pkg.settlementEligibilityStatus === "REQUESTED" || pkg.overallStage === "SETTLED" || pkg.settlementEligibilityStatus === "ELIGIBLE";
      if (activeTab === "DECLINED") return pkg.overallStage === "DECLINED" || pkg.overallStage === "UNAVAILABLE";

      return true;
    });
  }, [packages, search, activeTab]);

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
          companyId,
          ...payload,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Action failed");
      }

      toast.success("Order updated successfully");
      setShowConfirmModal(false);
      setShowDeclineModal(false);
      setShowDispatchModal(false);
      setShowHandoverModal(false);
      setShowSettlementModal(false);
      await fetchOrders();
    } catch (err: any) {
      toast.error(err.message || "Failed to execute action");
    } finally {
      setSubmittingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Alert for Orders Awaiting Confirmation */}
      {stageCounts.AWAITING_STORE_CONFIRMATION > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-500 flex items-center justify-center font-bold">
              {stageCounts.AWAITING_STORE_CONFIRMATION}
            </div>
            <div>
              <h4 className="text-sm font-semibold text-amber-500">
                Action Required: Orders Awaiting Store Confirmation
              </h4>
              <p className="text-xs text-zinc-400">
                Kindly confirm availability and prepare orders promptly to prevent customer wait times.
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab("AWAITING")}
            className="px-3 py-1.5 text-xs font-semibold bg-amber-500 text-white rounded-xl hover:bg-amber-600 transition"
          >
            Review Now
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        {[
          { id: "ALL", label: "All Ghuba Orders", count: stageCounts.ALL },
          { id: "AWAITING", label: "Awaiting Confirmation", count: stageCounts.AWAITING_STORE_CONFIRMATION, highlight: true },
          { id: "PREPARING", label: "Preparing", count: stageCounts.PREPARING },
          { id: "READY", label: "Ready for Dispatch", count: stageCounts.READY_FOR_DISPATCH },
          { id: "DISPATCHED", label: "Dispatched", count: stageCounts.DISPATCHED },
          { id: "COMPLETED", label: "Completed", count: stageCounts.COMPLETED },
          { id: "SETTLEMENT", label: "Settlement", count: stageCounts.SETTLEMENT_REQUESTED },
          { id: "DECLINED", label: "Declined / Issues", count: stageCounts.DECLINED },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-2 rounded-xl text-xs font-medium transition flex items-center space-x-2 ${activeTab === tab.id
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-sm"
                : "bg-zinc-100 dark:bg-zinc-800/60 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800"
              }`}
          >
            <span>{tab.label}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] ${activeTab === tab.id
                  ? "bg-white/20 text-white dark:bg-zinc-900/20 dark:text-zinc-900"
                  : tab.highlight && tab.count > 0
                    ? "bg-amber-500 text-white font-bold"
                    : "bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300"
                }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Search and Refresh bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <MagnifyingGlassIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Search by Order #, customer name, or item..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>
        <button
          onClick={fetchOrders}
          className="flex items-center space-x-1.5 px-3 py-2 text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-xl hover:bg-zinc-200 transition"
        >
          <ArrowPathIcon className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Main Orders List */}
      {loading ? (
        <div className="p-12 text-center text-zinc-400 text-sm">Loading Ghuba marketplace orders...</div>
      ) : loadError ? (
        <div className="p-12 text-center rounded-2xl border border-dashed border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20">
          <ExclamationTriangleIcon className="w-10 h-10 text-rose-500 mx-auto mb-2" />
          <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">Could not load Ghuba marketplace orders</p>
          <p className="text-xs text-zinc-500 mt-1 max-w-md mx-auto">{loadError}</p>
          <button
            onClick={fetchOrders}
            className="mt-4 px-4 py-2 text-xs font-semibold bg-rose-600 text-white rounded-xl hover:bg-rose-700 transition"
          >
            Try Again
          </button>
        </div>
      ) : filteredPackages.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800">
          <ShoppingBagIcon className="w-10 h-10 text-zinc-400 mx-auto mb-2 opacity-50" />
          <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">No Ghuba marketplace orders found</p>
          <p className="text-xs text-zinc-500 mt-1">When buyers order your products on ghuba.shop, they will appear here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPackages.map((pkg) => (
            <div
              key={`${pkg.orderId}-${pkg.companyId}`}
              className={`bg-white dark:bg-zinc-900 border rounded-2xl p-4 shadow-sm hover:border-emerald-500/50 transition flex flex-col justify-between ${initialOrderId && pkg.orderId === initialOrderId
                  ? "border-emerald-500 ring-2 ring-emerald-500/30"
                  : "border-zinc-200 dark:border-zinc-800"
                }`}
            >
              <div>
                {/* Header: Order Number & Stage */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      {pkg.orderNumber}
                    </span>
                    <p className="text-xs text-zinc-400 mt-1">
                      {new Date(pkg.createdAt).toLocaleDateString()} at {new Date(pkg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-semibold px-2 py-1 rounded-full uppercase tracking-wider ${pkg.overallStage === "AWAITING_STORE_CONFIRMATION"
                        ? "bg-amber-500/10 text-amber-500 border border-amber-500/30 animate-pulse"
                        : pkg.overallStage === "ACCEPTED" || pkg.overallStage === "PREPARING"
                          ? "bg-blue-500/10 text-blue-500 border border-blue-500/30"
                          : pkg.overallStage === "READY_FOR_DISPATCH"
                            ? "bg-indigo-500/10 text-indigo-500 border border-indigo-500/30"
                            : pkg.overallStage === "DISPATCHED"
                              ? "bg-purple-500/10 text-purple-500 border border-purple-500/30"
                              : pkg.overallStage === "COMPLETED" || pkg.overallStage === "SETTLED"
                                ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/30"
                                : "bg-red-500/10 text-red-500 border border-red-500/30"
                      }`}
                  >
                    {pkg.overallStage.replace(/_/g, " ")}
                  </span>
                </div>

                {/* Items Summary */}
                <div className="space-y-2 border-y border-zinc-100 dark:border-zinc-800/60 py-3 my-3">
                  {pkg.items.map((item) => (
                    <div key={item.orderItemId} className="flex items-center justify-between text-xs">
                      <div className="flex items-center space-x-2 truncate">
                        <span className="w-5 h-5 rounded-md bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center font-mono text-[10px] text-zinc-500 font-bold shrink-0">
                          {item.quantity}x
                        </span>
                        <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                          {item.productName}
                        </span>
                      </div>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100 shrink-0">
                        KES {item.totalPrice.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Logistics & Financials Snapshot */}
                <div className="grid grid-cols-2 gap-2 text-[11px] mb-3 bg-zinc-50 dark:bg-zinc-800/40 p-2.5 rounded-xl">
                  <div>
                    <span className="text-zinc-400 block">Customer</span>
                    <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate block">
                      {pkg.customerName}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-400 block">Payment Status</span>
                    <span
                      className={`font-semibold ${pkg.isPaid ? "text-emerald-500" : "text-amber-500"
                        }`}
                    >
                      {pkg.isPaid ? "Verified Paid" : "Unpaid / COD"}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-400 block">Ghuba Commission</span>
                    <span className="text-zinc-500">
                      - KES {pkg.totalGhubaCommission.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-400 block font-semibold text-emerald-600 dark:text-emerald-400">
                      Net Settlement
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      KES {pkg.expectedSettlementAmount.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Responsibility Pill */}
                <div className="flex items-center justify-between text-[11px] mb-4 text-zinc-500">
                  <div className="flex items-center space-x-1">
                    <TruckIcon className="w-3.5 h-3.5 text-zinc-400" />
                    <span>
                      {pkg.fulfillmentResponsibility === "GHUBA_MANAGED"
                        ? "Ghuba Arranging Delivery"
                        : "Store Fulfilling Delivery"}
                    </span>
                  </div>
                  {pkg.estimatedPrepTime && (
                    <span className="text-[10px] text-blue-500 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-md font-medium">
                      Prep: {pkg.estimatedPrepTime}
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons depending on state */}
              <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                {pkg.overallStage === "AWAITING_STORE_CONFIRMATION" || pkg.overallStage === "NEW_ORDER" ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => {
                        setSelectedOrder(pkg);
                        setShowConfirmModal(true);
                      }}
                      className="w-full py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-700 transition shadow-sm"
                    >
                      Confirm Available
                    </button>
                    <button
                      onClick={() => {
                        setSelectedOrder(pkg);
                        setShowDeclineModal(true);
                      }}
                      className="w-full py-2 bg-zinc-100 dark:bg-zinc-800 text-rose-500 rounded-xl text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                    >
                      Decline Order
                    </button>
                  </div>
                ) : pkg.overallStage === "ACCEPTED" || pkg.overallStage === "PREPARING" ? (
                  <button
                    onClick={() => {
                      setSelectedOrder(pkg);
                      handleAction("mark_ready");
                    }}
                    disabled={submittingAction}
                    className="w-full py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-700 transition shadow-sm"
                  >
                    Mark Ready for Dispatch
                  </button>
                ) : pkg.overallStage === "READY_FOR_DISPATCH" ? (
                  pkg.fulfillmentResponsibility === "GHUBA_MANAGED" ? (
                    <button
                      onClick={() => {
                        setSelectedOrder(pkg);
                        setShowHandoverModal(true);
                      }}
                      className="w-full py-2 bg-purple-600 text-white rounded-xl text-xs font-semibold hover:bg-purple-700 transition shadow-sm"
                    >
                      Hand Over to Ghuba Rider
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setSelectedOrder(pkg);
                        setShowDispatchModal(true);
                      }}
                      className="w-full py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition shadow-sm"
                    >
                      Dispatch with Store Courier
                    </button>
                  )
                ) : pkg.overallStage === "COMPLETED" || pkg.settlementEligibilityStatus === "ELIGIBLE" ? (
                  pkg.settlementEligibilityStatus === "REQUESTED" ? (
                    <div className="w-full py-2 text-center text-xs text-amber-500 font-semibold bg-amber-500/10 rounded-xl">
                      Settlement Requested (In Review)
                    </div>
                  ) : pkg.settlementEligibilityStatus === "SETTLED" ? (
                    <div className="w-full py-2 text-center text-xs text-emerald-500 font-semibold bg-emerald-500/10 rounded-xl">
                      Settled & Paid
                    </div>
                  ) : pkg.payout.state === "BLOCKED" ? (
                    <div className="w-full py-2 px-3 text-center text-[11px] text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
                      {pkg.payout.reason}
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setSelectedOrder(pkg);
                        setShowSettlementModal(true);
                      }}
                      className="w-full py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-700 transition shadow-sm flex items-center justify-center space-x-1"
                    >
                      <CurrencyDollarIcon className="w-4 h-4" />
                      <span>Request Settlement</span>
                    </button>
                  )
                ) : (
                  <div className="text-center py-1.5 text-xs text-zinc-400 font-medium">
                    Order In Progress
                  </div>
                )}

                {/* Communication and Timeline buttons */}
                <div className="flex items-center justify-between pt-1">
                  <button
                    onClick={() => {
                      setSelectedOrder(pkg);
                      loadMessages(pkg.orderId);
                      setActiveDrawer("CHAT");
                    }}
                    className="flex items-center space-x-1 text-xs text-zinc-500 hover:text-emerald-500 transition"
                  >
                    <ChatBubbleLeftRightIcon className="w-3.5 h-3.5" />
                    <span>Chat Admin</span>
                  </button>
                  <button
                    onClick={() => {
                      setSelectedOrder(pkg);
                      setActiveDrawer("TIMELINE");
                    }}
                    className="flex items-center space-x-1 text-xs text-zinc-500 hover:text-indigo-500 transition"
                  >
                    <DocumentTextIcon className="w-3.5 h-3.5" />
                    <span>View Timeline</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL 1: Confirm Availability */}
      {showConfirmModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Confirm Availability & Accept Order
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              Order #{selectedOrder.orderNumber}. Confirm that your store has this item in stock and can prepare it.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Estimated Preparation Time
                </label>
                <input
                  type="text"
                  value={prepTimeInput}
                  onChange={(e) => setPrepTimeInput(e.target.value)}
                  placeholder="e.g., 30 mins, 1 hour, Ready Now"
                  className="w-full mt-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end space-x-2">
              <button
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction("accept_order", {
                    estimatedPrepTime: prepTimeInput,
                  })
                }
                disabled={submittingAction}
                className="px-4 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition"
              >
                {submittingAction ? "Accepting..." : "Accept & Start Prep"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Decline Order */}
      {showDeclineModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-rose-500 flex items-center space-x-2">
              <ExclamationTriangleIcon className="w-5 h-5 text-rose-500" />
              <span>Decline Ghuba Order</span>
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              Order #{selectedOrder.orderNumber}. Declining notifies Ghuba Administrators immediately so customer support can arrange a substitution or refund.
            </p>

            <div className="mt-4">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Reason for Declining (Mandatory)
              </label>
              <textarea
                rows={3}
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="e.g., Out of stock, item damaged, store closing early..."
                className="w-full mt-1 p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="mt-6 flex items-center justify-end space-x-2">
              <button
                onClick={() => setShowDeclineModal(false)}
                className="px-4 py-2 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction("decline_order", {
                    reason: declineReason,
                  })
                }
                disabled={submittingAction || !declineReason.trim()}
                className="px-4 py-2 text-xs font-semibold bg-rose-600 text-white rounded-xl hover:bg-rose-700 transition disabled:opacity-50"
              >
                {submittingAction ? "Declining..." : "Confirm Decline"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Handover to Rider */}
      {showHandoverModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Confirm Handover to Ghuba Rider
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              Order #{selectedOrder.orderNumber}. Record rider details upon parcel handover.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Rider Name
                </label>
                <input
                  type="text"
                  value={riderName}
                  onChange={(e) => setRiderName(e.target.value)}
                  placeholder="e.g., Dennis Mwangi"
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
                  placeholder="e.g., +254 712 345 678"
                  className="w-full mt-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end space-x-2">
              <button
                onClick={() => setShowHandoverModal(false)}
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
                disabled={submittingAction}
                className="px-4 py-2 text-xs font-semibold bg-purple-600 text-white rounded-xl hover:bg-purple-700 transition"
              >
                {submittingAction ? "Recording..." : "Confirm Handover"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Dispatch with Store Courier */}
      {showDispatchModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Dispatch with Store Courier
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              Order #{selectedOrder.orderNumber}. Provide courier or delivery tracking details.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Courier / Rider Name
                </label>
                <input
                  type="text"
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  placeholder="e.g., Store Rider John, Wells Fargo, Speedaf"
                  className="w-full mt-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Waybill / Tracking Number
                </label>
                <input
                  type="text"
                  value={courierTracking}
                  onChange={(e) => setCourierTracking(e.target.value)}
                  placeholder="e.g., TRK-987654"
                  className="w-full mt-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end space-x-2">
              <button
                onClick={() => setShowDispatchModal(false)}
                className="px-4 py-2 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction("dispatch_store", {
                    carrierName: courierName,
                    trackingRef: courierTracking,
                  })
                }
                disabled={submittingAction}
                className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition"
              >
                {submittingAction ? "Dispatching..." : "Confirm Dispatch"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Request Settlement */}
      {showSettlementModal && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Request Ghuba Payment Settlement
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              Order #{selectedOrder.orderNumber} has been successfully fulfilled.
            </p>

            <div className="mt-4 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Gross Product Value:</span>
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                  KES {selectedOrder.orderAmount.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Ghuba Marketplace Commission:</span>
                <span className="font-semibold text-rose-500">
                  - KES {selectedOrder.totalGhubaCommission.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-zinc-200 dark:border-zinc-700">
                <span className="font-bold text-zinc-900 dark:text-zinc-100">
                  Net Settlement Payable:
                </span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                  KES {selectedOrder.expectedSettlementAmount.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="mt-4">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Optional Notes for Finance
              </label>
              <textarea
                rows={2}
                value={settlementNotes}
                onChange={(e) => setSettlementNotes(e.target.value)}
                placeholder="e.g., Deliveries confirmed with customer."
                className="w-full mt-1 p-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none"
              />
            </div>

            <div className="mt-6 flex items-center justify-end space-x-2">
              <button
                onClick={() => setShowSettlementModal(false)}
                className="px-4 py-2 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction("request_settlement", {
                    notes: settlementNotes,
                  })
                }
                disabled={submittingAction}
                className="px-4 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition"
              >
                {submittingAction ? "Submitting..." : "Submit Settlement Request"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DRAWER: Direct Chat with Ghuba Admin */}
      {activeDrawer === "CHAT" && selectedOrder && (
        <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col">
          <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <BuildingStorefrontIcon className="w-5 h-5 text-emerald-500" />
              <div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Ghuba Marketplace Admin Chat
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

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {loadingMessages ? (
              <div className="text-center text-xs text-zinc-400 py-8">Loading conversation...</div>
            ) : messages.length === 0 ? (
              <div className="text-center text-xs text-zinc-400 py-8">
                No messages yet. Send a message to coordinate with Ghuba administration.
              </div>
            ) : (
              messages.map((m) => {
                const isMine = m.senderRole === "STORE_OWNER";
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
                      className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-xs ${isMine
                          ? "bg-emerald-600 text-white rounded-br-none"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-bl-none"
                        }`}
                    >
                      {m.message}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Quick Reply Chips */}
          <div className="p-2 border-t border-zinc-100 dark:border-zinc-800 flex gap-1.5 overflow-x-auto text-[11px]">
            {["Product is available", "Preparing order now", "Ready for pickup", "Rider collected"].map((chip) => (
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
              placeholder="Type your message to Ghuba Admin..."
              className="flex-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              disabled={!newMessage.trim()}
              className="p-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition disabled:opacity-50"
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
                  Order Activity Timeline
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
            {/* Timeline Events */}
            <div className="relative border-l-2 border-zinc-200 dark:border-zinc-800 ml-4 space-y-6">
              <div className="relative pl-6">
                <span className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900" />
                <span className="text-[10px] text-zinc-400 font-mono">
                  {new Date(selectedOrder.createdAt).toLocaleString()}
                </span>
                <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 mt-0.5">
                  Order Placed on Ghuba Marketplace
                </h4>
                <p className="text-[11px] text-zinc-500">
                  Customer {selectedOrder.customerName} submitted order. Amount: KES {selectedOrder.orderAmount.toLocaleString()}
                </p>
              </div>

              {selectedOrder.isPaid && (
                <div className="relative pl-6">
                  <span className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900" />
                  <span className="text-[10px] text-zinc-400 font-mono">Payment Confirmed</span>
                  <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 mt-0.5">
                    Payment Verified ({selectedOrder.paymentOption.toUpperCase()})
                  </h4>
                  <p className="text-[11px] text-zinc-500">
                    Funds verified and held in Ghuba marketplace escrow pending fulfillment.
                  </p>
                </div>
              )}

              {selectedOrder.storeConfirmationStatus !== "PENDING" && (
                <div className="relative pl-6">
                  <span className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-blue-500 border-2 border-white dark:border-zinc-900" />
                  <span className="text-[10px] text-zinc-400 font-mono">Store Response</span>
                  <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 mt-0.5">
                    Order {selectedOrder.storeConfirmationStatus}
                  </h4>
                  <p className="text-[11px] text-zinc-500">
                    Store updated availability status.
                  </p>
                </div>
              )}

              {selectedOrder.readyForPickupAt && (
                <div className="relative pl-6">
                  <span className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-indigo-500 border-2 border-white dark:border-zinc-900" />
                  <span className="text-[10px] text-zinc-400 font-mono">
                    {new Date(selectedOrder.readyForPickupAt).toLocaleString()}
                  </span>
                  <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 mt-0.5">
                    Ready for Collection
                  </h4>
                  <p className="text-[11px] text-zinc-500">
                    Goods prepared and packaged by merchant.
                  </p>
                </div>
              )}

              {selectedOrder.overallStage === "DISPATCHED" && (
                <div className="relative pl-6">
                  <span className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-purple-500 border-2 border-white dark:border-zinc-900" />
                  <span className="text-[10px] text-zinc-400 font-mono">Dispatched</span>
                  <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 mt-0.5">
                    Handed Over / En Route
                  </h4>
                  <p className="text-[11px] text-zinc-500">
                    Order is out for last-mile delivery to {selectedOrder.deliveryLocation}.
                  </p>
                </div>
              )}

              {selectedOrder.overallStage === "COMPLETED" && (
                <div className="relative pl-6">
                  <span className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900" />
                  <span className="text-[10px] text-zinc-400 font-mono">Completed</span>
                  <h4 className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    Delivered & Completed
                  </h4>
                  <p className="text-[11px] text-zinc-500">
                    Fulfillment confirmed.{" "}
                    {selectedOrder.payout.state === "BLOCKED"
                      ? selectedOrder.payout.reason
                      : (selectedOrder.payout.state === "READY" && selectedOrder.payout.reason) ||
                        "Eligible for Ghuba settlement payout."}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

