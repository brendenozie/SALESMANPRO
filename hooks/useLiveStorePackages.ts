"use client";

import { useEffect, useState } from "react";

export interface LiveStorePackageCard {
  id: string;
  slug: string;
  name: string;
  price: number;
  monthlyPrice: number;
  compareAtPrice: number | null;
  currency: string;
  description: string;
  features: string[];
  isFeatured: boolean;
  frequency: "Monthly" | "Yearly" | "One-time";
  durationLabel: string | null;
  badge: string;
  buttonText: string;
  isUnifiedPackage: true;
}

export function useLiveStorePackages(slugProp?: string, defaultCurrency = "KES") {
  const [livePackages, setLivePackages] = useState<LiveStorePackageCard[]>([]);
  const [storeCurrency, setStoreCurrency] = useState<string>(defaultCurrency);
  const [resolvedSlug, setResolvedSlug] = useState<string>(slugProp || "");
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    let activeSlug = slugProp || "";
    if (!activeSlug && typeof window !== "undefined") {
      const m = window.location.pathname.match(/\/site\/([^/]+)/);
      activeSlug = m?.[1] || "";
    }
    if (activeSlug) setResolvedSlug(activeSlug);
    if (!activeSlug) return;

    let cancelled = false;
    setLoading(true);
    fetch(`/api/site/${encodeURIComponent(activeSlug)}/packages`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        const curr = json?.store?.currency || defaultCurrency;
        setStoreCurrency(curr);
        if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
          const mapped: LiveStorePackageCard[] = json.data.map((pkg: any) => {
            const minPrice =
              pkg.packageType === "TIERED_PACKAGE" && Array.isArray(pkg.tiers) && pkg.tiers.length > 0
                ? Math.min(...pkg.tiers.map((t: any) => Number(t.price) || 0))
                : Number(pkg.basePrice) || 0;
            const compLines = Array.isArray(pkg.components)
              ? pkg.components.map((c: any) => `${c.quantity > 1 ? `${c.quantity}x ` : ""}${c.title}`)
              : [];
            const incLines = Array.isArray(pkg.inclusions) ? pkg.inclusions : [];
            const freq: "Monthly" | "Yearly" | "One-time" =
              pkg.subscriptionInterval === "YEARLY"
                ? "Yearly"
                : pkg.subscriptionInterval === "MONTHLY"
                  ? "Monthly"
                  : "One-time";

            return {
              id: pkg.id,
              slug: pkg.slug || pkg.id,
              name: pkg.name,
              price: minPrice,
              monthlyPrice: minPrice,
              compareAtPrice: pkg.compareAtPrice ? Number(pkg.compareAtPrice) : null,
              currency: pkg.currency || curr,
              description: pkg.shortDescription || pkg.description || "",
              features: compLines.length > 0 ? compLines : incLines,
              isFeatured: Boolean(pkg.isFeatured),
              frequency: freq,
              durationLabel:
                pkg.durationLabel || (pkg.validityDays ? `Valid ${pkg.validityDays} days` : null),
              badge: pkg.isFeatured ? "Popular" : (pkg.packageType || "PACKAGE").replace(/_/g, " "),
              buttonText: "Configure & Get Started",
              isUnifiedPackage: true,
            };
          });
          setLivePackages(mapped);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slugProp, defaultCurrency]);

  return { livePackages, storeCurrency, resolvedSlug, loading };
}
