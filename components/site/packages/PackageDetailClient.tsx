"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useStateContext } from "@/contexts/ContextProvider";
import {
  CheckIcon as Check,
  XMarkIcon as X,
  ShoppingCartIcon as ShoppingCart,
  CalendarIcon as Calendar,
  ClockIcon as Clock,
  ShieldCheckIcon as ShieldCheck,
  SparklesIcon as Sparkles,
  CubeIcon as PackageIcon,
  PlusIcon as Plus,
  MinusIcon as Minus,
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

  const [selectedTierId, setSelectedTierId] = useState<string | null>(defaultTier?.id ?? null);
  const [quantity, setQuantity] = useState(1);
  const [addonQtyMap, setAddonQtyMap] = useState<Record<string, number>>({});
  const [bookingDate, setBookingDate] = useState("");
  const [timeSlot, setTimeSlot] = useState("10:00");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeTier = useMemo(
    () => (pkg.tiers || []).find((t: any) => t.id === selectedTierId) || null,
    [pkg.tiers, selectedTierId],
  );

  const unitBasePrice = activeTier ? activeTier.price : pkg.basePrice;
  const compareAt = activeTier?.compareAtPrice ?? pkg.compareAtPrice;
  const savings = compareAt && compareAt > unitBasePrice ? compareAt - unitBasePrice : 0;

  const selectedAddons = useMemo(() => {
    return (pkg.addons || [])
      .filter((a: any) => (addonQtyMap[a.id] || 0) > 0)
      .map((a: any) => ({
        addonId: a.id,
        title: a.title,
        price: a.price,
        quantity: addonQtyMap[a.id],
      }));
  }, [pkg.addons, addonQtyMap]);

  const addonsTotal = selectedAddons.reduce((sum: number, a: any) => sum + a.price * a.quantity, 0);
  const effectiveUnitPrice = Number((unitBasePrice + addonsTotal).toFixed(2));
  const lineTotal = Number((effectiveUnitPrice * quantity).toFixed(2));

  const currency = pkg.currency || store.currency || "KES";

  const handleAddToCart = async (goToCheckout = false) => {
    setError(null);
    if (pkg.bookingRequired && !bookingDate) {
      setError("Please select your preferred booking date.");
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
          selectedAddons: selectedAddons.map((a: any) => ({ addonId: a.addonId, quantity: a.quantity })),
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
      }
    } catch (err: any) {
      setError(err?.message || "Failed to add package to cart");
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4 md:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Hero */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Media & Overview */}
          <div className="lg:col-span-7 space-y-6">
            <div className="aspect-[16/10] rounded-3xl overflow-hidden bg-gradient-to-br from-indigo-600 via-purple-600 to-slate-900 flex items-center justify-center relative shadow-lg">
              {pkg.images?.[0] ? (
                <img src={pkg.images[0]} alt={pkg.name} className="w-full h-full object-cover" />
              ) : (
                <div className="text-center text-white/90 p-8">
                  <PackageIcon className="w-16 h-16 mx-auto mb-3 opacity-80" />
                  <p className="text-sm uppercase tracking-widest font-semibold opacity-80">
                    {pkg.packageType.replace(/_/g, " ")}
                  </p>
                </div>
              )}
              {savings > 0 && (
                <span className="absolute top-4 left-4 px-3 py-1 rounded-full bg-emerald-500 text-white text-xs font-bold shadow">
                  Save {currency} {savings.toLocaleString()}
                </span>
              )}
            </div>

            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                <Sparkles className="w-3.5 h-3.5" />
                {pkg.packageType.replace(/_/g, " ")}
              </span>
              <h1 className="text-3xl md:text-4xl font-extrabold mt-3 tracking-tight">{pkg.name}</h1>
              <p className="text-slate-600 dark:text-slate-400 mt-3 leading-relaxed">
                {pkg.description || pkg.shortDescription}
              </p>
            </div>

            {/* What's Inside (Components) */}
            {Array.isArray(pkg.components) && pkg.components.length > 0 && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                <h2 className="text-lg font-bold mb-4">What&apos;s Included in This Package</h2>
                <div className="space-y-3">
                  {pkg.components.map((comp: any) => (
                    <div
                      key={comp.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                    >
                      <div className="flex items-center gap-3">
                        <Check className="w-5 h-5 text-emerald-500 shrink-0" />
                        <div>
                          <p className="font-semibold text-sm">{comp.title}</p>
                          {comp.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">{comp.description}</p>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                        {comp.quantity}x
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Inclusions & Exclusions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pkg.inclusions?.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
                  <h3 className="font-bold text-sm uppercase tracking-wide text-emerald-600 mb-3">Inclusions</h3>
                  <ul className="space-y-2 text-sm">
                    {pkg.inclusions.map((inc: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                        <span>{inc}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {pkg.exclusions?.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
                  <h3 className="font-bold text-sm uppercase tracking-wide text-rose-600 mb-3">Exclusions</h3>
                  <ul className="space-y-2 text-sm">
                    {pkg.exclusions.map((exc: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2">
                        <X className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                        <span>{exc}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Terms & Validity */}
            {(pkg.terms || pkg.cancellationPolicy || pkg.validityDays || pkg.durationLabel) && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-2 text-sm text-slate-600 dark:text-slate-400">
                <div className="flex flex-wrap gap-4 font-medium text-slate-800 dark:text-slate-200">
                  {pkg.durationLabel && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-indigo-500" /> Duration: {pkg.durationLabel}
                    </span>
                  )}
                  {pkg.validityDays && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-indigo-500" /> Valid for {pkg.validityDays} days after activation
                    </span>
                  )}
                </div>
                {pkg.terms && <p><strong>Terms:</strong> {pkg.terms}</p>}
                {pkg.cancellationPolicy && <p><strong>Cancellation Policy:</strong> {pkg.cancellationPolicy}</p>}
              </div>
            )}
          </div>

          {/* Right Configurator Card */}
          <div className="lg:col-span-5">
            <div className="sticky top-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Package Price</p>
                <div className="flex items-baseline gap-3 mt-1">
                  <span className="text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">
                    {currency} {lineTotal.toLocaleString()}
                  </span>
                  {compareAt && compareAt > unitBasePrice && (
                    <span className="text-base line-through text-slate-400">
                      {currency} {(compareAt * quantity).toLocaleString()}
                    </span>
                  )}
                </div>
              </div>

              {/* Tier Selector */}
              {Array.isArray(pkg.tiers) && pkg.tiers.length > 0 && (
                <div className="space-y-2.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Compare &amp; Select Tier
                  </label>
                  <div className="space-y-2">
                    {pkg.tiers.map((tier: any) => {
                      const active = selectedTierId === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setSelectedTierId(tier.id)}
                          className={`w-full text-left p-4 rounded-2xl border-2 transition ${
                            active
                              ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40"
                              : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold">{tier.name}</span>
                            <div className="flex items-center gap-2">
                              {tier.badge && (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                                  {tier.badge}
                                </span>
                              )}
                              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                {currency} {Number(tier.price).toLocaleString()}
                              </span>
                            </div>
                          </div>
                          {tier.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{tier.description}</p>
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
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">Optional Add-ons</label>
                  <div className="space-y-2">
                    {pkg.addons.map((addon: any) => {
                      const qty = addonQtyMap[addon.id] || 0;
                      return (
                        <div
                          key={addon.id}
                          className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                        >
                          <div>
                            <p className="text-sm font-semibold">{addon.title}</p>
                            <p className="text-xs text-slate-500">+{currency} {Number(addon.price).toLocaleString()}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setAddonQtyMap({ ...addonQtyMap, [addon.id]: Math.max(0, qty - 1) })}
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center text-sm font-bold">{qty}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setAddonQtyMap({
                                  ...addonQtyMap,
                                  [addon.id]: Math.min(addon.maxQuantity || 5, qty + 1),
                                })
                              }
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Booking Date if required */}
              {pkg.bookingRequired && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold uppercase text-slate-500">Preferred Date</label>
                    <input
                      type="date"
                      value={bookingDate}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-slate-500">Time Slot</label>
                    <input
                      type="time"
                      value={timeSlot}
                      onChange={(e) => setTimeSlot(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                </div>
              )}

              {/* Quantity */}
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Quantity</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-8 text-center font-bold">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.min(pkg.maxQuantityPerOrder || 10, quantity + 1))}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {error}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={adding}
                  onClick={() => handleAddToCart(true)}
                  className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-lg shadow-indigo-600/20 transition disabled:opacity-50"
                >
                  {adding ? "Validating Availability..." : "Proceed to Checkout"}
                </button>
                <button
                  type="button"
                  disabled={adding}
                  onClick={() => handleAddToCart(false)}
                  className="w-full py-3 rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-sm inline-flex items-center justify-center gap-2 transition"
                >
                  <ShoppingCart className="w-4 h-4" />
                  Add Package to Cart
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500 justify-center pt-1">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                Verified server pricing &amp; instant entitlement activation on payment
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
