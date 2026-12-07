/**
 * lib/products/variant-engine.ts
 *
 * Authoritative Isomorphic Product Variant Resolution, Pricing & Validation Engine.
 *
 * Shared across:
 *   - Storefront Product Detail Pages (all 23+ themes & Ghuba Marketplace)
 *   - UniversalQuickBuyDrawer & GhubaQuickBuyDrawer
 *   - QuickViewModals & ProductCards
 *   - Cart Context (deduplication, legacy hydration repair, stock clamping)
 *   - Checkout (live price/stock drift detection)
 *   - Server-side Pricing Engine (lib/pricing/index.ts) & Order Creation (centralizedCreateOrder.ts)
 *
 * Pure TypeScript with zero browser-only or database-only imports.
 */

export interface NormalizedAttributeOption {
  /** Deterministic option ID */
  id: string;
  /** Display category name (e.g. "Size", "Color", "Storage") */
  category: string;
  /** Canonical lowercase category key for case-insensitive matching */
  categoryKey: string;
  /** Original raw category string stored in DB option entry */
  rawCategory: string;
  /** Option display value (e.g. "Large", "Midnight Black", "256GB") */
  name: string;
  /** Canonical lowercase value key */
  nameKey: string;
  /** Additive surcharge over base regular sellingPrice */
  extraPrice: number;
  /** Optional explicit regular unit price override for this option */
  priceOverride: number | null;
  /** Optional variant-specific promotional unit price */
  offerPrice: number | null;
  /** Optional variant-specific percentage discount (0-100) */
  discountPercent: number | null;
  /** Optional variant-specific fixed discount amount */
  discountAmount: number | null;
  /** Optional offer schedule window on this specific option */
  offerStartDate: Date | null;
  offerEndDate: Date | null;
  /** Whether this variant is excluded from product-wide promotional offers */
  excludeFromProductOffer: boolean;
  /** Optional SKU segment or full SKU for this option */
  sku: string | null;
  /** Optional explicit stock quantity for this option (null = shares product-level stock) */
  quantity: number | null;
  /** Explicit availability toggle */
  isAvailable: boolean;
  /** Optional variant-specific image URL */
  imageUrl: string | null;
}

export interface ExplicitVariantCombination {
  /** Unique variant combination ID */
  variantId: string;
  /** Map of canonical categoryKey -> selected option display name */
  attributesByKey: Record<string, string>;
  /** Map of display category -> selected option display name */
  attributes: Record<string, string>;
  /** Optional explicit regular unit price override */
  priceOverride: number | null;
  /** Optional additive surcharge */
  extraPrice: number | null;
  /** Optional combination-specific promotional unit price */
  offerPrice: number | null;
  /** Optional combination-specific percentage discount (0-100) */
  discountPercent: number | null;
  /** Optional combination-specific fixed discount amount */
  discountAmount: number | null;
  offerStartDate: Date | null;
  offerEndDate: Date | null;
  excludeFromProductOffer: boolean;
  sku: string | null;
  quantity: number | null;
  isAvailable: boolean;
  imageUrl: string | null;
}

export interface ProductVariantGroup {
  category: string;
  categoryKey: string;
  options: NormalizedAttributeOption[];
}

export interface ParsedProductVariantSchema {
  productId: string;
  sourceProductId: string | null;
  productName: string;
  baseSku: string;
  hasVariants: boolean;
  hasExplicitCombinations: boolean;
  groups: ProductVariantGroup[];
  combinations: ExplicitVariantCombination[];
  disabledSignatures: Set<string>;
  productStock: number | null;
  productIsAvailable: boolean;
  images: string[];
}

export interface CanonicalSelectedOption {
  category: string;
  name: string;
  extraPrice: number;
  variantId?: string;
  sku?: string | null;
  regularUnitPrice?: number;
  finalUnitPrice?: number;
}

export type AppliedOfferType =
  | "NONE"
  | "VARIANT_OFFER_PRICE"
  | "VARIANT_PERCENTAGE"
  | "VARIANT_FIXED"
  | "PRODUCT_PERCENTAGE"
  | "PRODUCT_FIXED"
  | "QUANTITY_TIER";

export interface AppliedPricingTier {
  minQuantity: number;
  maxQuantity: number | null;
  unitPrice: number;
}

export interface ResolvedVariantPricing {
  baseSellingPrice: number;
  variantSurcharge: number;
  regularUnitPrice: number;
  finalUnitPrice: number;
  unitDiscount: number;
  discountPercentage: number;
  hasDiscount: boolean;
  isOfferActive: boolean;
  appliedOfferType: AppliedOfferType;
  appliedTier: AppliedPricingTier | null;
  quantity: number;
  lineRegularTotal: number;
  lineFinalTotal: number;
  lineDiscountTotal: number;
}

export interface ResolvedVariantMedia {
  imageUrl: string | null;
  imageIndex: number | null;
}

export interface AttributeOptionUIState {
  id: string;
  category: string;
  categoryKey: string;
  name: string;
  extraPrice: number;
  priceOverride: number | null;
  offerPrice: number | null;
  sku: string | null;
  imageUrl: string | null;
  isSelected: boolean;
  existsWithCurrentSelection: boolean;
  inStockWithCurrentSelection: boolean;
  hasAnyValidCombination: boolean;
  hasAnyInStockCombination: boolean;
  isDisabled: boolean;
  statusLabel: "Out of Stock" | "Unavailable" | null;
}

export interface AttributeGroupUIState {
  category: string;
  categoryKey: string;
  selectedValue: string | null;
  options: AttributeOptionUIState[];
}

export interface ResolvedVariantContract {
  productId: string;
  sourceProductId: string | null;
  hasVariants: boolean;
  /** Deterministic, unique variant identifier */
  variantId: string;
  /** Deterministic cart deduplication line identifier */
  cartLineId: string;
  /** Clean string-to-string attribute map (never nested objects) */
  selectedAttributes: Record<string, string>;
  /** Canonical array ready for API payloads & OrderItem snapshots */
  selectedOptions: CanonicalSelectedOption[];
  /** Human-readable configuration summary, e.g. "Color: Red • Size: Large" */
  variantLabel: string;
  /** True when all required attributes are selected and combination exists */
  isValidSelection: boolean;
  /** Specific reason when selection is invalid or unavailable */
  validationError: string | null;
  /** True when product & resolved variant exist, are enabled, and have stock > 0 */
  isAvailable: boolean;
  inStock: boolean;
  /** Authoritative available units for this exact variant (null = unbounded/service) */
  stockQuantity: number | null;
  /** Maximum quantity selectable in UI (0 if out of stock) */
  maxPurchaseQuantity: number;
  /** Requested quantity clamped safely to 1..maxPurchaseQuantity */
  clampedQuantity: number;
  sku: string;
  media: ResolvedVariantMedia;
  pricing: ResolvedVariantPricing;
  groups: AttributeGroupUIState[];
}

export interface ResolveVariantOptions {
  now?: Date;
  /** Allow out-of-stock purchase when Ghuba Marketplace central sourcing is active */
  allowMarketplaceSourcing?: boolean;
  /** Strict validation mode: do not auto-fallback missing attributes when validating an API submission */
  strictApiValidation?: boolean;
}

/* -------------------------------------------------------------------------- */
/* NUMERIC & STRING UTILITIES                                                 */
/* -------------------------------------------------------------------------- */

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function finiteNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function nonNegativeNumber(value: unknown, fallback = 0): number {
  const n = finiteNumberOrNull(value);
  return n !== null ? Math.max(0, n) : fallback;
}

