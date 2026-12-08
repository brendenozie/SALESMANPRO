"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
  XMarkIcon,
  ArrowPathIcon,
  ArrowUturnLeftIcon,
  UserIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

interface Agent {
  id: string;
  name?: string;
  loginCode?: string;
  user?: {
    name?: string;
    email?: string;
  };
}

interface ReturnProductModalProps {
  productId?: string;
  product?: any;
  companyId?: string;
  initialAgents?: Agent[];
  agents?: Agent[];
  showReturnProductModal?: boolean;
  setShowReturnProductModal?: (show: boolean) => void;
  refreshInventory?: () => Promise<void> | void;
  onClose?: () => void;
}

const REASON_PRESETS = [
  "End of field route",
  "Unsold stock reconciliation",
  "Damaged in transit",
  "Customer return",
];

const getAgentLabel = (agent: Agent) =>
  agent.name ||
  agent.user?.name ||
  agent.user?.email ||
  agent.loginCode ||
  agent.id;

const ReturnProductModal: React.FC<ReturnProductModalProps> = ({
  productId: rawProductId,
  product,
  companyId: rawCompanyId,
  initialAgents = [],
  agents: passedAgents = [],
  showReturnProductModal = true,
  setShowReturnProductModal,
  refreshInventory,
  onClose,
}) => {
  const resolvedProductId = rawProductId || product?.id || "";
  const resolvedCompanyId = rawCompanyId || product?.companyId || "";
  const seedAgents = initialAgents.length > 0 ? initialAgents : passedAgents;

  const [agents, setAgents] = useState<Agent[]>(seedAgents);
  const [salesAgentId, setSalesAgentId] = useState<string>(
    seedAgents[0]?.id || ""
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [damaged, setDamaged] = useState<number>(0);
  const [reason, setReason] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [fetchingAgents, setFetchingAgents] = useState<boolean>(false);

  const handleClose = () => {
    if (setShowReturnProductModal) setShowReturnProductModal(false);
    if (onClose) onClose();
  };

  useEffect(() => {
    if (!showReturnProductModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [showReturnProductModal]);

  useEffect(() => {
    if (seedAgents.length > 0) {
      setAgents(seedAgents);
      if (!salesAgentId) setSalesAgentId(seedAgents[0].id);
      return;
    }
    if (!resolvedCompanyId) return;

    const fetchAgents = async () => {
      setFetchingAgents(true);
      try {
        const res = await fetch(
          `/api/admin/get-all-agents?companyId=${encodeURIComponent(
            resolvedCompanyId
          )}`
        );
        const data = await res.json();
        const list = data?.data?.results || data?.results || [];
        if (Array.isArray(list)) {
          setAgents(list);
          if (list.length > 0) setSalesAgentId(list[0].id);
        }
      } catch (err) {
        console.error("Failed to fetch agents:", err);
      } finally {
        setFetchingAgents(false);
      }
    };
    fetchAgents();
  }, [resolvedCompanyId, seedAgents]);

  const netSellable = useMemo(
    () => Math.max(0, (Number(quantity) || 0) - (Number(damaged) || 0)),
    [quantity, damaged]
  );

  if (!showReturnProductModal) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedProductId) {
      toast.error("Missing product ID for return.");
      return;
    }
    if (!salesAgentId) {
      toast.error("Please select the sales agent returning the stock.");
      return;
    }
    if (quantity <= 0) {
      toast.error("Return quantity must be at least 1.");
      return;
    }
    if (damaged > quantity) {
      toast.error("Damaged units cannot exceed total returned quantity.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/admin/post-restock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: resolvedProductId,
          companyId: resolvedCompanyId,
          salesAgentId,
          quantity: Number(quantity),
          damaged: Number(damaged || 0),
          reason:
            reason.trim() || "Returned from agent allocation to warehouse",
          action: "RETURN",
        }),
      });

      const data = await response.json();
      if (!response.ok || data?.success === false) {
        throw new Error(data?.message || "Failed to process stock return.");
      }

      toast.success(
        data?.message || "Stock returned to warehouse successfully!"
      );
      if (refreshInventory) {
        await refreshInventory();
      }
      handleClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to process return.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Return agent stock to warehouse"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
        onClick={handleClose}
      />

      {/* Sheet */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl w-full sm:max-w-lg max-h-[92dvh] sm:max-h-[88vh] flex flex-col overflow-hidden border border-gray-200/80 dark:border-gray-800"
      >
        {/* Mobile Grab Handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <span className="w-10 h-1 rounded-full bg-gray-300 dark:bg-gray-700" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 shrink-0">
              <ArrowUturnLeftIcon className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-gray-900 dark:text-white tracking-tight truncate">
                Return Agent Stock
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                {product?.name
                  ? `${product.name} • Reconcile to warehouse`
                  : "Reconcile unsold or damaged units to warehouse"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="p-2 -mr-1.5 -mt-1 rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors shrink-0"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="p-5 sm:p-6 space-y-4 overflow-y-auto overscroll-contain"
        >
          {/* Sales Agent Picker */}
          <div className="space-y-1.5">
            <label
              htmlFor="return-agent-select"
              className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300"
            >
              <UserIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              Sales Agent <span className="text-rose-500">*</span>
            </label>

            {fetchingAgents ? (
              <div className="flex items-center gap-2 text-xs font-medium text-gray-500 py-3 px-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200/70 dark:border-gray-800">
                <ArrowPathIcon className="w-4 h-4 animate-spin text-amber-600" />
                Loading sales agents...
              </div>
            ) : agents.length === 0 ? (
              <div className="flex items-start gap-2 text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-xl p-3">
                <ExclamationTriangleIcon className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>No sales agents registered for this store yet.</span>
              </div>
            ) : (
              <select
                id="return-agent-select"
                value={salesAgentId}
                onChange={(e) => setSalesAgentId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-semibold bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-700 focus:border-amber-500 focus:bg-white dark:focus:bg-gray-900 rounded-xl focus:outline-none transition-all"
                required
              >
                <option value="">Select Sales Agent</option>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {getAgentLabel(agent)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Quantities Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="return-qty-input"
                className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300"
              >
                Total Returned <span className="text-rose-500">*</span>
              </label>
              <input
                id="return-qty-input"
                type="number"
                inputMode="numeric"
                min={1}
                value={quantity}
                onChange={(e) =>
                  setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))
                }
                className="w-full px-3.5 py-2.5 text-sm font-extrabold bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-700 focus:border-amber-500 focus:bg-white dark:focus:bg-gray-900 rounded-xl focus:outline-none transition-all"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="return-damaged-input"
                className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300"
              >
                Damaged Units{" "}
                <span className="text-gray-400 font-normal normal-case">
                  (optional)
                </span>
              </label>
              <input
                id="return-damaged-input"
                type="number"
                inputMode="numeric"
                min={0}
                max={quantity}
                value={damaged}
                onChange={(e) =>
                  setDamaged(
                    Math.min(
                      quantity,
                      Math.max(0, parseInt(e.target.value, 10) || 0)
                    )
                  )
                }
                className="w-full px-3.5 py-2.5 text-sm font-extrabold bg-gray-50 dark:bg-gray-800 text-rose-600 dark:text-rose-400 border border-gray-200 dark:border-gray-700 focus:border-rose-500 focus:bg-white dark:focus:bg-gray-900 rounded-xl focus:outline-none transition-all"
              />
            </div>
          </div>

          {/* Live Reconciliation Summary */}
          <div className="grid grid-cols-2 gap-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-gray-800/60 border border-gray-200/70 dark:border-gray-800">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Sellable to Stock
              </p>
              <p className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                +{netSellable} units
              </p>
            </div>
            <div className="text-right border-l border-gray-200/70 dark:border-gray-700/70 pl-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Damaged Logged
              </p>
              <p className="text-sm sm:text-base font-black text-rose-600 dark:text-rose-400 mt-0.5">
                {damaged} units
              </p>
            </div>
          </div>

          {/* Return Reason + Quick Chips */}
          <div className="space-y-2">
            <label
              htmlFor="return-reason-input"
              className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300"
            >
              Return Reason / Notes <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="return-reason-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              placeholder="e.g., End of field route reconciliation"
              className="w-full px-3.5 py-2.5 text-sm font-medium bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-700 focus:border-amber-500 focus:bg-white dark:focus:bg-gray-900 rounded-xl focus:outline-none transition-all resize-none"
              required
            />
            <div className="flex flex-wrap gap-1.5">
              {REASON_PRESETS.map((preset) => {
                const active = reason === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setReason(preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                      active
                        ? "bg-amber-600 text-white"
                        : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="pt-2 flex flex-col-reverse sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="w-full sm:w-auto px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || agents.length === 0}
              className="flex-1 py-3 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-99 text-white text-xs sm:text-sm font-bold shadow-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <ArrowPathIcon className="w-4 h-4 animate-spin" />
                  <span>Processing Return...</span>
                </>
              ) : (
                <>
                  <CheckCircleIcon className="w-4 h-4" />
                  <span>Confirm Return (+{netSellable})</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ReturnProductModal;