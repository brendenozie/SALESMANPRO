"use client";

import React, { useState, useEffect, useMemo } from "react";
import Modal from "./Modal";
import {
  BuildingStorefrontIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  CubeIcon,
} from "@heroicons/react/24/outline";

interface RestockProductModalProps {
  showRestockProductModal: boolean;
  setShowRestockProductModal: (show: boolean) => void;
  product: any;
  companyId?: string;
  refreshInventory: () => void;
}

const QUICK_ADD_PRESETS = [5, 10, 25, 50];

const RestockProductModal: React.FC<RestockProductModalProps> = ({
  showRestockProductModal,
  setShowRestockProductModal,
  product,
  companyId,
  refreshInventory,
}) => {
  const [restockQuantity, setRestockQuantity] = useState<number>(0);
  const [damagedQuantity, setDamagedQuantity] = useState<number>(0);
  const [supplierId, setSupplierId] = useState<string>("");
  const [supplierName, setSupplierName] = useState<string>("");
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

  useEffect(() => {
    if (showRestockProductModal && product) {
      setRestockQuantity(0);
      setDamagedQuantity(0);
      setErrorMessage("");
      setSupplierId(product.supplierId || "");
      setSupplierName(product.supplierName || "");

      const compId = product.companyId || companyId;
      if (compId) {
        setLoadingSuppliers(true);
        fetch(
          `${apiBaseUrl}/admin/suppliers?companyId=${encodeURIComponent(compId)}`
        )
          .then((res) => res.json())
          .then((data) => {
            if (data.success && Array.isArray(data.data)) {
              setSuppliers(data.data);
            }
          })
          .catch(() => {})
          .finally(() => setLoadingSuppliers(false));
      }
    }
  }, [showRestockProductModal, product, companyId, apiBaseUrl]);

  const currentStock = useMemo(() => {
    if (!product) return 0;
    return Number(
      product.companyStock ??
        product.productItem?.quantity ??
        product.quantity ??
        0
    );
  }, [product]);

  const netAdded = useMemo(() => {
    const added = Math.max(0, Number(restockQuantity) || 0);
    const damaged = Math.max(0, Number(damagedQuantity) || 0);
    return Math.max(0, added - damaged);
  }, [restockQuantity, damagedQuantity]);

  const projectedStock = currentStock + netAdded;

  const handleRestock = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!restockQuantity || restockQuantity <= 0) {
      setErrorMessage(
        "Please enter a valid quantity greater than 0 to restock."
      );
      return;
    }

    if (damagedQuantity > restockQuantity) {
      setErrorMessage(
        "Damaged in-transit units cannot exceed the incoming restock quantity."
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `restock_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      const targetCompanyId = product.companyId || companyId;
      const restockUrl = targetCompanyId
        ? `${apiBaseUrl}/admin/post-restock?companyId=${encodeURIComponent(targetCompanyId)}`
        : `${apiBaseUrl}/admin/post-restock`;

      const response = await fetch(restockUrl, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          productId: product.id,
          companyId: targetCompanyId,
          quantity: Number(restockQuantity),
          damaged: Number(damagedQuantity) || 0,
          action: "RESTOCK",
          supplierId: supplierId || undefined,
          supplierName: supplierName || undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(
          data.message || data.error || "Failed to restock product."
        );
      }

      setShowRestockProductModal(false);
      refreshInventory();
    } catch (error: any) {
      setErrorMessage(error.message || "Failed to restock product.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!product) return null;

  const skuLabel =
    product.model ||
    product.productItem?.model ||
    product.sku ||
    product.barcode ||
    "N/A";

  return (
    <Modal
      isOpen={showRestockProductModal}
      onClose={() => setShowRestockProductModal(false)}
      title="Restock Inventory"
      subtitle={product.name}
      maxWidthClass="sm:max-w-lg"
    >
      <form
        onSubmit={handleRestock}
        className="p-5 sm:p-6 space-y-5 text-gray-900 dark:text-gray-100"
      >
        {/* Error Banner */}
        {errorMessage && (
          <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-xs font-semibold rounded-2xl flex items-start gap-2.5">
            <ExclamationTriangleIcon className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* SKU & Live Stock Projection Strip */}
        <div className="grid grid-cols-3 gap-2.5 p-3.5 bg-slate-50 dark:bg-gray-800/60 rounded-2xl border border-gray-200/70 dark:border-gray-800">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              SKU / Code
            </p>
            <p className="text-xs font-mono font-bold text-gray-800 dark:text-gray-200 truncate mt-1">
              {skuLabel}
            </p>
          </div>

          <div className="text-center border-x border-gray-200/70 dark:border-gray-700/70 px-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Current Stock
            </p>
            <p className="text-sm sm:text-base font-black text-gray-900 dark:text-white mt-0.5">
              {currentStock.toLocaleString()}
            </p>
          </div>

          <div className="text-right">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              After Restock
            </p>
            <p className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
              {projectedStock.toLocaleString()}
            </p>
          </div>
        </div>

        {/* Quantity to Add + Quick Chips */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="restockQuantity"
              className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5"
            >
              <CubeIcon className="w-4 h-4 text-emerald-600" />
              Incoming Quantity <span className="text-rose-500">*</span>
            </label>
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              +{netAdded} net good units
            </span>
          </div>

          <input
            id="restockQuantity"
            type="number"
            inputMode="numeric"
            min="1"
            placeholder="Enter units received..."
            value={restockQuantity || ""}
            onChange={(e) =>
              setRestockQuantity(Math.max(0, parseInt(e.target.value, 10) || 0))
            }
            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 focus:border-emerald-500 focus:bg-white dark:focus:bg-gray-900 rounded-xl text-base font-extrabold text-gray-900 dark:text-white focus:outline-none transition-all"
          />

          {/* Quick Add Preset Chips */}
          <div className="flex items-center gap-1.5 pt-0.5">
            <span className="text-[11px] font-medium text-gray-400 mr-1">
              Quick add:
            </span>
            {QUICK_ADD_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() =>
                  setRestockQuantity((prev) => (prev || 0) + preset)
                }
                className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-colors"
              >
                +{preset}
              </button>
            ))}
          </div>
        </div>

        {/* Damaged in Transit */}
        <div className="space-y-1.5">
          <label
            htmlFor="damagedQuantity"
            className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider"
          >
            Damaged in Transit{" "}
            <span className="text-gray-400 font-normal normal-case">
              (optional)
            </span>
          </label>
          <input
            id="damagedQuantity"
            type="number"
            inputMode="numeric"
            min="0"
            placeholder="0"
            value={damagedQuantity || ""}
            onChange={(e) =>
              setDamagedQuantity(Math.max(0, parseInt(e.target.value, 10) || 0))
            }
            className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 focus:border-amber-500 focus:bg-white dark:focus:bg-gray-900 rounded-xl text-sm font-bold text-gray-800 dark:text-gray-200 focus:outline-none transition-all"
          />
        </div>

        {/* Supplier Selector */}
        <div className="space-y-1.5">
          <label
            htmlFor="supplierSelect"
            className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5"
          >
            <BuildingStorefrontIcon className="w-4 h-4 text-indigo-500" />
            Supplier / Vendor{" "}
            <span className="text-gray-400 font-normal normal-case">
              (optional)
            </span>
          </label>
          <select
            id="supplierSelect"
            value={supplierId}
            onChange={(e) => {
              const selectedId = e.target.value;
              setSupplierId(selectedId);
              const found = suppliers.find((s) => s.id === selectedId);
              setSupplierName(found ? found.name : "");
            }}
            disabled={loadingSuppliers}
            className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 focus:border-indigo-500 rounded-xl text-sm font-semibold focus:outline-none transition-all disabled:opacity-60"
          >
            <option value="">
              {loadingSuppliers
                ? "Loading suppliers..."
                : "General Sourcing / No Supplier"}
            </option>
            {suppliers.map((sup) => (
              <option key={sup.id} value={sup.id}>
                {sup.name}{" "}
                {sup.contactName || sup.contactPerson
                  ? `(${sup.contactName || sup.contactPerson})`
                  : ""}
              </option>
            ))}
          </select>
        </div>

        {/* Footer Actions */}
        <div className="pt-2 flex flex-col-reverse sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => setShowRestockProductModal(false)}
            disabled={isSubmitting}
            className="w-full sm:w-auto px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex-1 bg-emerald-600 hover:bg-emerald-700 active:scale-99 disabled:opacity-50 text-white font-bold py-3 px-5 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 text-xs sm:text-sm"
          >
            {isSubmitting ? (
              <>
                <ArrowPathIcon className="w-4 h-4 animate-spin" />
                <span>Restocking...</span>
              </>
            ) : (
              <>
                <CheckCircleIcon className="w-4 h-4" />
                <span>Confirm +{netAdded} Units</span>
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default RestockProductModal;