function parseDateOrNull(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function normalizeCategoryLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "Option";
  // Preserve multi-case labels like "Frame Size" or "RAM", capitalize all-lowercase labels like "color" -> "Color"
  if (trimmed === trimmed.toLowerCase()) {
    return trimmed.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return trimmed;
}

function normalizeKey(raw: unknown): string {
  return String(raw ?? "").trim().toLowerCase();
}

/**
 * Extracts a clean 24-hex ObjectId if the product ID had a variant suffix
 * accidentally appended by a legacy cart item (e.g. "65f..._Color:Black").
 */
export function extractCleanEntityId(rawId: unknown): string {
  const str = String(rawId ?? "").trim();
  if (!str) return "";
  if (/^[0-9a-fA-F]{24}$/.test(str)) return str;
  const leadingHex = str.match(/^([0-9a-fA-F]{24})(?:[_:-].+)$/);
  if (leadingHex) return leadingHex[1];
  const trailingHex = str.match(/-([0-9a-fA-F]{24})$/);
  if (trailingHex) return trailingHex[1];
  return str;
}

function extractImageUrls(product: Record<string, any>): string[] {
  const urls: string[] = [];
  const pushUrl = (candidate: unknown) => {
    if (!candidate) return;
    if (typeof candidate === "string" && candidate.trim()) {
      urls.push(candidate.trim());
    } else if (typeof candidate === "object") {
      const rec = candidate as Record<string, unknown>;
      const u = rec.url ?? rec.src ?? rec.secure_url ?? rec.thumbnailUrl;
      if (typeof u === "string" && u.trim()) {
        urls.push(u.trim());
      }
    }
  };

  if (Array.isArray(product?.images)) {
    product.images.forEach(pushUrl);
  }
  if (product?.media && typeof product.media === "object") {
    const m = product.media as Record<string, unknown>;
    if (Array.isArray(m.images)) m.images.forEach(pushUrl);
    pushUrl(m.thumbnail);
    pushUrl(m.primaryImageUrl);
  }
  return Array.from(new Set(urls));
}

function parseJsonArraySafely(raw: unknown): unknown[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function buildCanonicalSignatureFromKeyMap(
  attributesByKey: Record<string, string>,
  groupOrder?: string[]
): string {
  const keys = groupOrder
    ? groupOrder.filter((k) => attributesByKey[k] !== undefined)
    : Object.keys(attributesByKey).sort((a, b) => a.localeCompare(b));
  const sortedKeys = [...new Set([...keys, ...Object.keys(attributesByKey)].sort((a, b) => a.localeCompare(b)))];
  return sortedKeys
    .filter((k) => Boolean(k) && Boolean(attributesByKey[k]))
    .map((k) => `${k}=${normalizeKey(attributesByKey[k])}`)
    .join("|");
}

export function buildDeterministicVariantId(
  productId: string,
  attributes: Record<string, string>
): string {
  const cleanProductId = extractCleanEntityId(productId) || "product";
  const byKey: Record<string, string> = {};
  for (const [cat, val] of Object.entries(attributes || {})) {
    const k = normalizeKey(cat);
    const v = String(val ?? "").trim();
    if (k && v) byKey[k] = v;
  }
  const sig = buildCanonicalSignatureFromKeyMap(byKey);
  return sig ? `${cleanProductId}::${sig}` : `${cleanProductId}::default`;
}

export function buildDeterministicCartLineId(
  productId: string,
  attributes: Record<string, string>
): string {
  const cleanProductId = extractCleanEntityId(productId) || "product";
  const entries = Object.entries(attributes || {})
    .filter(([k, v]) => Boolean(String(k).trim()) && Boolean(String(v ?? "").trim()))
    .sort(([a], [b]) => normalizeKey(a).localeCompare(normalizeKey(b)));
  if (entries.length === 0) return cleanProductId;
  const sig = entries.map(([k, v]) => `${String(k).trim()}:${String(v).trim()}`).join("|");
  return `${cleanProductId}-${sig}`;
}

/* -------------------------------------------------------------------------- */
/* VARIANT SCHEMA PARSER                                                      */
/* -------------------------------------------------------------------------- */

export function parseProductVariantSchema(rawProduct: unknown): ParsedProductVariantSchema {
  const product = (rawProduct && typeof rawProduct === "object" ? rawProduct : {}) as Record<string, any>;
  const productId = extractCleanEntityId(
    product.marketplaceListingId || product.listingId || product.id || product._id || ""
  );
  const sourceProductId = product.productId ? extractCleanEntityId(product.productId) : null;
  const productName = String(product.name || product.title || "Product").trim();
  const baseSku =
    (typeof product.sku === "string" && product.sku.trim()) ||
    (productId ? productId.slice(0, 8).toUpperCase() : "SKU-BASE");

  const images = extractImageUrls(product);

  const marketStatus = String(product.listingMarketStatus ?? "").trim().toUpperCase();
  const statusBlocked =
    Boolean(marketStatus) && marketStatus !== "AVAILABLE" && marketStatus !== "ACTIVE";
  const productIsAvailable = product.isAvailable !== false && !statusBlocked;

  const rawProductQty = finiteNumberOrNull(product.quantity);
  const isServiceLike =
    String(product.itemType ?? "").toUpperCase() === "SERVICE" ||
    String(product.itemType ?? "").toUpperCase() === "PACKAGE" ||
    String(product.listingTransactionType ?? "").toUpperCase().includes("SERVICE") ||
    String(product.listingTransactionType ?? "").toUpperCase().includes("RENT") ||
    (finiteNumberOrNull(product.hourlyRate) !== null && Number(product.hourlyRate) > 0);

  const productStock = isServiceLike
    ? null
    : rawProductQty !== null
      ? Math.max(0, Math.floor(rawProductQty))
      : null;

  const groupMap = new Map<string, ProductVariantGroup>();
  const combinations: ExplicitVariantCombination[] = [];
  const disabledSignatures = new Set<string>();

  const ensureGroup = (rawCat: unknown): ProductVariantGroup => {
    const rawStr = typeof rawCat === "string" && rawCat.trim() ? rawCat.trim() : "Option";
    const key = normalizeKey(rawStr);
    const existing = groupMap.get(key);
    if (existing) return existing;
    const created: ProductVariantGroup = {
      category: normalizeCategoryLabel(rawStr),
      categoryKey: key,
      options: [],
    };
    groupMap.set(key, created);
    return created;
  };

  const addAttributeOption = (rawCat: unknown, rawEntry: Record<string, unknown> | string) => {
    const rec = typeof rawEntry === "string" ? { name: rawEntry } : rawEntry;
    const rawName = rec.name ?? rec.label ?? rec.value;
    const name = typeof rawName === "string" ? rawName.trim() : String(rawName ?? "").trim();
    if (!name) return;

    const group = ensureGroup(rawCat);
    const nameKey = normalizeKey(name);
    if (group.options.some((o) => o.nameKey === nameKey)) {
      return;
    }

    const priceOverrideRaw = finiteNumberOrNull(rec.priceOverride ?? rec.price ?? rec.sellingPrice);
    const extraPriceRaw = finiteNumberOrNull(rec.extraPrice ?? rec.surcharge);
    // Note: in grouped `{ values: [{ name, price }] }`, legacy callers sometimes stored surcharge in `price` when `extraPrice` is absent.
    // Distinguish override vs surcharge: if `priceOverride` or `sellingPrice` is explicitly set, treat as override;
    // if `price` is set AND `extraPrice` is undefined, treat `price` as override ONLY when `rec.isPriceOverride === true` or `rec.sellingPrice !== undefined` or (`product.sellingPrice > 0 && price >= product.sellingPrice && rec.offerPrice !== undefined`), else check cleanly:
    const hasExplicitOverrideField =
      rec.priceOverride !== undefined ||
      rec.sellingPrice !== undefined ||
      rec.regularPrice !== undefined ||
      rec.isPriceOverride === true;

    let priceOverride: number | null = null;
    let extraPrice = 0;

    if (hasExplicitOverrideField) {
      const ov = finiteNumberOrNull(rec.priceOverride ?? rec.sellingPrice ?? rec.regularPrice ?? rec.price);
      if (ov !== null && ov >= 0) priceOverride = ov;
      extraPrice = nonNegativeNumber(extraPriceRaw, 0);
    } else if (extraPriceRaw !== null) {
      extraPrice = Math.max(0, extraPriceRaw);
    } else if (rec.price !== undefined) {
      // If `rec.price` is provided on a flat variant row: if `rec.offerPrice` is also provided or `rec.kind === 'variant'`, it's a full regular price override; otherwise in legacy grouped modifiers `{ name, price: 1500 }` it was a surcharge unless >= base price with explicit flag.
      const pVal = finiteNumberOrNull(rec.price);
      if (pVal !== null && pVal >= 0) {
        if (rec.offerPrice !== undefined || rec.regularPrice !== undefined || rec.variantId !== undefined) {
          priceOverride = pVal;
        } else {
          extraPrice = pVal;
        }
      }
    }

    const offerPriceRaw = finiteNumberOrNull(rec.offerPrice ?? rec.promoPrice ?? rec.salePrice);
    const discountPercentRaw = finiteNumberOrNull(rec.discountPercent ?? rec.discount);
    const discountAmountRaw = finiteNumberOrNull(rec.discountAmount);
    const qtyRaw = finiteNumberOrNull(rec.quantity ?? rec.stock);
    const rawImage = rec.image ?? rec.imageUrl ?? rec.thumbnail;

    const optionId =
      (typeof rec.id === "string" && rec.id.trim()) ||
      (typeof rec.variantId === "string" && rec.variantId.trim()) ||
      `${productId || "prod"}::${group.categoryKey}=${nameKey}`;

    group.options.push({
      id: optionId,
      category: group.category,
      categoryKey: group.categoryKey,
      rawCategory: typeof rawCat === "string" && rawCat.trim() ? rawCat.trim() : group.category,
      name,
      nameKey,
      extraPrice,
      priceOverride,
      offerPrice: offerPriceRaw !== null && offerPriceRaw >= 0 ? offerPriceRaw : null,
      discountPercent:
        discountPercentRaw !== null && discountPercentRaw > 0
          ? Math.min(100, discountPercentRaw)
          : null,
      discountAmount:
        discountAmountRaw !== null && discountAmountRaw > 0 ? discountAmountRaw : null,
      offerStartDate: parseDateOrNull(rec.offerStartDate ?? rec.startDealDate),
      offerEndDate: parseDateOrNull(rec.offerEndDate ?? rec.endDealDate),
      excludeFromProductOffer: Boolean(rec.excludeFromProductOffer),
      sku: typeof rec.sku === "string" && rec.sku.trim() ? rec.sku.trim() : null,
      quantity: qtyRaw !== null ? Math.max(0, Math.floor(qtyRaw)) : null,
      isAvailable: rec.isAvailable !== false && rec.available !== false && rec.disabled !== true,
      imageUrl: typeof rawImage === "string" && rawImage.trim() ? rawImage.trim() : null,
    });
  };

  const addCombinationRecord = (rec: Record<string, unknown>) => {
    const rawAttrs = rec.attributes ?? rec.options ?? rec.combination;
    if (!rawAttrs || typeof rawAttrs !== "object" || Array.isArray(rawAttrs)) return;

    const attributes: Record<string, string> = {};
    const attributesByKey: Record<string, string> = {};

    for (const [rawCat, rawVal] of Object.entries(rawAttrs as Record<string, unknown>)) {
      const valStr = String(rawVal ?? "").trim();
      if (!rawCat.trim() || !valStr) continue;
      const group = ensureGroup(rawCat);
      // Ensure attribute value also exists in the group's option list so UI chips render it
      if (!group.options.some((o) => o.nameKey === normalizeKey(valStr))) {
        addAttributeOption(group.category, { name: valStr, extraPrice: 0 });
      }
      const matchedOpt = group.options.find((o) => o.nameKey === normalizeKey(valStr));
      const canonicalVal = matchedOpt ? matchedOpt.name : valStr;
      attributes[group.category] = canonicalVal;
      attributesByKey[group.categoryKey] = canonicalVal;
    }

    if (Object.keys(attributesByKey).length === 0) return;

    const sig = buildCanonicalSignatureFromKeyMap(attributesByKey);
    if (rec.disabled === true || rec.exists === false) {
      disabledSignatures.add(sig);
      return;
    }

    const priceOv = finiteNumberOrNull(rec.price ?? rec.priceOverride ?? rec.sellingPrice ?? rec.regularPrice);
    const extraPr = finiteNumberOrNull(rec.extraPrice ?? rec.surcharge);
    const offerPr = finiteNumberOrNull(rec.offerPrice ?? rec.promoPrice ?? rec.salePrice);
    const discPct = finiteNumberOrNull(rec.discountPercent ?? rec.discount);
    const discAmt = finiteNumberOrNull(rec.discountAmount);
    const qtyRaw = finiteNumberOrNull(rec.quantity ?? rec.stock);
    const rawImg = rec.image ?? rec.imageUrl ?? rec.thumbnail;

    const variantId =
      (typeof rec.variantId === "string" && rec.variantId.trim()) ||
      (typeof rec.id === "string" && rec.id.trim()) ||
      `${productId || "prod"}::${sig}`;

    combinations.push({
      variantId,
      attributes,
      attributesByKey,
      priceOverride: priceOv !== null && priceOv >= 0 ? priceOv : null,
      extraPrice: extraPr !== null ? Math.max(0, extraPr) : null,
      offerPrice: offerPr !== null && offerPr >= 0 ? offerPr : null,
      discountPercent: discPct !== null && discPct > 0 ? Math.min(100, discPct) : null,
      discountAmount: discAmt !== null && discAmt > 0 ? discAmt : null,
      offerStartDate: parseDateOrNull(rec.offerStartDate ?? rec.startDealDate),
      offerEndDate: parseDateOrNull(rec.offerEndDate ?? rec.endDealDate),
      excludeFromProductOffer: Boolean(rec.excludeFromProductOffer),
      sku: typeof rec.sku === "string" && rec.sku.trim() ? rec.sku.trim() : null,
      quantity: qtyRaw !== null ? Math.max(0, Math.floor(qtyRaw)) : null,
      isAvailable: rec.isAvailable !== false && rec.available !== false,
      imageUrl: typeof rawImg === "string" && rawImg.trim() ? rawImg.trim() : null,
    });
  };

  // 1. Parse primary `product.option` (or `product.options` fallback)
  const rawOptionsArray = parseJsonArraySafely(
    product.option !== undefined &&
      ((Array.isArray(product.option) && product.option.length > 0) ||
        (typeof product.option === "string" && product.option.trim().length > 2))
      ? product.option
      : product.options
  );

  for (const entry of rawOptionsArray) {
    if (typeof entry === "string") {
      addAttributeOption("Option", entry);
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;

    // Explicit combination entry inside `option`
    if (
      rec.kind === "combination" ||
      (rec.attributes && typeof rec.attributes === "object" && !Array.isArray(rec.attributes))
    ) {
      addCombinationRecord(rec);
      continue;
    }

    // Grouped modifier shape: { name: "Size", values: ["S", { name: "L", extraPrice: 100 }] }
    if (Array.isArray(rec.values)) {
      const cat = rec.category ?? rec.name ?? "Option";
      for (const val of rec.values) {
        if (typeof val === "string") {
          addAttributeOption(cat, val);
        } else if (val && typeof val === "object") {
          addAttributeOption(cat, val as Record<string, unknown>);
        }
      }
      continue;
    }

    // Standard flat VariantOptionItem: { category: "Size", name: "Large", extraPrice: 500, sku, quantity }
    if (rec.name !== undefined || rec.label !== undefined || rec.value !== undefined) {
      addAttributeOption(rec.category ?? rec.group ?? "Option", rec);
    }
  }

  // 2. Parse explicit combinations or disabled combinations from `categoryAttributes`
  if (product.categoryAttributes && typeof product.categoryAttributes === "object") {
    const catAttrs = product.categoryAttributes as Record<string, unknown>;
    if (Array.isArray(catAttrs.variantCombinations)) {
      for (const combo of catAttrs.variantCombinations) {
        if (combo && typeof combo === "object") {
          addCombinationRecord(combo as Record<string, unknown>);
        }
      }
    }
    if (Array.isArray(catAttrs.disabledCombinations)) {
      for (const dis of catAttrs.disabledCombinations) {
        if (typeof dis === "string" && dis.trim()) {
          disabledSignatures.add(dis.trim().toLowerCase());
        } else if (dis && typeof dis === "object" && !Array.isArray(dis)) {
          const byKey: Record<string, string> = {};
          for (const [k, v] of Object.entries(dis as Record<string, unknown>)) {
            if (k && v) byKey[normalizeKey(k)] = String(v).trim();
          }
          const sig = buildCanonicalSignatureFromKeyMap(byKey);
          if (sig) disabledSignatures.add(sig);
        }
      }
    }
  }

  // 3. Fallback to merchant-populated flat model arrays ONLY when `option` had zero groups
  if (groupMap.size === 0 && combinations.length === 0) {
    const fallbackFields: Array<{ field: string; label: string }> = [
      { field: "size", label: "Size" },
      { field: "color", label: "Color" },
      { field: "material", label: "Material" },
      { field: "weight", label: "Weight" },
    ];
    for (const { field, label } of fallbackFields) {
      const arr = product[field];
      if (Array.isArray(arr) && arr.length > 0) {
        for (const rawVal of arr) {
          if (typeof rawVal === "string" && rawVal.trim()) {
            addAttributeOption(label, rawVal.trim());
          }
        }
      }
    }
  }

  const groups = Array.from(groupMap.values()).filter((g) => g.options.length > 0);

  return {
    productId,
    sourceProductId,
    productName,
    baseSku,
    hasVariants: groups.length > 0,
    hasExplicitCombinations: combinations.length > 0,
    groups,
    combinations,
    disabledSignatures,
    productStock,
    productIsAvailable,
    images,
  };
}

/* -------------------------------------------------------------------------- */
/* INPUT SELECTION NORMALIZER                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Normalizes any frontend or API variant selection representation into a
 * clean `Record<categoryKey, optionName>` map:
 *   - `{ Size: "Large", Color: "Red" }`
 *   - `{ Size: { category: "Size", name: "Large", extraPrice: 500 } }` (legacy Fashion/Furniture bug)
 *   - `[{ category: "Size", name: "Large" }]` (API PricingOption[])
 *   - `{ category: "Grade", name: "Pro" }` (legacy singular `selectedOption`)
 */
export function normalizeSelectionInputToKeyMap(
  rawSelection: unknown,
  schema?: ParsedProductVariantSchema
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!rawSelection) return result;

  const assignPair = (rawCat: unknown, rawVal: unknown) => {
    const catKey = normalizeKey(rawCat);
    if (!catKey) return;
    let valStr = "";
    if (typeof rawVal === "string" || typeof rawVal === "number") {
      valStr = String(rawVal).trim();
    } else if (rawVal && typeof rawVal === "object") {
      const rec = rawVal as Record<string, unknown>;
      valStr = String(rec.name ?? rec.label ?? rec.value ?? "").trim();
    }
    if (!valStr || valStr === "[object Object]") return;

    if (schema) {
      const group = schema.groups.find((g) => g.categoryKey === catKey);
      if (group) {
        const opt = group.options.find((o) => o.nameKey === normalizeKey(valStr));
        result[group.categoryKey] = opt ? opt.name : valStr;
        return;
      }
    }
    result[catKey] = valStr;
  };

  if (Array.isArray(rawSelection)) {
    for (const item of rawSelection) {
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        assignPair(rec.category ?? rec.group ?? "Option", rec.name ?? rec.value ?? rec.label);
      }
    }
    return result;
  }

  if (typeof rawSelection === "object") {
    const rec = rawSelection as Record<string, unknown>;
    // Legacy singular option object `{ category: "Grade", name: "Titanium", extraPrice: 4200 }`
    if (
      typeof rec.name === "string" &&
      (typeof rec.category === "string" || rec.extraPrice !== undefined || rec.price !== undefined) &&
      !schema?.groups.some((g) => g.categoryKey === "name")
    ) {
      assignPair(rec.category ?? "Option", rec.name);
      return result;
    }

    for (const [k, v] of Object.entries(rec)) {
      assignPair(k, v);
    }
  }

  return result;
}

/* -------------------------------------------------------------------------- */
/* COMBINATION & AVAILABILITY EVALUATOR                                       */
/* -------------------------------------------------------------------------- */

interface InternalCombinationEval {
  exists: boolean;
  isAvailable: boolean;
  inStock: boolean;
  stockQuantity: number | null;
  explicitCombo: ExplicitVariantCombination | null;
  matchedOptions: NormalizedAttributeOption[];
  missingCategories: string[];
  invalidSelections: Array<{ category: string; value: string }>;
}

function evaluateKeySelection(
  schema: ParsedProductVariantSchema,
  selectionByKey: Record<string, string>,
  allowMarketplaceSourcing = false
): InternalCombinationEval {
  if (!schema.hasVariants) {
    const inStock = schema.productStock === null || schema.productStock > 0;
    const isAvailable =
      allowMarketplaceSourcing || (schema.productIsAvailable && inStock);
    return {
      exists: true,
      isAvailable,
      inStock,
      stockQuantity: schema.productStock,
      explicitCombo: null,
      matchedOptions: [],
      missingCategories: [],
      invalidSelections: [],
    };
  }

  const missingCategories: string[] = [];
  const invalidSelections: Array<{ category: string; value: string }> = [];
  const matchedOptions: NormalizedAttributeOption[] = [];

  for (const group of schema.groups) {
    const chosenVal = selectionByKey[group.categoryKey];
    if (!chosenVal) {
      missingCategories.push(group.category);
      continue;
    }
    const matched = group.options.find((o) => o.nameKey === normalizeKey(chosenVal));
    if (!matched) {
      invalidSelections.push({ category: group.category, value: chosenVal });
    } else {
      matchedOptions.push(matched);
    }
  }

  if (missingCategories.length > 0 || invalidSelections.length > 0) {
    return {
      exists: false,
      isAvailable: false,
      inStock: false,
      stockQuantity: 0,
      explicitCombo: null,
      matchedOptions,
      missingCategories,
      invalidSelections,
    };
  }

  const canonicalKeyMap: Record<string, string> = {};
  for (const opt of matchedOptions) {
    canonicalKeyMap[opt.categoryKey] = opt.name;
  }
  const sig = buildCanonicalSignatureFromKeyMap(canonicalKeyMap);

  if (schema.disabledSignatures.has(sig)) {
    return {
      exists: false,
      isAvailable: false,
      inStock: false,
      stockQuantity: 0,
      explicitCombo: null,
      matchedOptions,
      missingCategories: [],
      invalidSelections: [],
    };
  }

  let explicitCombo: ExplicitVariantCombination | null = null;
  if (schema.hasExplicitCombinations) {
    explicitCombo =
      schema.combinations.find(
        (c) => buildCanonicalSignatureFromKeyMap(c.attributesByKey) === sig
      ) || null;
    if (!explicitCombo) {
      return {
        exists: false,
        isAvailable: false,
        inStock: false,
        stockQuantity: 0,
        explicitCombo: null,
        matchedOptions,
        missingCategories: [],
        invalidSelections: [],
      };
    }
  }

  // Compute stock quantity & availability
  const optionsEnabled = matchedOptions.every((o) => o.isAvailable);
  const comboEnabled = explicitCombo ? explicitCombo.isAvailable : true;

  let stockQuantity: number | null = schema.productStock;
  if (explicitCombo && explicitCombo.quantity !== null) {
    stockQuantity =
      schema.productStock !== null
        ? Math.min(explicitCombo.quantity, schema.productStock)
        : explicitCombo.quantity;
  } else {
    const definedOptionStocks = matchedOptions
      .map((o) => o.quantity)
      .filter((q): q is number => q !== null);
    if (definedOptionStocks.length > 0) {
      const minOptStock = Math.min(...definedOptionStocks);
      stockQuantity =
        schema.productStock !== null
          ? Math.min(minOptStock, schema.productStock)
          : minOptStock;
    }
  }

  if (!schema.productIsAvailable && !allowMarketplaceSourcing) {
    stockQuantity = stockQuantity !== null ? stockQuantity : 0;
  }

  const inStock =
    optionsEnabled &&
    comboEnabled &&
    (stockQuantity === null || stockQuantity > 0);

  const isAvailable =
    allowMarketplaceSourcing
      ? optionsEnabled && comboEnabled
      : schema.productIsAvailable && inStock;

  return {
    exists: true,
    isAvailable,
    inStock: schema.productIsAvailable && inStock,
    stockQuantity,
    explicitCombo,
    matchedOptions,
    missingCategories: [],
    invalidSelections: [],
  };
}

function enumerateCandidateCombinations(
  schema: ParsedProductVariantSchema
): Array<Record<string, string>> {
  if (!schema.hasVariants) return [{}];
  if (schema.hasExplicitCombinations) {
    return schema.combinations.map((c) => ({ ...c.attributesByKey }));
  }

  // Guard Cartesian expansion to safe ceiling while preserving exact order for realistic catalogs
  let acc: Array<Record<string, string>> = [{}];
  for (const group of schema.groups) {
    const next: Array<Record<string, string>> = [];
    for (const partial of acc) {
      for (const opt of group.options) {
        next.push({ ...partial, [group.categoryKey]: opt.name });
        if (next.length >= 2000) break;
      }
      if (next.length >= 2000) break;
    }
    acc = next;
  }
  return acc;
}

/**
 * Computes the default valid & available variant selection for a product.
 * Prefers the first existing, in-stock combination; falls back to the first
 * existing combination (marked unavailable) if all variants are sold out.
 */
export function getDefaultVariantSelection(
  rawProductOrSchema: unknown,
  allowMarketplaceSourcing = false
): Record<string, string> {
  const schema = isParsedSchema(rawProductOrSchema)
    ? rawProductOrSchema
    : parseProductVariantSchema(rawProductOrSchema);

  if (!schema.hasVariants) return {};

  const candidates = enumerateCandidateCombinations(schema);
  let firstExisting: Record<string, string> | null = null;

  for (const candidateByKey of candidates) {
    const ev = evaluateKeySelection(schema, candidateByKey, allowMarketplaceSourcing);
    if (!ev.exists) continue;
    if (!firstExisting) firstExisting = candidateByKey;
    if (ev.isAvailable && ev.inStock) {
      return toDisplayAttributeMap(schema, candidateByKey);
    }
  }

  if (firstExisting) {
    return toDisplayAttributeMap(schema, firstExisting);
  }

  const fallback: Record<string, string> = {};
  for (const g of schema.groups) {
    if (g.options[0]) fallback[g.category] = g.options[0].name;
  }
  return fallback;
}

/**
 * Transitions the current variant selection when a user chooses `newValue` in `category`.
 * Preserves all compatible attributes, and automatically updates dependent attributes
 * if the previous combination does not exist (or is unavailable when a valid alternative exists).
 */
export function selectVariantAttribute(
  rawProductOrSchema: unknown,
  currentSelection: unknown,
  category: string,
  newValue: string,
  allowMarketplaceSourcing = false
): Record<string, string> {
  const schema = isParsedSchema(rawProductOrSchema)
    ? rawProductOrSchema
    : parseProductVariantSchema(rawProductOrSchema);

  if (!schema.hasVariants) return {};

  const targetCatKey = normalizeKey(category);
  const targetGroup = schema.groups.find((g) => g.categoryKey === targetCatKey);
  if (!targetGroup) {
    return toDisplayAttributeMap(schema, normalizeSelectionInputToKeyMap(currentSelection, schema));
  }

  const targetOpt = targetGroup.options.find((o) => o.nameKey === normalizeKey(newValue));
  if (!targetOpt) {
    return toDisplayAttributeMap(schema, normalizeSelectionInputToKeyMap(currentSelection, schema));
  }

  const currentByKey = normalizeSelectionInputToKeyMap(currentSelection, schema);
  // Fill any missing keys from default first
  const defaultByKey = normalizeSelectionInputToKeyMap(
    getDefaultVariantSelection(schema, allowMarketplaceSourcing),
    schema
  );
  const directCandidate: Record<string, string> = {
    ...defaultByKey,
    ...currentByKey,
    [targetGroup.categoryKey]: targetOpt.name,
  };

  const directEval = evaluateKeySelection(schema, directCandidate, allowMarketplaceSourcing);
  if (directEval.exists && directEval.isAvailable) {
    return toDisplayAttributeMap(schema, directCandidate);
  }

  // Search for best existing combination that keeps `[targetGroup.categoryKey] = targetOpt.name`
  // and maximizes overlap with `currentByKey`
  const candidates = enumerateCandidateCombinations(schema).filter(
    (c) => normalizeKey(c[targetGroup.categoryKey]) === targetOpt.nameKey
  );

  let bestAvailable: { map: Record<string, string>; overlap: number } | null = null;
  let bestExisting: { map: Record<string, string>; overlap: number } | null = null;

  for (const cand of candidates) {
    const ev = evaluateKeySelection(schema, cand, allowMarketplaceSourcing);
    if (!ev.exists) continue;
    let overlap = 0;
    for (const g of schema.groups) {
      if (g.categoryKey === targetGroup.categoryKey) continue;
      if (
        currentByKey[g.categoryKey] &&
        normalizeKey(cand[g.categoryKey]) === normalizeKey(currentByKey[g.categoryKey])
      ) {
        overlap++;
      }
    }
    if (ev.isAvailable && (!bestAvailable || overlap > bestAvailable.overlap)) {
      bestAvailable = { map: cand, overlap };
    }
    if (!bestExisting || overlap > bestExisting.overlap) {
      bestExisting = { map: cand, overlap };
    }
  }

  if (bestAvailable) {
    return toDisplayAttributeMap(schema, bestAvailable.map);
  }
  if (directEval.exists) {
    return toDisplayAttributeMap(schema, directCandidate);
  }
  if (bestExisting) {
    return toDisplayAttributeMap(schema, bestExisting.map);
  }

  return toDisplayAttributeMap(schema, directCandidate);
}

function toDisplayAttributeMap(
  schema: ParsedProductVariantSchema,
  byKey: Record<string, string>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const group of schema.groups) {
    const val = byKey[group.categoryKey];
    if (val !== undefined) {
      const opt = group.options.find((o) => o.nameKey === normalizeKey(val));
      out[group.category] = opt ? opt.name : val;
    }
  }
  return out;
}

