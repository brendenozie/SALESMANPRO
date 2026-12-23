/**
 * lib/restaurant/dishOptions.ts
 *
 * A dish's options come in two kinds. "Size: Large" is a choice the customer must make once. Add-ons, extras,
 * toppings and sides are optional and may be combined. The menu, the register and server pricing all ask here.
 */
import { resolveVariantSelection } from "@/lib/products/variant-engine";

export const isExtraGroup = (category: string) => /add[- ]?on|extra|topping|side/i.test(category);

const key = (v: unknown) => String(v ?? "").trim().toLowerCase();

const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * One portion as the server will charge it: size, extras, any running deal, and the dish's own tax rate.
 * The register uses this so the cashier collects what the order records.
 */
export function dishPrice(listing: Record<string, any>, selected: Array<{ category: string; name: string }> = []) {
  const { core, coreSelected, extras } = splitDishOptions(listing.option, selected);
  const { pricing } = resolveVariantSelection({ ...listing, option: core } as any, coreSelected as any, 1, { strictApiValidation: true });
  const price = cents(pricing.finalUnitPrice + extras.reduce((sum, o) => sum + (Number(o.extraPrice) || 0), 0));
  return { price, taxRate: Math.min(100, Math.max(0, Number(listing.tax) || 0)) };
}

/** Splits a dish into what the variant engine should decide and the extras it should not. */
export function splitDishOptions(options: unknown, selected: Array<{ category: string; name: string }>) {
  const all = (Array.isArray(options) ? options : []).filter((o: any) => o && typeof o === "object") as any[];
  // A dish that sells exact combinations keeps them whole.
  if (all.some((o) => o.kind === "combination" || o.attributes)) return { core: all, coreSelected: selected, extras: [] as any[], unknown: null as string | null };
  const extras: any[] = [];
  let unknown: string | null = null;
  for (const s of selected.filter((o) => isExtraGroup(o.category))) {
    const found = all.find((o) => key(o.category) === key(s.category) && key(o.name) === key(s.name) && o.isAvailable !== false);
    if (!found) unknown ??= `${s.category}: ${s.name}`;
    else if (!extras.includes(found)) extras.push(found);
  }
  return {
    core: all.filter((o) => !isExtraGroup(String(o.category || ""))),
    coreSelected: selected.filter((o) => !isExtraGroup(o.category)),
    extras,
    unknown,
  };
}
