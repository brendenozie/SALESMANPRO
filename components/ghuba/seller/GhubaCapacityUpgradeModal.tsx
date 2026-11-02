"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  XMarkIcon,
  SparklesIcon,
  CheckBadgeIcon,
  CubeIcon,
  ArrowRightIcon,
  ShieldCheckIcon,
  BoltIcon,
  CreditCardIcon,
  ReceiptPercentIcon,
  DocumentTextIcon,
  ArrowTopRightOnSquareIcon,
} from "@heroicons/react/24/outline";

export interface CapacityPackage {
  id: string;
  name: string;
  slug: string;
  listingSlots: number;
  price: number;
  currency: string;
  isActive: boolean;
  isPromotional?: boolean;
  promoPrice?: number | null;
  description?: string | null;
  features: string[];
}

interface GhubaCapacityUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  storeSlug?: string;
  currentSlots: number;
  activeCount: number;
  purchasedSlots: number;
}

export default function GhubaCapacityUpgradeModal({
  isOpen,
  onClose,
  onSuccess,
  storeSlug,
  currentSlots,
  activeCount,
  purchasedSlots,
}: GhubaCapacityUpgradeModalProps) {
  const [packages, setPackages] = useState<CapacityPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"packages" | "compare">("packages");

  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;
    async function loadPackages() {
      try {
        setLoading(true);
        const res = await fetch("/api/ghuba/seller/capacity/packages", { credentials: "include" });
        const data = await res.json();
        if (isMounted && data.packages && Array.isArray(data.packages)) {
          setPackages(data.packages);
          // Default select Growth 50 or first package
          if (data.packages.length > 0) {
            setSelectedPackageId(data.packages[0].id);
          }
        }
      } catch (err: any) {
        console.error("Failed to load capacity packages:", err);
        setError("Could not load packages. Please try again.");
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadPackages();
  }, [isOpen]);

  const handleInitiatePurchase = async () => {
    if (!selectedPackageId) return;
    setIsProcessing(true);
    setError(null);

    try {
      const res = await fetch("/api/ghuba/seller/capacity/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          packageId: selectedPackageId,
          returnUrl: `${window.location.origin}/api/ghuba/seller/capacity/verify`,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to initialize payment gateway.");
      }

      if (data.authorizationUrl) {
        // Redirect to Paystack secure checkout
        window.location.href = data.authorizationUrl;
      } else {
        throw new Error("No authorization URL returned by payment gateway.");
      }
    } catch (err: any) {
      console.error("Purchase error:", err);
      setError(err?.message || "An unexpected payment error occurred.");
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  const selectedPkg = packages.find((p) => p.id === selectedPackageId) || packages[0];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
        />

        {/* Modal Dialog */}
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.98 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="relative w-full sm:max-w-3xl bg-white dark:bg-zinc-900 rounded-t-[2rem] sm:rounded-3xl shadow-2xl border-t sm:border border-zinc-200 dark:border-zinc-800 flex flex-col z-10 max-h-[92vh] overflow-hidden"
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-900/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                <CubeIcon className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-zinc-900 dark:text-white">
                  Expand Marketplace Capacity
                </h3>
                <p className="text-xs text-zinc-500">
                  Currently using <strong className="text-zinc-800 dark:text-zinc-200">{activeCount}</strong> of{" "}
                  <strong className="text-zinc-800 dark:text-zinc-200">{currentSlots}</strong> slots (
                  {purchasedSlots > 0 ? `${purchasedSlots} purchased` : "10 free included"})
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-zinc-100 dark:border-zinc-800 px-6 bg-white dark:bg-zinc-900 text-xs font-bold">
            <button
              onClick={() => setActiveTab("packages")}
              className={`py-3 px-4 border-b-2 transition-colors ${
                activeTab === "packages"
                  ? "border-amber-500 text-amber-600 dark:text-amber-400"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              Capacity Packages
            </button>
            <button
              onClick={() => setActiveTab("compare")}
              className={`py-3 px-4 border-b-2 transition-colors ${
                activeTab === "compare"
                  ? "border-amber-500 text-amber-600 dark:text-amber-400"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              Compare with SalesmanPro Business
            </button>
          </div>

          {/* Body */}
          <div className="p-6 overflow-y-auto space-y-6 flex-1">
            {error && (
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-400 font-semibold">
                {error}
              </div>
            )}

            {activeTab === "packages" ? (
              <div className="space-y-6">
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-zinc-900 dark:text-white">
                    Choose Your Capacity Package
                  </h4>
                  <p className="text-xs text-zinc-500">
                    Purchased listing slots are permanently added to your account with zero recurring monthly subscription.
                  </p>
                </div>

                {loading ? (
                  <div className="py-12 flex justify-center">
                    <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {packages.map((pkg) => {
                      const isSelected = selectedPackageId === pkg.id;
                      const effectivePrice =
                        pkg.isPromotional && pkg.promoPrice ? pkg.promoPrice : pkg.price;

                      return (
                        <div
                          key={pkg.id}
                          onClick={() => setSelectedPackageId(pkg.id)}
                          className={`relative p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                            isSelected
                              ? "border-amber-500 bg-amber-50/40 dark:bg-amber-950/20 shadow-md ring-2 ring-amber-500/20"
                              : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-850"
                          }`}
                        >
                          {pkg.isPromotional && (
                            <div className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-black uppercase tracking-wider shadow-sm">
                              Popular Value
                            </div>
                          )}

                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h5 className="font-extrabold text-base text-zinc-900 dark:text-white">
                                {pkg.name}
                              </h5>
                              <p className="text-xs text-zinc-500 mt-0.5">
                                +{pkg.listingSlots} permanent listing slots
                              </p>
                            </div>

                            <div className="text-right">
                              <span className="text-xl font-black text-zinc-900 dark:text-white">
                                {pkg.currency} {effectivePrice.toLocaleString()}
                              </span>
                              {pkg.isPromotional && pkg.promoPrice && (
                                <p className="text-[11px] text-zinc-400 line-through">
                                  {pkg.currency} {pkg.price.toLocaleString()}
                                </p>
                              )}
                              <span className="block text-[10px] text-zinc-400">One-time payment</span>
                            </div>
                          </div>

                          <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                            {pkg.features.map((feat, idx) => (
                              <div key={idx} className="flex items-center gap-2">
                                <CheckBadgeIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                                <span>{feat}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Calculation Preview */}
                {selectedPkg && (
                  <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="font-bold text-zinc-900 dark:text-white block">
                        New Capacity Preview
                      </span>
                      <span className="text-zinc-500">
                        {currentSlots} current slots + {selectedPkg.listingSlots} purchased slots ={" "}
                        <strong className="text-amber-600 dark:text-amber-400">
                          {currentSlots + selectedPkg.listingSlots} Total Listing Capacity
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                      <ShieldCheckIcon className="w-4 h-4" />
                      <span>Instant Activation</span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Compare with SalesmanPro Business Tab */
              <div className="space-y-5">
                <div className="p-5 rounded-2xl bg-gradient-to-br from-zinc-900 to-zinc-950 text-white space-y-3">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-[10px] font-bold uppercase tracking-wider">
                    <SparklesIcon className="w-3.5 h-3.5" />
                    Complete Business Solution
                  </div>
                  <h4 className="text-lg font-black">
                    Looking for More than Just Marketplace Slots?
                  </h4>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    SalesmanPro transforms your single-channel marketplace store into an omnichannel business operating physical POS counters, an independent online storefront, and automated financial accounting.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                    <thead className="bg-zinc-100 dark:bg-zinc-800/80 font-bold text-zinc-700 dark:text-zinc-200">
                      <tr>
                        <th className="p-3">Feature</th>
                        <th className="p-3">Ghuba Capacity Only</th>
                        <th className="p-3 text-amber-600 dark:text-amber-400">SalesmanPro Starter</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      <tr>
                        <td className="p-3 font-medium">Marketplace Listings</td>
                        <td className="p-3">Included + Purchased</td>
                        <td className="p-3 font-bold text-emerald-600">25 to Unlimited</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">Personal Store Website & Domain</td>
                        <td className="p-3 text-zinc-400">❌ Marketplace only</td>
                        <td className="p-3 font-bold text-emerald-600">✅ Custom .co.ke domain</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">Barcode Counter POS</td>
                        <td className="p-3 text-zinc-400">❌ Not included</td>
                        <td className="p-3 font-bold text-emerald-600">✅ Full Touch POS</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">M-Pesa Till Sync & Invoicing</td>
                        <td className="p-3 text-zinc-400">❌ Not included</td>
                        <td className="p-3 font-bold text-emerald-600">✅ Automated receipts</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">Multi-Staff Permissions</td>
                        <td className="p-3 text-zinc-400">❌ Single login</td>
                        <td className="p-3 font-bold text-emerald-600">✅ 3 to 10+ staff logins</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="text-center pt-2">
                  <a
                    href={`/api/auth/handover?target=https://salesmanpro.store/stores`}
                    className="inline-flex items-center gap-2 text-xs font-bold text-amber-600 hover:text-amber-500 underline"
                  >
                    View SalesmanPro Subscription Plans
                    <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="px-6 py-4 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-zinc-500">
              Secured by 256-bit SSL & Paystack Server Verification
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-semibold text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleInitiatePurchase}
                disabled={isProcessing || !selectedPackageId}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-zinc-950 font-black text-xs shadow-md transition-all flex items-center justify-center gap-2"
              >
                {isProcessing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
                    <span>Connecting Gateway...</span>
                  </>
                ) : (
                  <>
                    <span>Proceed to Pay {selectedPkg ? `${selectedPkg.currency} ${(selectedPkg.isPromotional && selectedPkg.promoPrice ? selectedPkg.promoPrice : selectedPkg.price).toLocaleString()}` : ""}</span>
                    <ArrowRightIcon className="w-4 h-4 stroke-[3]" />
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