function isParsedSchema(val: unknown): val is ParsedProductVariantSchema {
  return Boolean(
    val &&
      typeof val === "object" &&
      "hasVariants" in (val as Record<string, unknown>) &&
      "groups" in (val as Record<string, unknown>) &&
      "disabledSignatures" in (val as Record<string, unknown>)
  );
}

/* -------------------------------------------------------------------------- */
/* PRICING & OFFER RESOLUTION ENGINE                                          */
/* -------------------------------------------------------------------------- */

export function isProductOfferActive(rawProduct: unknown, now: Date = new Date()): boolean {
  if (!rawProduct || typeof rawProduct !== "object") return false;
  const product = rawProduct as Record<string, any>;

  const startDealDate = parseDateOrNull(product.startDealDate);
  const endDealDate = parseDateOrNull(product.endDealDate);

  if (startDealDate && now < startDealDate) return false;
  if (endDealDate && now > endDealDate) return false;

  const hasExplicitFlags =
    typeof product.isOnOffer === "boolean" ||
    typeof product.isFlashDeal === "boolean" ||
    typeof product.isDiscounted === "boolean";

  if (hasExplicitFlags) {
    return Boolean(product.isOnOffer || product.isFlashDeal || product.isDiscounted);
  }

  // Partial card DTO without offer flags: treat markdown as active only if finalPrice < sellingPrice or discount > 0
  const sellingPrice = nonNegativeNumber(product.sellingPrice ?? product.price, 0);
  const finalPrice = finiteNumberOrNull(product.finalPrice);
  const discount = nonNegativeNumber(product.discount, 0);

  return discount > 0 || (finalPrice !== null && finalPrice >= 0 && sellingPrice > 0 && finalPrice < sellingPrice);
}

