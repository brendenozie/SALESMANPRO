"use client";

import React, { useEffect, useState } from "react";
import {
  TicketIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";

export interface CheckoutPackageGuardProps {
  slug: string;
  cart: any[];
  onRemoveItem?: (itemId: string) => void;
}

/**
 * Batch-checks cart items against the logged-in customer's active packages in a single request.
 * Warns the customer so they never pay twice and offers 1-click free package claim + cart removal.
 */
export default function CheckoutPackageGuard({
  slug,
  cart,
  onRemoveItem,
}: CheckoutPackageGuardProps) {
  const [matches, setMatches] = useState<Record<string, any>>({});
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimedNotice, setClaimedNotice] = useState<string | null>(null);

  const nonPackageItems = (cart || []).filter(
    (i) => i && i.itemType !== "PACKAGE" && !i.storePackageId,
  );
  const itemKey = nonPackageItems.map((i) => `${i.id}:${i.quantity}`).join("|");

  useEffect(() => {
    if (!slug || nonPackageItems.length === 0) {
      setMatches({});
      return;
    }

    let cancelled = false;
    fetch(`/api/site/${encodeURIComponent(slug)}/me/packages/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: nonPackageItems.map((i) => ({
          id: i.id,
          marketplaceListingId: i.marketplaceListingId || i.id,
          productId: i.productId || null,
          name: i.name || i.title || null,
        })),
      }),
    })
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json?.success && json?.matches) {
          setMatches(json.matches);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [slug, itemKey]);

  const coveredEntries = nonPackageItems
    .filter((item) => Boolean(matches[item.id]))
    .map((item) => ({ item, match: matches[item.id] }));

  if (coveredEntries.length === 0 && !claimedNotice) return null;

  const handleClaimAndRemove = async (item: any, match: any) => {
    setClaimingId(item.id);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/packages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerPackageId: match.customerPackageId,
          entitlementId: match.entitlementId,
          claimType: "PRODUCT_CLAIM",
          quantity: 1,
          notes: `Claimed from checkout guard for ${item.name || item.title}`,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (onRemoveItem) onRemoveItem(item.id);
        setClaimedNotice(
          `Claimed "${item.name || item.title}" using package ${match.voucherCode} (Free) and removed it from paid checkout.`,
        );
      }
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="mb-6 space-y-3">
      {claimedNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm font-medium flex items-center gap-2">
          <CheckCircleIcon className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{claimedNotice}</span>
        </div>
      )}

      {coveredEntries.length > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border-2 border-amber-400/50 space-y-3">
          <div className="flex items-start gap-2.5">
            <ExclamationTriangleIcon className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                Wait — you already have an active package covering {coveredEntries.length} item(s) in your cart!
              </h3>
              <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                Claim them directly from your package balance at <strong>KES 0</strong> instead of paying again.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {coveredEntries.map(({ item, match }) => (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-800/60"
              >
                <div className="flex items-center gap-2.5">
                  <TicketIcon className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {item.name || item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Covered by <strong>{match.packageName}</strong> ({match.voucherCode}) •{" "}
                      {match.remainingUnits} remaining
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {match.componentType === "SERVICE" ? (
                    <a
                      href={`/site/${slug}/my-packages`}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
                    >
                      Book Free via Package
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={claimingId === item.id}
                      onClick={() => handleClaimAndRemove(item, match)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50"
                    >
                      {claimingId === item.id ? "Claiming..." : "Claim Free & Remove from Cart"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
