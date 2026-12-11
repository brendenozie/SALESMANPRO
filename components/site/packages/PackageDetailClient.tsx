"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStateContext } from "@/contexts/ContextProvider";
import {
  CheckIcon,
  XMarkIcon,
  ShoppingCartIcon,
  CalendarIcon,
  ClockIcon,
  ShieldCheckIcon,
  SparklesIcon,
  CubeIcon,
  PlusIcon,
  MinusIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  BoltIcon,
} from "@heroicons/react/24/outline";

export default function PackageDetailClient({
  slug,
  pkg,
  store,
}: {
  slug: string;
  pkg: any;
  store: { id: string; name: string; slug: string; currency: string };
}) {
  const router = useRouter();
  const { addToCart } = useStateContext();

  const defaultTier = useMemo(() => {
    if (!Array.isArray(pkg.tiers) || pkg.tiers.length === 0) return null;
    return pkg.tiers.find((t: any) => t.isPopular) || pkg.tiers[0];
  }, [pkg.tiers]);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedTierId, setSelectedTierId] = useState<string | null>(
    defaultTier?.id ?? null
  );
  const [quantity, setQuantity] = useState(1);
  const [addonQtyMap, setAddonQtyMap] = useState<Record<string, number>>({});
  const [bookingDate, setBookingDate] = useState("");
  const [timeSlot, setTimeSlot] = useState("10:00");
  const [adding, setAdding] = useState(false);
  const [addedSuccess, setAddedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const images: string[] = Array.isArray(pkg.images) ? pkg.images : [];
  const currentImage = images[activeImageIdx] || images[0] || null;

  const activeTier = useMemo(
    () => (pkg.tiers || []).find((t: any) => t.id === selectedTierId) || null,
    [pkg.tiers, selectedTierId]
  );

  const unitBasePrice = Number(activeTier ? activeTier.price : pkg.basePrice || 0);
  const compareAt = Number(
    activeTier?.compareAtPrice ?? pkg.compareAtPrice ?? 0
  );
  const savings = compareAt > unitBasePrice ? compareAt - unitBasePrice : 0;

  const selectedAddons = useMemo(() => {
    return (pkg.addons || [])
      .filter((a: any) => (addonQtyMap[a.id] || 0) > 0)
      .map((a: any) => ({
        addonId: a.id,
        title: a.title,
        price: Number(a.price || 0),
        quantity: addonQtyMap[a.id],
      }));
  }, [pkg.addons, addonQtyMap]);

  const addonsTotal = selectedAddons.reduce(
    (sum: number, a: any) => sum + a.price * a.quantity,
    0
  );
  const effectiveUnitPrice = Number((unitBasePrice + addonsTotal).toFixed(2));
  const lineTotal = Number((effectiveUnitPrice * quantity).toFixed(2));

  const currency = pkg.currency || store.currency || "KES";
  const typeLabel = String(pkg.packageType || "PACKAGE").replace(/_/g, " ");
  const maxQty = pkg.maxQuantityPerOrder || 10;

  const handleAddToCart = async (goToCheckout = false) => {
    setError(null);
    setAddedSuccess(false);

    if (pkg.bookingRequired && !bookingDate) {
      setError("Please select your preferred booking date first.");
      return;
    }

    setAdding(true);
    try {
      const res = await fetch(`/api/site/${slug}/packages/price`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storePackageId: pkg.id,
          quantity,
          tierId: selectedTierId,
          selectedAddons: selectedAddons.map((a: any) => ({
            addonId: a.addonId,
            quantity: a.quantity,
          })),
          bookingDate: bookingDate || null,
          timeSlot: bookingDate ? timeSlot : null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not validate package availability");
      }

      const quote = json.data;
      addToCart({
        id: quote.marketplaceListingId || pkg.id,
        marketplaceListingId: quote.marketplaceListingId || pkg.id,
        companyId: store.id,
        storeSlug: slug,
        itemType: "PACKAGE",
        storePackageId: pkg.id,
        packageType: pkg.packageType,
        name: activeTier ? `${pkg.name} — ${activeTier.name}` : pkg.name,
        title: activeTier ? `${pkg.name} — ${activeTier.name}` : pkg.name,
        images: pkg.images || [],
        finalPrice: quote.unitPrice,
        sellingPrice: quote.unitPrice,
        quantity,
        tierId: selectedTierId,
        tierName: activeTier?.name || null,
        selectedAddons,
        components: quote.snapshot?.components || [],
        fulfillmentType: pkg.fulfillmentType,
        bookingDate: bookingDate || null,
        timeSlot: bookingDate ? timeSlot : null,
      });

      if (goToCheckout) {
        router.push(`/site/${slug}/ecommerce/checkout`);
      } else {
        setAddedSuccess(true);
        setTimeout(() => setAddedSuccess(false), 2500);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to add package to cart");
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 pb-28 lg:pb-14 pt-6 sm:pt-8 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-6xl mx-auto space-y-6 sm:space-y-8">
        {/* Top Breadcrumb */}
        <div className="flex items-center justify-between gap-4">
          <Link
            href={`/site/${slug}/packages`}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white transition"
          >
            <ArrowLeftIcon className="w-4 h-4 stroke-[2.2]" />
            <span>All {store.name} Packages</span>
          </Link>

          <span className="text-xs font-mono font-bold text-zinc-400 dark:text-zinc-500 uppercase">
            {typeLabel}
          </span>
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* LEFT COLUMN: Media, Overview, Entitlements & Terms */}
          <div className="lg:col-span-7 space-y-6">
            {/* Hero Media Frame */}
            <div className="space-y-2.5">
              <div className="aspect-[16/10] rounded-3xl overflow-hidden bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center relative">
                {currentImage ? (
                  <img
                    src={currentImage}
                    alt={pkg.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-indigo-50/70 dark:bg-indigo-500/5 text-indigo-600 dark:text-indigo-400 p-8 text-center">
                    <CubeIcon className="w-14 h-14 mb-2.5 stroke-[1.6]" />
                    <p className="text-xs uppercase tracking-widest font-extrabold">
                      {typeLabel}
                    </p>
                  </div>
                )}

                {savings > 0 && (
                  <span className="absolute top-3.5 left-3.5 px-3 py-1 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 text-xs font-extrabold font-mono">
                    Save {currency} {(savings * quantity).toLocaleString()}
                  </span>
                )}
              </div>

              {images.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {images.map((imgUrl, idx) => (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => setActiveImageIdx(idx)}
                      className={`relative w-16 h-12 rounded-xl overflow-hidden border-2 shrink-0 transition cursor-pointer ${activeImageIdx === idx
                          ? "border-indigo-600 dark:border-indigo-400"
                          : "border-zinc-200 dark:border-zinc-800 opacity-70 hover:opacity-100"
                        }`}
                    >
                      <img
                        src={imgUrl}
                        alt={`${pkg.name} view ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Title & Description */}
            <div className="bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3">
              <div className="flex items-center flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/25">
                  <SparklesIcon className="w-3.5 h-3.5" />
                  <span>{typeLabel}</span>
                </span>
                {pkg.durationLabel && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                    <ClockIcon className="w-3.5 h-3.5 text-zinc-500" />
                    <span>{pkg.durationLabel}</span>
                  </span>
                )}
                {pkg.validityDays && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                    <CalendarIcon className="w-3.5 h-3.5 text-zinc-500" />
                    <span>Valid {pkg.validityDays} days</span>
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                {pkg.name}
              </h1>

              {(pkg.description || pkg.shortDescription) && (
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {pkg.description || pkg.shortDescription}
                </p>
              )}
            </div>

            {/* What's Inside (Components) */}
            {Array.isArray(pkg.components) && pkg.components.length > 0 && (
              <div className="bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                    What&apos;s Included
                  </h2>
                  <span className="text-xs font-mono font-bold text-zinc-400 dark:text-zinc-500">
                    {pkg.components.length}{" "}
                    {pkg.components.length === 1 ? "item" : "items"}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {pkg.components.map((comp: any, idx: number) => (
                    <div
                      key={comp.id || idx}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-6 h-6 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                          <CheckIcon className="w-3.5 h-3.5 stroke-[2.5]" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-white">
                            {comp.title}
                          </p>
                          {comp.description && (
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {comp.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-mono font-extrabold px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/25 shrink-0">
                        {comp.quantity}x
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Inclusions & Exclusions */}
            {(pkg.inclusions?.length > 0 || pkg.exclusions?.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {pkg.inclusions?.length > 0 && (
                  <div className="bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-5">
                    <h3 className="font-extrabold text-xs uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-3">
                      Inclusions
                    </h3>
                    <ul className="space-y-2 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
                      {pkg.inclusions.map((inc: string, idx: number) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0 stroke-[2.2]" />
                          <span>{inc}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {pkg.exclusions?.length > 0 && (
                  <div className="bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-5">
                    <h3 className="font-extrabold text-xs uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-3">
                      Exclusions
                    </h3>
                    <ul className="space-y-2 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
                      {pkg.exclusions.map((exc: string, idx: number) => (
                        <li key={idx} className="flex items-start gap-2">
                          <XMarkIcon className="w-4 h-4 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0 stroke-[2.2]" />
                          <span>{exc}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Terms & Cancellation Policy */}
            {(pkg.terms || pkg.cancellationPolicy) && (
              <div className="bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-2.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {pkg.terms && (
                  <p>
                    <strong className="text-zinc-900 dark:text-zinc-200">
                      Terms &amp; Conditions:
                    </strong>{" "}
                    {pkg.terms}
                  </p>
                )}
                {pkg.cancellationPolicy && (
                  <p>
                    <strong className="text-zinc-900 dark:text-zinc-200">
                      Cancellation Policy:
                    </strong>{" "}
                    {pkg.cancellationPolicy}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Sticky Configurator Card */}
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-6 bg-white dark:bg-zinc-900/80 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-6">
              {/* Price Header */}
              <div className="pb-4 border-b border-zinc-100 dark:border-zinc-800">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block">
                  Total Package Price
                </span>
                <div className="flex items-baseline gap-2.5 mt-1 flex-wrap">
                  <span className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white">
                    {currency} {lineTotal.toLocaleString()}
                  </span>
                  {compareAt > unitBasePrice && (
                    <span className="text-sm font-mono line-through text-zinc-400 dark:text-zinc-500">
                      {currency} {(compareAt * quantity).toLocaleString()}
                    </span>
                  )}
                </div>
                {(selectedAddons.length > 0 || quantity > 1) && (
                  <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-1">
                    {currency} {effectiveUnitPrice.toLocaleString()} / pkg ×{" "}
                    {quantity}
                  </p>
                )}
              </div>

              {/* Tier Selector */}
              {Array.isArray(pkg.tiers) && pkg.tiers.length > 0 && (
                <div className="space-y-2.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Select Package Tier
                  </label>
                  <div className="space-y-2">
                    {pkg.tiers.map((tier: any) => {
                      const active = selectedTierId === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setSelectedTierId(tier.id)}
                          className={`w-full text-left p-3.5 sm:p-4 rounded-2xl border transition cursor-pointer ${active
                              ? "border-indigo-600 dark:border-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/10"
                              : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50 hover:border-zinc-300 dark:hover:border-zinc-700"
                            }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${active
                                    ? "border-indigo-600 dark:border-indigo-400 bg-indigo-600 dark:bg-indigo-500"
                                    : "border-zinc-300 dark:border-zinc-700"
                                  }`}
                              >
                                {active && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-white dark:bg-zinc-950" />
                                )}
                              </span>
                              <span className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-white truncate">
                                {tier.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {tier.badge && (
                                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-indigo-600 dark:bg-indigo-500 text-white dark:text-zinc-950">
                                  {tier.badge}
                                </span>
                              )}
                              <span className="font-mono font-extrabold text-xs sm:text-sm text-indigo-600 dark:text-indigo-400">
                                {currency} {Number(tier.price).toLocaleString()}
                              </span>
                            </div>
                          </div>

                          {tier.description && (
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 pl-6 leading-relaxed">
                              {tier.description}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Optional Add-ons */}
              {Array.isArray(pkg.addons) && pkg.addons.length > 0 && (
                <div className="space-y-2.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Optional Add-ons
                  </label>
                  <div className="space-y-2">
                    {pkg.addons.map((addon: any) => {
                      const qty = addonQtyMap[addon.id] || 0;
                      const maxAddon = addon.maxQuantity || 5;
                      return (
                        <div
                          key={addon.id}
                          className={`flex items-center justify-between gap-3 p-3 rounded-2xl border transition ${qty > 0
                              ? "border-indigo-300 dark:border-indigo-500/40 bg-indigo-50/40 dark:bg-indigo-500/5"
                              : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50"
                            }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white truncate">
                              {addon.title}
                            </p>
                            <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                              +{currency} {Number(addon.price).toLocaleString()}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setAddonQtyMap({
                                  ...addonQtyMap,
                                  [addon.id]: Math.max(0, qty - 1),
                                })
                              }
                              disabled={qty === 0}
                              aria-label={`Remove ${addon.title}`}
                              className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 disabled:opacity-40 cursor-pointer"
                            >
                              <MinusIcon className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center text-xs font-mono font-bold tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setAddonQtyMap({
                                  ...addonQtyMap,
                                  [addon.id]: Math.min(maxAddon, qty + 1),
                                })
                              }
                              disabled={qty >= maxAddon}
                              aria-label={`Add ${addon.title}`}
                              className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 disabled:opacity-40 cursor-pointer"
                            >
                              <PlusIcon className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Booking Date & Time if required */}
              {pkg.bookingRequired && (
                <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                    First Session Schedule *
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
                        Date
                      </label>
                      <input
                        type="date"
                        value={bookingDate}
                        onChange={(e) => setBookingDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs sm:text-sm text-zinc-900 dark:text-white outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
                        Time Slot
                      </label>
                      <input
                        type="time"
                        value={timeSlot}
                        onChange={(e) => setTimeSlot(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs sm:text-sm text-zinc-900 dark:text-white outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Quantity Stepper */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-200">
                  Quantity
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={quantity <= 1}
                    aria-label="Decrease package quantity"
                    className="p-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 disabled:opacity-40 cursor-pointer"
                  >
                    <MinusIcon className="w-4 h-4" />
                  </button>
                  <span className="w-9 text-center font-mono font-extrabold text-sm tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.min(maxQty, quantity + 1))}
                    disabled={quantity >= maxQty}
                    aria-label="Increase package quantity"
                    className="p-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 disabled:opacity-40 cursor-pointer"
                  >
                    <PlusIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Error or Added Feedback */}
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                  {error}
                </div>
              )}

              {addedSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                  <CheckCircleIcon className="w-4 h-4 shrink-0" />
                  <span>Package added to your cart.</span>
                </div>
              )}

              {/* Primary CTAs */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={adding}
                  onClick={() => handleAddToCart(true)}
                  className="w-full py-3.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 active:scale-[0.99] text-white dark:text-zinc-950 font-extrabold text-xs sm:text-sm transition disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <BoltIcon className="w-4 h-4 stroke-[2.4]" />
                  <span>
                    {adding ? "Validating Availability..." : "Proceed to Checkout"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={adding}
                  onClick={() => handleAddToCart(false)}
                  className="w-full py-3 px-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-950 dark:hover:bg-zinc-800 text-zinc-900 dark:text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
                >
                  <ShoppingCartIcon className="w-4 h-4" />
                  <span>Add Package to Cart</span>
                </button>
              </div>

              {/* Trust Footer */}
              <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 justify-center pt-1 text-center">
                <ShieldCheckIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  Verified live pricing &amp; instant entitlement activation on payment
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Checkout Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xs border-t border-zinc-200 dark:border-zinc-800 px-4 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
            Total ({quantity}x)
          </span>
          <span className="text-base font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white truncate block">
            {currency} {lineTotal.toLocaleString()}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={adding}
            onClick={() => handleAddToCart(false)}
            aria-label="Add to cart"
            className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white disabled:opacity-50 cursor-pointer"
          >
            <ShoppingCartIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={adding}
            onClick={() => handleAddToCart(true)}
            className="px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 text-white dark:text-zinc-950 font-extrabold text-xs disabled:opacity-50 cursor-pointer"
          >
            {adding ? "Checking..." : "Checkout"}
          </button>
        </div>
      </div>
    </div>
  );
}