function resolveQuantityTier(
  rawTiers: unknown,
  quantity: number
): AppliedPricingTier | null {
  const tiers = parseJsonArraySafely(rawTiers);
  if (tiers.length === 0) return null;

  let matched: AppliedPricingTier | null = null;

  for (const raw of tiers) {
    if (!raw || typeof raw !== "object") continue;
    const t = raw as Record<string, unknown>;
    const min = finiteNumberOrNull(t.minQuantity ?? t.minQty ?? t.min ?? t.quantity);
    const maxRaw = finiteNumberOrNull(t.maxQuantity ?? t.max);
    const price = finiteNumberOrNull(t.price ?? t.unitPrice ?? t.sellingPrice);

    if (min === null || min <= 0 || price === null || price < 0) continue;
    const minInt = Math.floor(min);
    const maxInt = maxRaw !== null && maxRaw >= minInt ? Math.floor(maxRaw) : null;

    const qualifies = quantity >= minInt && (maxInt === null || quantity <= maxInt);
    if (!qualifies) continue;

    // Pick highest qualifying minQuantity threshold
    if (!matched || minInt >= matched.minQuantity) {
      matched = {
        minQuantity: minInt,
        maxQuantity: maxInt,
        unitPrice: roundMoney(price),
      };
    }
  }

  return matched;
}

