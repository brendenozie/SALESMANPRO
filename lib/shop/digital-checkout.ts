/**
 * lib/shop/digital-checkout.ts
 *
 * Digital-only checkout shipping bypass utility.
 * Ensures digital products (e-books, PDFs, templates, software, courses)
 * are never forced through physical shipping charges or shipping address validation.
 */

export interface CartLikeItem {
  id?: string;
  name?: string;
  isDigital?: boolean;
  productType?: string | null;
  category?: string | null;
  subCategoryName?: string | null;
  ebooks?: unknown[] | null;
  digitalAssets?: unknown[] | null;
  requiresShipping?: boolean | null;
}

export interface DigitalCheckoutAnalysis {
  totalItems: number;
  digitalItemsCount: number;
  physicalItemsCount: number;
  hasDigitalItems: boolean;
  hasPhysicalItems: boolean;
  isDigitalOnly: boolean;
  requiresShipping: boolean;
  effectiveShippingCost: number;
}

const DIGITAL_CATEGORY_PATTERNS = [
  /e-?book/i,
  /audiobook/i,
  /digital\s+good/i,
  /digital\s+download/i,
  /online\s+course/i,
  /software\s+download/i,
  /pdf\s+guide/i,
  /template/i,
];

export function isDigitalCartItem(item: CartLikeItem | null | undefined): boolean {
  if (!item) return false;
  if (item.isDigital === true) return true;
  if (item.requiresShipping === false) return true;
  if (String(item.productType || "").toUpperCase() === "DIGITAL") return true;
  if (Array.isArray(item.ebooks) && item.ebooks.length > 0) return true;
  if (Array.isArray(item.digitalAssets) && item.digitalAssets.length > 0) return true;

  const catText = `${item.category || ""} ${item.subCategoryName || ""}`.trim();
  if (catText && DIGITAL_CATEGORY_PATTERNS.some((re) => re.test(catText))) {
    return true;
  }
  return false;
}

export function computeDigitalAwareShipping(
  cart: CartLikeItem[] | null | undefined,
  rawShippingCost: number
): DigitalCheckoutAnalysis {
  const items = Array.isArray(cart) ? cart : [];
  let digitalItemsCount = 0;
  let physicalItemsCount = 0;

  for (const item of items) {
    if (isDigitalCartItem(item)) {
      digitalItemsCount++;
    } else {
      physicalItemsCount++;
    }
  }

  const totalItems = items.length;
  const hasDigitalItems = digitalItemsCount > 0;
  const hasPhysicalItems = physicalItemsCount > 0;
  const isDigitalOnly = totalItems > 0 && hasDigitalItems && !hasPhysicalItems;
  const requiresShipping = hasPhysicalItems;
  const effectiveShippingCost = isDigitalOnly ? 0 : Math.max(0, Number(rawShippingCost) || 0);

  return {
    totalItems,
    digitalItemsCount,
    physicalItemsCount,
    hasDigitalItems,
    hasPhysicalItems,
    isDigitalOnly,
    requiresShipping,
    effectiveShippingCost,
  };
}
