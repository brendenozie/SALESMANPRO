"use client";

import React, { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import { toast } from "react-hot-toast";
import {
  XMarkIcon,
  BoltIcon,
  ClipboardDocumentIcon,
  ShareIcon,
  CheckIcon,
  LockClosedIcon,
  AdjustmentsHorizontalIcon,
  ShoppingBagIcon,
  ArrowPathIcon,
  ChevronUpDownIcon,
  MagnifyingGlassIcon,
  ChatBubbleLeftRightIcon,
  ShieldCheckIcon,
  ClockIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import { CheckCircleIcon } from "@heroicons/react/24/solid";

interface DirectPayLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: any;
  products?: any[];
  companyId: string;
  onLinkCreated?: (newLink: any) => void;
}

export const DirectPayLinkModal: React.FC<DirectPayLinkModalProps> = ({
  isOpen,
  onClose,
  product: initialProduct,
  products = [],
  companyId,
  onLinkCreated,
}) => {
  const [selectedProduct, setSelectedProduct] = useState<any>(
    initialProduct || products[0] || null
  );
  const [productSearch, setProductSearch] = useState<string>("");
  const [isSelectingProduct, setIsSelectingProduct] = useState<boolean>(false);

  const [checkoutType, setCheckoutType] = useState<
    "BUY_VARIANT" | "CHOOSE_VARIANT" | "FIXED_CONFIGURATION"
  >("BUY_VARIANT");
  const [defaultQuantity, setDefaultQuantity] = useState<number>(1);
  const [expiryOption, setExpiryOption] = useState<
    "NEVER" | "7_DAYS" | "30_DAYS"
  >("NEVER");
  const [maxUsesOption, setMaxUsesOption] = useState<
    "UNLIMITED" | "ONE_TIME" | "CUSTOM"
  >("UNLIMITED");
  const [customMaxUses, setCustomMaxUses] = useState<number>(10);
  const [customFixedPrice, setCustomFixedPrice] = useState<string>("");
  const [selectedVariants, setSelectedVariants] = useState<
    Record<string, string>
  >({});

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [generatedResult, setGeneratedResult] = useState<{
    link: any;
    payUrl: string;
    whatsAppUrl: string;
    shareText: string;
  } | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Sync product when props change
  useEffect(() => {
    if (initialProduct) {
      setSelectedProduct(initialProduct);
    } else if (products.length > 0 && !selectedProduct) {
      setSelectedProduct(products[0]);
    }
  }, [initialProduct, products]);

  // Escape key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const product = selectedProduct || initialProduct || products[0];

  const filteredProducts = useMemo(() => {
    if (!productSearch.trim()) return products;
    const q = productSearch.toLowerCase();
    return products.filter(
      (p: any) =>
        p.name?.toLowerCase().includes(q) ||
        p.companyName?.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  // Parse grouped variants cleanly without side effects
  const groupedVariants = useMemo(() => {
    if (!product?.option) return {};
    let options: any[] = [];
    if (typeof product.option === "string") {
      try {
        options = JSON.parse(product.option);
      } catch {
        options = [];
      }
    } else if (Array.isArray(product.option)) {
      options = product.option;
    }

    return options.reduce((acc: Record<string, any[]>, item: any) => {
      if (!item.category) return acc;
      if (!acc[item.category]) acc[item.category] = [];
      acc[item.category].push(item);
      return acc;
    }, {});
  }, [product?.option]);

  // Pre-populate default variants safely in useEffect
  useEffect(() => {
    const categories = Object.keys(groupedVariants);
    if (categories.length > 0 && Object.keys(selectedVariants).length === 0) {
      const initial: Record<string, string> = {};
      categories.forEach((cat) => {
        if (groupedVariants[cat]?.length > 0) {
          initial[cat] = groupedVariants[cat][0].name;
        }
      });
      setSelectedVariants(initial);
    }
  }, [groupedVariants, selectedVariants]);

  // Real-time calculated total
  const pricingSummary = useMemo(() => {
    const base = Number(product?.sellingPrice || product?.price || 0);
    let variantAddon = 0;

    if (checkoutType !== "CHOOSE_VARIANT") {
      Object.entries(selectedVariants).forEach(([cat, valName]) => {
        const match = groupedVariants[cat]?.find(
          (item: any) => item.name === valName
        );
        if (match?.extraPrice) {
          variantAddon += Number(match.extraPrice);
        }
      });
    }

    const unitTotal = base + variantAddon;
    const computedTotal = unitTotal * defaultQuantity;
    const finalTotal =
      checkoutType === "FIXED_CONFIGURATION" && customFixedPrice !== ""
        ? Number(customFixedPrice)
        : computedTotal;

    return { base, variantAddon, unitTotal, computedTotal, finalTotal };
  }, [
    product,
    checkoutType,
    selectedVariants,
    groupedVariants,
    defaultQuantity,
    customFixedPrice,
  ]);

  if (!isOpen || !product) return null;

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      let expiresAt: string | null = null;
      const now = new Date();
      if (expiryOption === "7_DAYS") {
        now.setDate(now.getDate() + 7);
        expiresAt = now.toISOString();
      } else if (expiryOption === "30_DAYS") {
        now.setDate(now.getDate() + 30);
        expiresAt = now.toISOString();
      }

      const maxUses =
        maxUsesOption === "ONE_TIME"
          ? 1
          : maxUsesOption === "CUSTOM"
            ? Math.max(1, Number(customMaxUses) || 1)
            : null;

      const payload = {
        companyId,
        productId: product.productId || product._id || product.id,
        marketplaceListingId: product._id || product.id,
        name: `Pay Link: ${product.name} (${defaultQuantity}x)`,
        title: product.name,
        image:
          product.image ||
          (Array.isArray(product.images) ? product.images[0] : null),
        basePrice: Number(product.sellingPrice || product.price || 0),
        currency: "KES",
        variantConfig:
          checkoutType === "CHOOSE_VARIANT" ? null : selectedVariants,
        defaultQuantity,
        allowQuantityChange: checkoutType === "CHOOSE_VARIANT",
        allowVariantChange: checkoutType === "CHOOSE_VARIANT",
        checkoutType,
        fixedPrice:
          checkoutType === "FIXED_CONFIGURATION" && customFixedPrice
            ? Number(customFixedPrice)
            : null,
        expiresAt,
        maxUses,
        source: "DIRECT_PAY_LINK",
      };

      const res = await fetch("/api/pay-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to create direct pay link.");
      }

      setGeneratedResult(data);
      if (onLinkCreated) onLinkCreated(data.link);
      toast.success("Direct Pay Link ready!");
    } catch (err: any) {
      console.error("[CreatePayLink Error]", err);
      toast.error(err.message || "Could not generate link.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopy = () => {
    if (generatedResult?.payUrl) {
      navigator.clipboard.writeText(generatedResult.payUrl);
      setCopied(true);
      toast.success("Link copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    if (!generatedResult?.payUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: product.name,
          text:
            generatedResult.shareText ||
            `Pay securely for ${product.name} (KES ${pricingSummary.finalTotal.toLocaleString()})`,
          url: generatedResult.payUrl,
        });
      } catch {
        // User cancelled share sheet
      }
    } else {
      handleCopy();
    }
  };

  const handleReset = () => {
    setGeneratedResult(null);
    setCopied(false);
  };

  const checkoutModes = [
    {
      id: "BUY_VARIANT" as const,
      icon: BoltIcon,
      title: "Preselected Variant",
      badge: "Fastest",
      desc: "Opens checkout with your chosen options ready to pay.",
    },
    {
      id: "CHOOSE_VARIANT" as const,
      icon: AdjustmentsHorizontalIcon,
      title: "Customer Chooses",
      badge: "Flexible",
      desc: "Buyer selects their size, color, or quantity before paying.",
    },
    {
      id: "FIXED_CONFIGURATION" as const,
      icon: LockClosedIcon,
      title: "Locked Bundle / Quote",
      badge: "Strict",
      desc: "Locks quantity, variants, and optional custom deal price.",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-zinc-950/60 dark:bg-black/75 backdrop-blur-xs transition-opacity"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-xl bg-white dark:bg-zinc-950 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100 flex flex-col max-h-[92dvh] sm:max-h-[88vh]">
        {/* Mobile Sheet Grabber */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-white dark:bg-zinc-950">
          <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>

        {/* Sticky Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-500/20 shrink-0">
              <BoltIcon className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-900 dark:text-white truncate">
                  Direct Pay Link
                </h2>
                <span className="hidden xs:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                  1-Tap Checkout
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                Instant M-Pesa & Card payment link
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-zinc-400 hover:text-zinc-700 dark:hover:text-white rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition shrink-0"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {generatedResult ? (
            /* ================= SUCCESS / SHARE VIEW ================= */
            <div className="space-y-6 py-2">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircleIcon className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-zinc-900 dark:text-white">
                  Pay Link Ready to Share
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
                  Anyone with this link lands straight on checkout with{" "}
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                    {product.name}
                  </span>{" "}
                  configured and ready.
                </p>
              </div>

              {/* Receipt Summary Card */}
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative w-11 h-11 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 overflow-hidden shrink-0">
                    {product.image ? (
                      <Image
                        src={product.image}
                        alt={product.name || "Product"}
                        fill
                        className="object-cover"
                        sizes="44px"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-400">
                        <ShoppingBagIcon className="w-5 h-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                      {product.name}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {defaultQuantity} {defaultQuantity === 1 ? "item" : "items"}
                      {checkoutType !== "CHOOSE_VARIANT" &&
                      Object.keys(selectedVariants).length > 0
                        ? ` • ${Object.values(selectedVariants).join(", ")}`
                        : " • Buyer picks options"}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                    Total
                  </span>
                  <span className="text-sm font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                    KES {pricingSummary.finalTotal.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Copyable URL Field */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Checkout URL
                </label>
                <div className="flex items-center gap-2 p-2 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus-within:border-emerald-500 transition">
                  <input
                    type="text"
                    readOnly
                    value={generatedResult.payUrl}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="bg-transparent text-xs text-zinc-800 dark:text-zinc-200 font-mono w-full px-2 outline-none select-all"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs transition shrink-0 ${
                      copied
                        ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-950"
                        : "bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950"
                    }`}
                  >
                    {copied ? (
                      <>
                        <CheckIcon className="w-4 h-4 stroke-[2.5]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <ClipboardDocumentIcon className="w-4 h-4" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Primary Share Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                <a
                  href={generatedResult.whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sm:col-span-3 flex items-center justify-center gap-2 py-3.5 px-4 bg-[#25D366] hover:bg-[#20bd5a] active:scale-[0.99] text-zinc-950 font-extrabold text-sm rounded-xl transition"
                >
                  <ChatBubbleLeftRightIcon className="w-5 h-5 stroke-[2.2]" />
                  <span>Send via WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="sm:col-span-2 flex items-center justify-center gap-2 py-3.5 px-4 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white font-bold text-sm rounded-xl transition"
                >
                  <ShareIcon className="w-4 h-4" />
                  <span>More Options</span>
                </button>
              </div>

              <div className="pt-2 border-t border-zinc-100 dark:border-zinc-900 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white transition"
                >
                  ← Configure another link
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            /* ================= CONFIGURATION FORM ================= */
            <form id="direct-pay-form" onSubmit={handleCreateLink} className="space-y-6">
              {/* 1. Target Product Selector */}
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Selected Product
                  </span>
                  {products.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setIsSelectingProduct(!isSelectingProduct)}
                      className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 flex items-center gap-1 transition"
                    >
                      <span>{isSelectingProduct ? "Done" : "Switch Product"}</span>
                      <ChevronUpDownIcon className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Product Card */}
                <div className="flex items-center gap-3 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-2.5 rounded-xl">
                  <div className="relative w-12 h-12 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden shrink-0">
                    {product.image ? (
                      <Image
                        src={product.image}
                        alt={product.name || "Product"}
                        fill
                        className="object-cover"
                        sizes="48px"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-400">
                        <ShoppingBagIcon className="w-5 h-5" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-zinc-900 dark:text-white text-sm truncate">
                      {product.name}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        KES{" "}
                        {Number(
                          product.sellingPrice || product.price || 0
                        ).toLocaleString()}
                      </span>
                      {product.companyName && (
                        <span className="text-[10px] font-medium bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 truncate">
                          {product.companyName}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Expandable Product Picker */}
                {isSelectingProduct && products.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="relative">
                      <MagnifyingGlassIcon className="absolute left-3 top-2.5 w-4 h-4 text-zinc-400" />
                      <input
                        type="text"
                        placeholder="Search catalog by name..."
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-9 pr-3 py-2 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 outline-none focus:border-emerald-500 transition"
                        autoFocus
                      />
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                      {filteredProducts.map((p: any) => {
                        const isSelected =
                          (p.id || p._id) === (product?.id || product?._id);
                        return (
                          <button
                            key={p.id || p._id}
                            type="button"
                            onClick={() => {
                              setSelectedProduct(p);
                              setSelectedVariants({});
                              setCustomFixedPrice("");
                              setIsSelectingProduct(false);
                            }}
                            className={`w-full text-left flex items-center gap-3 p-2 rounded-xl border transition ${
                              isSelected
                                ? "bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-500/40"
                                : "bg-transparent border-transparent hover:bg-white dark:hover:bg-zinc-950"
                            }`}
                          >
                            <div className="relative w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-900 overflow-hidden shrink-0 border border-zinc-200 dark:border-zinc-800">
                              {p.image ? (
                                <Image
                                  src={p.image}
                                  alt={p.name || "Product"}
                                  fill
                                  className="object-cover"
                                  sizes="36px"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-zinc-400 text-[10px]">
                                  IMG
                                </div>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                                {p.name}
                              </div>
                              <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                                KES{" "}
                                {Number(
                                  p.sellingPrice || p.price || 0
                                ).toLocaleString()}
                              </div>
                            </div>
                            {isSelected && (
                              <CheckCircleIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                      {filteredProducts.length === 0 && (
                        <p className="text-center py-4 text-xs text-zinc-400">
                          No matching products found.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Checkout Experience Mode */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                  1. Checkout Experience
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {checkoutModes.map((mode) => {
                    const Icon = mode.icon;
                    const active = checkoutType === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setCheckoutType(mode.id)}
                        className={`w-full text-left flex items-start gap-3 p-3.5 rounded-2xl border transition ${
                          active
                            ? "bg-emerald-50/50 dark:bg-emerald-500/10 border-emerald-500 dark:border-emerald-500/80"
                            : "bg-white dark:bg-zinc-900/40 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                        }`}
                      >
                        <div
                          className={`mt-0.5 p-2 rounded-xl border shrink-0 transition ${
                            active
                              ? "bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 border-transparent"
                              : "bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800"
                          }`}
                        >
                          <Icon className="w-4 h-4 stroke-[2]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-zinc-900 dark:text-white">
                              {mode.title}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                active
                                  ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                              }`}
                            >
                              {mode.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                            {mode.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Conditional Variant Picker */}
              {checkoutType !== "CHOOSE_VARIANT" &&
                Object.keys(groupedVariants).length > 0 && (
                  <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                        Preselected Variants
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Tap to switch
                      </span>
                    </div>
                    {Object.entries(groupedVariants).map(
                      ([category, items]: [string, any]) => (
                        <div key={category} className="space-y-1.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                            {category}
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {items.map((opt: any) => {
                              const isSel =
                                selectedVariants[category] === opt.name;
                              return (
                                <button
                                  key={opt.name}
                                  type="button"
                                  onClick={() =>
                                    setSelectedVariants((prev) => ({
                                      ...prev,
                                      [category]: opt.name,
                                    }))
                                  }
                                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition ${
                                    isSel
                                      ? "bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 border-emerald-600 dark:border-emerald-400"
                                      : "bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                                  }`}
                                >
                                  {opt.name}
                                  {opt.extraPrice
                                    ? ` (+KES ${Number(opt.extraPrice).toLocaleString()})`
                                    : ""}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}

              {/* Optional Custom Bundle Price for Fixed Configuration */}
              {checkoutType === "FIXED_CONFIGURATION" && (
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                      Custom Override Price (Optional)
                    </label>
                    <span className="text-[11px] text-zinc-500">
                      Standard: KES {pricingSummary.computedTotal.toLocaleString()}
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2.5 text-xs font-bold font-mono text-zinc-400">
                      KES
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={customFixedPrice}
                      onChange={(e) => setCustomFixedPrice(e.target.value)}
                      placeholder={String(pricingSummary.computedTotal)}
                      className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-12 pr-3 py-2 text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none focus:border-emerald-500 transition"
                    />
                  </div>
                </div>
              )}

              {/* 3. Quantity */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                  2. Default Quantity
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 5].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setDefaultQuantity(q)}
                      className={`py-2.5 text-xs font-bold rounded-xl border transition ${
                        defaultQuantity === q
                          ? "bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 border-emerald-600 dark:border-emerald-400"
                          : "bg-white dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                      }`}
                    >
                      {q}x
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={999}
                    aria-label="Custom quantity"
                    value={defaultQuantity}
                    onChange={(e) =>
                      setDefaultQuantity(Math.max(1, Number(e.target.value) || 1))
                    }
                    className="w-full text-center py-2 px-1 text-xs font-mono font-bold rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none focus:border-emerald-500 transition"
                  />
                </div>
              </div>

              {/* 4. Expiry & Usage Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                    <ClockIcon className="w-3.5 h-3.5" />
                    <span>3. Link Expiry</span>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "NEVER", label: "Never" },
                      { id: "7_DAYS", label: "7 Days" },
                      { id: "30_DAYS", label: "30 Days" },
                    ].map((exp) => (
                      <button
                        key={exp.id}
                        type="button"
                        onClick={() => setExpiryOption(exp.id as any)}
                        className={`py-2 text-xs font-bold rounded-xl border transition ${
                          expiryOption === exp.id
                            ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900 dark:border-zinc-100"
                            : "bg-white dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                        }`}
                      >
                        {exp.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                    <ShieldCheckIcon className="w-3.5 h-3.5" />
                    <span>4. Usage Limit</span>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "UNLIMITED", label: "Unlimited" },
                      { id: "ONE_TIME", label: "1x Only" },
                      { id: "CUSTOM", label: "Custom" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMaxUsesOption(opt.id as any)}
                        className={`py-2 text-xs font-bold rounded-xl border transition ${
                          maxUsesOption === opt.id
                            ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900 dark:border-zinc-100"
                            : "bg-white dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {maxUsesOption === "CUSTOM" && (
                <div>
                  <input
                    type="number"
                    min={1}
                    value={customMaxUses}
                    onChange={(e) => setCustomMaxUses(Number(e.target.value))}
                    placeholder="Maximum completed orders allowed"
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-900 dark:text-white outline-none focus:border-emerald-500 transition"
                  />
                </div>
              )}

              {/* Live Customer Flow Summary */}
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-3.5 flex items-start gap-3">
                <SparklesIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                    Buyer Flow Preview
                  </p>
                  <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Tap link →{" "}
                    {checkoutType === "CHOOSE_VARIANT"
                      ? "choose options"
                      : `review ${defaultQuantity}x item${defaultQuantity > 1 ? "s" : ""}`}{" "}
                    → pay via M-Pesa or Card.{" "}
                    <span className="font-mono text-zinc-700 dark:text-zinc-300">
                      (
                      {expiryOption === "NEVER"
                        ? "No expiry"
                        : expiryOption.replace("_", " ")}
                      ,{" "}
                      {maxUsesOption === "UNLIMITED"
                        ? "unlimited uses"
                        : maxUsesOption === "ONE_TIME"
                          ? "1 use"
                          : `${customMaxUses} uses`}
                      )
                    </span>
                  </p>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Sticky Footer CTA (Form View Only) */}
        {!generatedResult && (
          <div className="px-5 sm:px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shrink-0 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                Checkout Total
              </span>
              <span className="text-base sm:text-lg font-extrabold font-mono text-zinc-900 dark:text-white truncate block">
                KES {pricingSummary.finalTotal.toLocaleString()}
              </span>
            </div>

            <button
              type="submit"
              form="direct-pay-form"
              disabled={isSubmitting}
              className="flex-1 sm:flex-initial sm:min-w-[240px] py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.99] text-white dark:text-zinc-950 font-extrabold text-xs sm:text-sm tracking-wide transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <ArrowPathIcon className="w-4 h-4 animate-spin" />
                  <span>Creating Link...</span>
                </>
              ) : (
                <>
                  <BoltIcon className="w-4 h-4 stroke-[2.5]" />
                  <span>Generate Pay Link</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};