function isWindowActive(start: Date | null, end: Date | null, now: Date): boolean {
  if (start && now < start) return false;
  if (end && now > end) return false;
  return true;
}

function computeResolvedPricing(
  product: Record<string, any>,
  evalResult: InternalCombinationEval,
  quantity: number,
  now: Date
): ResolvedVariantPricing {
  const safeQty = Math.max(1, Math.floor(nonNegativeNumber(quantity, 1)));
  const rawSellingPrice = finiteNumberOrNull(product.sellingPrice);
  const rawPrice = finiteNumberOrNull(product.price);
  const rawFinalPrice = finiteNumberOrNull(product.finalPrice);

  const baseSellingPrice = roundMoney(
    rawSellingPrice !== null && rawSellingPrice > 0
      ? rawSellingPrice
      : rawPrice !== null && rawPrice > 0
        ? rawPrice
        : rawFinalPrice !== null && rawFinalPrice >= 0
          ? rawFinalPrice
          : 0
  );

  // 1. Compute variant surcharge or explicit regular price override
  let regularUnitPrice = baseSellingPrice;
  let variantSurcharge = 0;

  if (evalResult.explicitCombo && evalResult.explicitCombo.priceOverride !== null) {
    regularUnitPrice = roundMoney(
      evalResult.explicitCombo.priceOverride + nonNegativeNumber(evalResult.explicitCombo.extraPrice, 0)
    );
    variantSurcharge = roundMoney(regularUnitPrice - baseSellingPrice);
  } else {
    const overrideOption = evalResult.matchedOptions.find((o) => o.priceOverride !== null);
    if (overrideOption && overrideOption.priceOverride !== null) {
      const otherExtras = evalResult.matchedOptions
        .filter((o) => o.id !== overrideOption.id)
        .reduce((s, o) => s + o.extraPrice, 0);
      regularUnitPrice = roundMoney(overrideOption.priceOverride + otherExtras);
      variantSurcharge = roundMoney(regularUnitPrice - baseSellingPrice);
    } else {
      const optionExtras = evalResult.matchedOptions.reduce((s, o) => s + o.extraPrice, 0);
      const comboExtra =
        evalResult.explicitCombo && evalResult.explicitCombo.extraPrice !== null
          ? evalResult.explicitCombo.extraPrice
          : 0;
      variantSurcharge = roundMoney(optionExtras + comboExtra);
      regularUnitPrice = roundMoney(baseSellingPrice + variantSurcharge);
    }
  }

  // 2. Evaluate quantity-based tier pricing
  const appliedTier = resolveQuantityTier(product.pricingTiers, safeQty);
  const tierUnitPrice = appliedTier
    ? roundMoney(Math.max(0, appliedTier.unitPrice + variantSurcharge))
    : null;

  // 3. Evaluate promotional / discounted pricing priority
  let finalUnitPrice = regularUnitPrice;
  let appliedOfferType: AppliedOfferType = "NONE";
  let offerActive = false;

  const combo = evalResult.explicitCombo;
  const comboOfferInWindow = combo
    ? isWindowActive(combo.offerStartDate, combo.offerEndDate, now)
    : false;

  // Priority A: Explicit combination offer
  if (combo && comboOfferInWindow && combo.offerPrice !== null && combo.offerPrice < regularUnitPrice) {
    finalUnitPrice = roundMoney(combo.offerPrice);
    appliedOfferType = "VARIANT_OFFER_PRICE";
    offerActive = true;
  } else if (combo && comboOfferInWindow && combo.discountPercent !== null && combo.discountPercent > 0) {
    finalUnitPrice = roundMoney(regularUnitPrice * (1 - combo.discountPercent / 100));
    appliedOfferType = "VARIANT_PERCENTAGE";
    offerActive = true;
  } else if (combo && comboOfferInWindow && combo.discountAmount !== null && combo.discountAmount > 0) {
    finalUnitPrice = roundMoney(Math.max(0, regularUnitPrice - combo.discountAmount));
    appliedOfferType = "VARIANT_FIXED";
    offerActive = true;
  } else {
    // Priority B: Selected attribute option offer
    const optionWithOfferPrice = evalResult.matchedOptions.find(
      (o) =>
        o.offerPrice !== null &&
        isWindowActive(o.offerStartDate, o.offerEndDate, now)
    );
    const optionWithPct = evalResult.matchedOptions.find(
      (o) =>
        o.discountPercent !== null &&
        o.discountPercent > 0 &&
        isWindowActive(o.offerStartDate, o.offerEndDate, now)
    );
    const optionWithFixed = evalResult.matchedOptions.find(
      (o) =>
        o.discountAmount !== null &&
        o.discountAmount > 0 &&
        isWindowActive(o.offerStartDate, o.offerEndDate, now)
    );

    if (optionWithOfferPrice && optionWithOfferPrice.offerPrice !== null) {
      const otherExtras = evalResult.matchedOptions
        .filter((o) => o.id !== optionWithOfferPrice.id)
        .reduce((s, o) => s + o.extraPrice, 0);
      const candidateOffer = roundMoney(optionWithOfferPrice.offerPrice + otherExtras);
      if (candidateOffer < regularUnitPrice) {
        finalUnitPrice = candidateOffer;
        appliedOfferType = "VARIANT_OFFER_PRICE";
        offerActive = true;
      }
    } else if (optionWithPct && optionWithPct.discountPercent !== null) {
      finalUnitPrice = roundMoney(regularUnitPrice * (1 - optionWithPct.discountPercent / 100));
      appliedOfferType = "VARIANT_PERCENTAGE";
      offerActive = true;
    } else if (optionWithFixed && optionWithFixed.discountAmount !== null) {
      finalUnitPrice = roundMoney(Math.max(0, regularUnitPrice - optionWithFixed.discountAmount));
      appliedOfferType = "VARIANT_FIXED";
      offerActive = true;
    } else {
      // Priority C: Product-wide active offer (if variant not excluded)
      const excludedFromProductOffer =
        Boolean(combo?.excludeFromProductOffer) ||
        evalResult.matchedOptions.some((o) => o.excludeFromProductOffer);

      if (!excludedFromProductOffer && isProductOfferActive(product, now)) {
        const productDiscountPct = nonNegativeNumber(product.discount, 0);
        if (productDiscountPct > 0) {
          finalUnitPrice = roundMoney(
            regularUnitPrice * (1 - Math.min(100, productDiscountPct) / 100)
          );
          appliedOfferType = "PRODUCT_PERCENTAGE";
          offerActive = finalUnitPrice < regularUnitPrice;
        } else if (
          rawFinalPrice !== null &&
          rawFinalPrice >= 0 &&
          baseSellingPrice > 0 &&
          rawFinalPrice < baseSellingPrice
        ) {
          const fixedOff = roundMoney(baseSellingPrice - rawFinalPrice);
          finalUnitPrice = roundMoney(Math.max(0, regularUnitPrice - fixedOff));
          appliedOfferType = "PRODUCT_FIXED";
          offerActive = finalUnitPrice < regularUnitPrice;
        }
      }
    }
  }

  // Apply quantity tier if it yields a lower unit price than single-unit pricing
  if (tierUnitPrice !== null && tierUnitPrice < finalUnitPrice) {
    finalUnitPrice = tierUnitPrice;
    appliedOfferType = "QUANTITY_TIER";
    offerActive = true;
  }

  const unitDiscount = roundMoney(Math.max(0, regularUnitPrice - finalUnitPrice));
  const hasDiscount = unitDiscount > 0 && regularUnitPrice > 0;
  const discountPercentage = hasDiscount
    ? Math.round((unitDiscount / regularUnitPrice) * 100)
    : 0;

  return {
    baseSellingPrice,
    variantSurcharge,
    regularUnitPrice,
    finalUnitPrice,
    unitDiscount,
    discountPercentage,
    hasDiscount,
    isOfferActive: offerActive,
    appliedOfferType,
    appliedTier,
    quantity: safeQty,
    lineRegularTotal: roundMoney(regularUnitPrice * safeQty),
    lineFinalTotal: roundMoney(finalUnitPrice * safeQty),
    lineDiscountTotal: roundMoney(unitDiscount * safeQty),
  };
}

