"use client";

import { useEffect, useState } from "react";
import { useStoreContext } from "@/contexts/StoreContext";
import { isExtraGroup } from "@/lib/restaurant/dishOptions";

export type MealMode = "DELIVERY" | "TAKEAWAY" | "DINE_IN";
export interface RestaurantInfo {
  companyId: string;
  currency: string;
  open: boolean;
  reason: string | null;
  modes: MealMode[];
  openingHours: Array<{ day: string; open: string; close: string } | null> | null;
  deliveryZones: Array<{ name: string; fee: number }>;
  payLater: boolean;
  minDeliveryOrder: number;
  prepMinutes: number | null;
  expressDelivery: boolean;
  pickupInstructions: string | null;
  address: string | null;
  contactPhone: string | null;
}

/** The restaurant's live ordering rules. Null while loading or when they cannot be read. */
export function useRestaurantInfo(): RestaurantInfo | null {
  const { storeFormData } = useStoreContext() || ({} as any);
  const slug = storeFormData?.slug;
  const [info, setInfo] = useState<RestaurantInfo | null>(null);
  useEffect(() => {
    if (!slug) return;
    let live = true;
    fetch(`/api/shop/restaurant/info?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => live && j?.success && setInfo(j.data))
      .catch(() => null);
    return () => {
      live = false;
    };
  }, [slug]);
  return info;
}

export const money = (n: number | null | undefined, currency = "KES") => `${currency} ${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

/** A cart line's choices in the form the order API takes. */
export function lineOptions(item: any): Array<{ category: string; name: string }> {
  return readOptions(item).flatMap((o) => splitExtras(o.category, o.name).map((name) => ({ category: o.category, name })));
}
function readOptions(item: any): Array<{ category: string; name: string }> {
  const raw = item.selectedOptions ?? item.selectedOption;
  if (Array.isArray(raw)) return raw.filter((o) => o?.category && o?.name).map((o) => ({ category: String(o.category), name: String(o.name) }));
  if (raw?.name) return [{ category: String(raw.category || "Option"), name: String(raw.name) }];
  if (raw && typeof raw === "object") return Object.entries(raw).filter(([c, n]) => c && n).map(([category, name]) => ({ category, name: String(name) }));
  return [];
}

const JOIN = " + "; // The cart keeps one value per group, so several extras are kept as one line.
export const splitExtras = (category: string, value?: string | null): string[] => (!value ? [] : isExtraGroup(category) ? value.split(JOIN) : [value]);
export function toggleChoice(chosen: Record<string, string>, category: string, name: string): Record<string, string> {
  if (!isExtraGroup(category)) return { ...chosen, [category]: name };
  const now = splitExtras(category, chosen[category]);
  const next = now.includes(name) ? now.filter((n) => n !== name) : [...now, name].sort();
  const { [category]: _old, ...rest } = chosen;
  return next.length ? { ...rest, [category]: next.join(JOIN) } : rest;
}
/** What the choices add to the price. */
export const choicesPrice = (options: any[], chosen: Record<string, string>) =>
  Object.entries(chosen).reduce((sum, [c, v]) => sum + splitExtras(c, v).reduce((s, n) => s + (Number(options.find((o) => (o.category || "Option") === c && o.name === n)?.extraPrice) || 0), 0), 0);

export { isExtraGroup };

const NO_IMAGE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><rect width="160" height="100" fill="#e4e4e7"/><circle cx="80" cy="50" r="24" fill="none" stroke="#a1a1aa" stroke-width="3"/><circle cx="80" cy="50" r="14" fill="none" stroke="#a1a1aa" stroke-width="2"/></svg>')}`;
export { NO_IMAGE };

export const imageOf = (item: any): string | null => {
  const first = item?.thumbnailUrl || item?.images?.[0];
  return (typeof first === "string" ? first : first?.url) || null;
};