/* -------------------------------------------------------------------------- */
/* MAIN AUTHORITATIVE VARIANT RESOLVER                                        */
/* -------------------------------------------------------------------------- */

export function resolveVariantSelection(
  rawProduct: unknown,
  requestedSelection?: unknown,
  requestedQuantity = 1,
  options: ResolveVariantOptions = {}
): ResolvedVariantContract {
  const product = (rawProduct && typeof rawProduct === "object" ? rawProduct : {}) as Record<string, any>;
  const schema = parseProductVariantSchema(product);
  const now = options.now ?? new Date();
  const allowMarketplaceSourcing = Boolean(options.allowMarketplaceSourcing);
  const strictApiValidation = Boolean(options.strictApiValidation);

  const rawKeyMap = normalizeSelectionInputToKeyMap(requestedSelection, schema);

  let effectiveByKey: Record<string, string> = {};
  if (!schema.hasVariants) {
    effectiveByKey = {};
  } else if (strictApiValidation) {
    // In strict backend API validation, do NOT silently fill missing required categories or rewrite unknown values!
    effectiveByKey = rawKeyMap;
  } else if (Object.keys(rawKeyMap).length === 0) {
    effectiveByKey = normalizeSelectionInputToKeyMap(
      getDefaultVariantSelection(schema, allowMarketplaceSourcing),
      schema
    );
  } else {
    // Merge provided valid keys with defaults for any uninitialized group without overriding user choices
    const defaultsByKey = normalizeSelectionInputToKeyMap(
      getDefaultVariantSelection(schema, allowMarketplaceSourcing),
      schema
    );
    effectiveByKey = { ...defaultsByKey, ...rawKeyMap };
  }

  const evalResult = evaluateKeySelection(schema, effectiveByKey, allowMarketplaceSourcing);

  const selectedAttributes = toDisplayAttributeMap(schema, effectiveByKey);
  // In strict validation, also retain unknown categories sent by caller so error messages report them
  if (strictApiValidation && requestedSelection) {
    for (const [k, v] of Object.entries(rawKeyMap)) {
      if (!schema.groups.some((g) => g.categoryKey === k)) {
        selectedAttributes[k] = v;
      }
    }
  }

  let validationError: string | null = null;
  let isValidSelection = evalResult.exists;

  // Check for extraneous unknown categories in strict mode
  if (strictApiValidation && requestedSelection) {
    const unknownCatKey = Object.keys(rawKeyMap).find(
      (k) => !schema.groups.some((g) => g.categoryKey === k)
    );
    if (unknownCatKey && schema.hasVariants) {
      isValidSelection = false;
      validationError = `Option "${unknownCatKey}: ${rawKeyMap[unknownCatKey]}" is not available for "${schema.productName}".`;
    }
  }

  if (!validationError && !evalResult.exists) {
    isValidSelection = false;
    if (evalResult.invalidSelections.length > 0) {
      const bad = evalResult.invalidSelections[0];
      validationError = `Option "${bad.category}: ${bad.value}" is not available for "${schema.productName}".`;
    } else if (evalResult.missingCategories.length > 0) {
      validationError = `Please select ${evalResult.missingCategories.join(", ")} for "${schema.productName}".`;
    } else {
      const label = Object.entries(selectedAttributes)
        .map(([c, v]) => `${c}: ${v}`)
        .join(", ");
      validationError = `Configuration (${label}) is not available for "${schema.productName}".`;
    }
  }

  const variantId = evalResult.explicitCombo
    ? evalResult.explicitCombo.variantId
    : schema.hasVariants && evalResult.matchedOptions.length === 1 && evalResult.matchedOptions[0].id
      ? evalResult.matchedOptions[0].id.includes("::")
        ? buildDeterministicVariantId(schema.productId, selectedAttributes)
        : evalResult.matchedOptions[0].id
      : buildDeterministicVariantId(schema.productId, selectedAttributes);

  const cartLineId = buildDeterministicCartLineId(schema.productId, selectedAttributes);

  // SKU resolution
  let sku = schema.baseSku;
  if (evalResult.explicitCombo?.sku) {
    sku = evalResult.explicitCombo.sku;
  } else {
    const optionSkus = evalResult.matchedOptions
      .map((o) => o.sku)
      .filter((s): s is string => Boolean(s));
    if (optionSkus.length === 1) {
      sku = optionSkus[0];
    } else if (optionSkus.length > 1) {
      sku = optionSkus.join("-");
    } else if (evalResult.matchedOptions.length > 0) {
      const suffix = evalResult.matchedOptions
        .map((o) => o.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3).toUpperCase())
        .filter(Boolean)
        .join("-");
      if (suffix) sku = `${schema.baseSku}-${suffix}`;
    }
  }

  // Variant-specific media resolution
  let variantImageUrl: string | null = evalResult.explicitCombo?.imageUrl ?? null;
  if (!variantImageUrl) {
    const optWithImage = evalResult.matchedOptions.find((o) => Boolean(o.imageUrl));
    if (optWithImage?.imageUrl) {
      variantImageUrl = optWithImage.imageUrl;
    }
  }
  let imageIndex: number | null = null;
  if (variantImageUrl) {
    const idx = schema.images.findIndex((u) => u === variantImageUrl);
    imageIndex = idx >= 0 ? idx : null;
  } else if (evalResult.matchedOptions.length > 0 && schema.images.length > 1) {
    // Match color/option name against image filename token if merchant uploaded named variant images
    for (const opt of evalResult.matchedOptions) {
      const token = opt.nameKey.replace(/\s+/g, "-");
      if (token.length >= 3) {
        const idx = schema.images.findIndex((u) => u.toLowerCase().includes(token));
        if (idx >= 0) {
          variantImageUrl = schema.images[idx];
          imageIndex = idx;
          break;
        }
      }
    }
  }

  // Quantity constraints
  const stockQuantity = evalResult.stockQuantity;
  const maxPurchaseQuantity = allowMarketplaceSourcing
    ? Math.max(stockQuantity ?? 99, 99)
    : !evalResult.isAvailable
      ? 0
      : stockQuantity !== null
        ? Math.max(0, stockQuantity)
        : 99;

  const safeRequestedQty = Math.max(1, Math.floor(nonNegativeNumber(requestedQuantity, 1)));
  const clampedQuantity =
    maxPurchaseQuantity > 0 ? Math.min(safeRequestedQty, maxPurchaseQuantity) : 1;

  const pricing = computeResolvedPricing(
    product,
    evalResult,
    strictApiValidation ? safeRequestedQty : clampedQuantity,
    now
  );

  if (!validationError && isValidSelection && !evalResult.isAvailable) {
    validationError =
      stockQuantity === 0
        ? `"${schema.productName}"${Object.keys(selectedAttributes).length ? ` (${Object.values(selectedAttributes).join(" / ")})` : ""} is currently out of stock.`
        : `"${schema.productName}" is currently unavailable.`;
  } else if (
    !validationError &&
    isValidSelection &&
    !allowMarketplaceSourcing &&
    stockQuantity !== null &&
    safeRequestedQty > stockQuantity
  ) {
    validationError = `"${schema.productName}" only has ${stockQuantity} unit(s) available for the selected configuration.`;
  }

  const selectedOptions: CanonicalSelectedOption[] = evalResult.matchedOptions.map((opt, idx) => ({
    category: opt.rawCategory || opt.category,
    name: opt.name,
    extraPrice: roundMoney(opt.extraPrice),
    ...(idx === 0
      ? {
          variantId,
          sku,
          regularUnitPrice: pricing.regularUnitPrice,
          finalUnitPrice: pricing.finalUnitPrice,
        }
      : opt.sku
        ? { sku: opt.sku }
        : {}),
  }));

  const variantLabel = Object.entries(selectedAttributes)
    .map(([cat, val]) => `${cat}: ${val}`)
    .join(" • ");

  // Build rich UI group states for buttons / dropdowns / swatches
  const allCandidates = enumerateCandidateCombinations(schema);
  const groups: AttributeGroupUIState[] = schema.groups.map((group) => {
    const selectedValue = selectedAttributes[group.category] ?? null;
    const optionStates: AttributeOptionUIState[] = group.options.map((opt) => {
      const isSelected = normalizeKey(selectedValue) === opt.nameKey;
      const hypByKey = { ...effectiveByKey, [group.categoryKey]: opt.name };
      const hypEval = evaluateKeySelection(schema, hypByKey, allowMarketplaceSourcing);

      let hasAnyValidCombination = false;
      let hasAnyInStockCombination = false;
      for (const cand of allCandidates) {
        if (normalizeKey(cand[group.categoryKey]) !== opt.nameKey) continue;
        const cEval = evaluateKeySelection(schema, cand, allowMarketplaceSourcing);
        if (cEval.exists) {
          hasAnyValidCombination = true;
          if (cEval.isAvailable && cEval.inStock) {
            hasAnyInStockCombination = true;
            break;
          }
        }
      }

      const isDisabled = !opt.isAvailable || !hasAnyValidCombination || (!allowMarketplaceSourcing && !hasAnyInStockCombination);
      const statusLabel: AttributeOptionUIState["statusLabel"] = !hasAnyValidCombination || !opt.isAvailable
        ? "Unavailable"
        : !hasAnyInStockCombination
          ? "Out of Stock"
          : null;

      return {
        id: opt.id,
        category: group.category,
        categoryKey: group.categoryKey,
        name: opt.name,
        extraPrice: opt.extraPrice,
        priceOverride: opt.priceOverride,
        offerPrice: opt.offerPrice,
        sku: opt.sku,
        imageUrl: opt.imageUrl,
        isSelected,
        existsWithCurrentSelection: hypEval.exists,
        inStockWithCurrentSelection: hypEval.isAvailable && hypEval.inStock,
        hasAnyValidCombination,
        hasAnyInStockCombination,
        isDisabled,
        statusLabel,
      };
    });

    return {
      category: group.category,
      categoryKey: group.categoryKey,
      selectedValue,
      options: optionStates,
    };
  });

  return {
    productId: schema.productId,
    sourceProductId: schema.sourceProductId,
    hasVariants: schema.hasVariants,
    variantId,
    cartLineId,
    selectedAttributes,
    selectedOptions,
    variantLabel,
    isValidSelection,
    validationError,
    isAvailable: isValidSelection && evalResult.isAvailable,
    inStock: isValidSelection && evalResult.inStock,
    stockQuantity,
    maxPurchaseQuantity,
    clampedQuantity,
    sku,
    media: {
      imageUrl: variantImageUrl,
      imageIndex,
    },
    pricing,
    groups,
  };
}

/* -------------------------------------------------------------------------- */
/* CART ITEM & ORDER DISPLAY FORMATTERS                                       */
/* -------------------------------------------------------------------------- */

/**
 * Formats any `selectedOptions` value (Record<string, string>, CanonicalSelectedOption[],
 * or legacy nested objects) into a clean human-readable label (never "[object Object]").
 */
export function formatSelectedVariantLabel(
  selectedOptions: unknown,
  separator = " • "
): string {
  if (!selectedOptions) return "";

  if (Array.isArray(selectedOptions)) {
    return selectedOptions
      .map((entry) => {
        if (!entry || typeof entry !== "object") return "";
        const rec = entry as Record<string, unknown>;
        const cat = String(rec.category ?? "").trim();
        const name = String(rec.name ?? rec.value ?? "").trim();
        if (!name || name === "[object Object]") return "";
        return cat ? `${cat}: ${name}` : name;
      })
      .filter(Boolean)
      .join(separator);
  }

  if (typeof selectedOptions === "object") {
    const rec = selectedOptions as Record<string, unknown>;
    if (typeof rec.name === "string" && typeof rec.category === "string") {
      return `${rec.category}: ${rec.name}`;
    }
    return Object.entries(rec)
      .map(([cat, rawVal]) => {
        let val = "";
        if (typeof rawVal === "string" || typeof rawVal === "number") {
          val = String(rawVal).trim();
        } else if (rawVal && typeof rawVal === "object") {
          const vRec = rawVal as Record<string, unknown>;
          val = String(vRec.name ?? vRec.label ?? vRec.value ?? "").trim();
        }
        if (!val || val === "[object Object]") return "";
        return `${cat}: ${val}`;
      })
      .filter(Boolean)
      .join(separator);
  }

  return "";
}

/**
 * Extracts variant SKU from an OrderItem's `selectedOptions` JSON snapshot if present.
 */
export function extractSelectedVariantMeta(selectedOptions: unknown): {
  label: string;
  sku: string | null;
  variantId: string | null;
} {
  const label = formatSelectedVariantLabel(selectedOptions);
  let sku: string | null = null;
  let variantId: string | null = null;

  if (Array.isArray(selectedOptions)) {
    for (const item of selectedOptions) {
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        if (!sku && typeof rec.sku === "string" && rec.sku.trim()) sku = rec.sku.trim();
        if (!variantId && typeof rec.variantId === "string" && rec.variantId.trim()) {
          variantId = rec.variantId.trim();
        }
      }
    }
  }

  return { label, sku, variantId };
}

/**
 * Converts any cart item's variant fields into a clean `CanonicalSelectedOption[]`
 * array suitable for `/api/shop/pricing` and `/api/shop/orders`.
 */
export function toApiSelectedOptionsArray(cartItem: Record<string, any>): CanonicalSelectedOption[] {
  if (Array.isArray(cartItem?.selectedOptionsList) && cartItem.selectedOptionsList.length > 0) {
    return cartItem.selectedOptionsList
      .filter((o: any) => o && o.category && o.name && o.name !== "[object Object]")
      .map((o: any) => ({
        category: String(o.category).trim(),
        name: String(o.name).trim(),
        extraPrice: nonNegativeNumber(o.extraPrice, 0),
        ...(o.variantId ? { variantId: String(o.variantId) } : {}),
        ...(o.sku ? { sku: String(o.sku) } : {}),
      }));
  }

  const raw = cartItem?.selectedOptions ?? cartItem?.selectedOption ?? cartItem?.selectedLens;
  if (!raw) return [];

  if (Array.isArray(raw)) {
    return raw
      .filter((o: any) => o && o.category && o.name && String(o.name) !== "[object Object]")
      .map((o: any) => ({
        category: String(o.category).trim(),
        name: String(o.name).trim(),
        extraPrice: nonNegativeNumber(o.extraPrice, 0),
        ...(o.variantId ? { variantId: String(o.variantId) } : {}),
        ...(o.sku ? { sku: String(o.sku) } : {}),
      }));
  }

  if (typeof raw === "object") {
    const rec = raw as Record<string, unknown>;
    if (typeof rec.name === "string" && rec.name !== "[object Object]") {
      return [
        {
          category: String(rec.category ?? "Option").trim(),
          name: rec.name.trim(),
          extraPrice: nonNegativeNumber(rec.extraPrice ?? rec.price, 0),
        },
      ];
    }
    const out: CanonicalSelectedOption[] = [];
    for (const [cat, val] of Object.entries(rec)) {
      if (typeof val === "string" && val.trim() && val !== "[object Object]") {
        out.push({ category: cat.trim(), name: val.trim(), extraPrice: 0 });
      } else if (val && typeof val === "object") {
        const vRec = val as Record<string, unknown>;
        const name = String(vRec.name ?? vRec.label ?? vRec.value ?? "").trim();
        if (name && name !== "[object Object]") {
          out.push({
            category: String(vRec.category ?? cat).trim(),
            name,
            extraPrice: nonNegativeNumber(vRec.extraPrice ?? vRec.price, 0),
          });
        }
      }
    }
    return out;
  }

  return [];
}

/**
 * Builds an authoritative, normalized cart item payload from a `ResolvedVariantContract`
 * or repairs a legacy/theme cart item entering `ContextProvider.addToCart`.
 */
export function buildCanonicalCartItem(
  rawProduct: Record<string, any>,
  resolved?: ResolvedVariantContract,
  quantityToAdd = 1
): Record<string, any> {
  const cleanId = extractCleanEntityId(
    rawProduct.baseProductId || rawProduct.marketplaceListingId || rawProduct.id
  );

  // If caller did not pass a ResolvedVariantContract, resolve it authoritatively now!
  const contract =
    resolved ||
    resolveVariantSelection(
      { ...rawProduct, id: cleanId },
      rawProduct.selectedAttributes ??
        rawProduct.selectedOptions ??
        rawProduct.selectedOption ??
        rawProduct.selectedLens,
      quantityToAdd
    );

  const hasConfiguredVariants = contract.hasVariants;
  // Preserve non-variant legacy items cleanly while repairing any broken variant shapes
  const finalPrice = hasConfiguredVariants
    ? contract.pricing.finalUnitPrice
    : roundMoney(
        finiteNumberOrNull(rawProduct.finalPrice) ??
          contract.pricing.finalUnitPrice
      );
  const sellingPrice = hasConfiguredVariants
    ? contract.pricing.regularUnitPrice
    : roundMoney(
        finiteNumberOrNull(rawProduct.sellingPrice) ??
          contract.pricing.regularUnitPrice
      );

  const safeQty = Math.max(1, Math.floor(nonNegativeNumber(quantityToAdd, 1)));

  return {
    ...rawProduct,
    id: cleanId || rawProduct.id,
    marketplaceListingId: cleanId || rawProduct.marketplaceListingId || rawProduct.id,
    variantId: contract.variantId,
    cartItemId: contract.cartLineId,
    sku: contract.sku,
    variantLabel: contract.variantLabel || null,
    variantImage: contract.media.imageUrl || null,
    selectedOptions: contract.hasVariants ? { ...contract.selectedAttributes } : {},
    selectedAttributes: contract.hasVariants ? { ...contract.selectedAttributes } : {},
    selectedOptionsList: contract.selectedOptions,
    finalPrice,
    sellingPrice,
    regularUnitPrice: sellingPrice,
    unitDiscount: roundMoney(Math.max(0, sellingPrice - finalPrice)),
    maxQuantity: contract.stockQuantity !== null ? contract.maxPurchaseQuantity : undefined,
    quantity:
      contract.stockQuantity !== null && contract.maxPurchaseQuantity > 0
        ? Math.min(safeQty, contract.maxPurchaseQuantity)
        : safeQty,
  };
}

/**
 * Decrements variant-specific stock inside a `Product.option` or `marketplaceListings.option`
 * array (and `categoryAttributes.variantCombinations` if present) during an atomic order transaction.
 */
export function decrementVariantStockInOptions(
  rawOption: unknown,
  selectedOptions: Array<{ category: string; name: string }>,
  quantityToDeduct: number
): {
  updatedOption: unknown[];
  variantStockExceeded: boolean;
  matchedVariant: boolean;
  insufficientDetail?: string;
} {
  const optionsArr = parseJsonArraySafely(rawOption);
  if (optionsArr.length === 0 || !selectedOptions?.length || quantityToDeduct <= 0) {
    return { updatedOption: optionsArr, variantStockExceeded: false, matchedVariant: false };
  }

  let variantStockExceeded = false;
  let matchedVariant = false;
  let insufficientDetail: string | undefined;

  const selectedKeyMap: Record<string, string> = {};
  for (const sel of selectedOptions) {
    if (sel?.category && sel?.name) {
      selectedKeyMap[normalizeKey(sel.category)] = normalizeKey(sel.name);
    }
  }
  const targetSig = buildCanonicalSignatureFromKeyMap(selectedKeyMap);

  const updatedOption = optionsArr.map((entry) => {
    if (!entry || typeof entry !== "object") return entry;
    const rec = { ...(entry as Record<string, any>) };

    // Explicit combination record inside `option`
    if (rec.kind === "combination" || (rec.attributes && typeof rec.attributes === "object")) {
      const comboMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(rec.attributes || {})) {
        comboMap[normalizeKey(k)] = normalizeKey(v);
      }
      if (buildCanonicalSignatureFromKeyMap(comboMap) === targetSig) {
        matchedVariant = true;
        const currentQty = finiteNumberOrNull(rec.quantity ?? rec.stock);
        if (currentQty !== null) {
          if (currentQty < quantityToDeduct) {
            variantStockExceeded = true;
            insufficientDetail = `Available: ${currentQty}, Requested: ${quantityToDeduct}`;
          }
          const nextQty = Math.max(0, Math.floor(currentQty) - quantityToDeduct);
          if ("stock" in rec && !("quantity" in rec)) rec.stock = nextQty;
          else rec.quantity = nextQty;
          if ("isAvailable" in rec || nextQty === 0) {
            rec.isAvailable = nextQty > 0;
          }
        }
      }
      return rec;
    }

    // Flat VariantOptionItem record
    const catKey = normalizeKey(rec.category ?? rec.group ?? "Option");
    const nameKey = normalizeKey(rec.name ?? rec.label ?? rec.value);
    if (selectedKeyMap[catKey] && selectedKeyMap[catKey] === nameKey) {
      matchedVariant = true;
      const currentQty = finiteNumberOrNull(rec.quantity ?? rec.stock);
      if (currentQty !== null) {
        if (currentQty < quantityToDeduct) {
          variantStockExceeded = true;
          insufficientDetail = `Option "${rec.category}: ${rec.name}" only has ${currentQty} unit(s) remaining (requested ${quantityToDeduct}).`;
        }
        const nextQty = Math.max(0, Math.floor(currentQty) - quantityToDeduct);
        if ("stock" in rec && !("quantity" in rec)) rec.stock = nextQty;
        else rec.quantity = nextQty;
        if ("isAvailable" in rec || nextQty === 0) {
          rec.isAvailable = nextQty > 0;
        }
      }
    }
    return rec;
  });

  return { updatedOption, variantStockExceeded, matchedVariant, insufficientDetail };
}
