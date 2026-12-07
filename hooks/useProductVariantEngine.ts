"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  parseProductVariantSchema,
  getDefaultVariantSelection,
  normalizeSelectionInputToKeyMap,
  selectVariantAttribute,
  resolveVariantSelection,
  buildCanonicalCartItem,
  extractCleanEntityId,
  ResolvedVariantContract,
} from "@/lib/products/variant-engine";

export interface UseProductVariantEngineOptions {
  /** Optional initial variant selection (e.g. passed from PDP into Quick Buy) */
  initialOptions?: Record<string, string> | unknown;
  /** Initial quantity (defaults to 1) */
  initialQuantity?: number;
  /** Modal/Drawer open flag — resets cleanly on close -> open transition without mid-session re-render resets */
  isOpen?: boolean;
  /** Whether Ghuba Marketplace central sourcing allows ordering 0-stock items */
  allowMarketplaceSourcing?: boolean;
  /** Current cart array from ContextProvider for computing active variant count in cart */
  cart?: Array<Record<string, any>>;
}

interface InternalSelectionState {
  productId: string;
  attributes: Record<string, string>;
  quantity: number;
}

export function useProductVariantEngine(
  product: Record<string, any> | null | undefined,
  options: UseProductVariantEngineOptions = {}
) {
  const {
    initialOptions,
    initialQuantity = 1,
    isOpen = true,
    allowMarketplaceSourcing = false,
    cart = [],
  } = options;

  const cleanProductId = useMemo(
    () =>
      product
        ? extractCleanEntityId(
            product.baseProductId ||
              product.marketplaceListingId ||
              product.listingId ||
              product.id ||
              product._id
          )
        : "",
    [product]
  );

  const schema = useMemo(
    () => (product ? parseProductVariantSchema(product) : parseProductVariantSchema({})),
    [product]
  );

  const computeInitialSelection = useCallback(
    (targetSchema = schema, rawInit = initialOptions): Record<string, string> => {
      if (!targetSchema.hasVariants) return {};
      const defaults = getDefaultVariantSelection(targetSchema, allowMarketplaceSourcing);
      if (!rawInit) return defaults;
      const normalizedInit = normalizeSelectionInputToKeyMap(rawInit, targetSchema);
      if (Object.keys(normalizedInit).length === 0) return defaults;

      // Apply each valid initial option onto defaults via selectVariantAttribute so invalid combinations never leak
      let current = { ...defaults };
      for (const group of targetSchema.groups) {
        const requestedVal = normalizedInit[group.categoryKey];
        if (requestedVal) {
          current = selectVariantAttribute(
            targetSchema,
            current,
            group.category,
            requestedVal,
            allowMarketplaceSourcing
          );
        }
      }
      return current;
    },
    [schema, initialOptions, allowMarketplaceSourcing]
  );

  const [state, setState] = useState<InternalSelectionState>(() => ({
    productId: cleanProductId,
    attributes: computeInitialSelection(schema, initialOptions),
    quantity: Math.max(1, initialQuantity),
  }));

  const wasOpenRef = useRef<boolean>(isOpen);
  const lastProductIdRef = useRef<string>(cleanProductId);

  // Reset ONLY when:
  //   1. `isOpen` transitions from false -> true (reopening Quick Buy / Quick View)
  //   2. `cleanProductId` changes (switching from Product A to Product B)
  // Never reset on unrelated parent re-renders or inline object references!
  useEffect(() => {
    const openedNow = isOpen && !wasOpenRef.current;
    const productChanged = cleanProductId !== lastProductIdRef.current;

    wasOpenRef.current = isOpen;
    lastProductIdRef.current = cleanProductId;

    if ((openedNow || productChanged) && cleanProductId) {
      setState({
        productId: cleanProductId,
        attributes: computeInitialSelection(schema, initialOptions),
        quantity: Math.max(1, initialQuantity),
      });
    }
  }, [isOpen, cleanProductId, schema, initialOptions, initialQuantity, computeInitialSelection]);

  // Synchronous render-time isolation: if product switched on THIS render frame before useEffect runs,
  // immediately use the new product's valid initial selection so Product A state NEVER leaks into Product B!
  const effectiveAttributes =
    state.productId === cleanProductId
      ? state.attributes
      : computeInitialSelection(schema, initialOptions);

  const effectiveRequestedQty =
    state.productId === cleanProductId ? state.quantity : Math.max(1, initialQuantity);

  const resolved: ResolvedVariantContract = useMemo(() => {
    if (!product) {
      return resolveVariantSelection({}, {}, 1, { allowMarketplaceSourcing });
    }
    return resolveVariantSelection(product, effectiveAttributes, effectiveRequestedQty, {
      allowMarketplaceSourcing,
    });
  }, [product, effectiveAttributes, effectiveRequestedQty, allowMarketplaceSourcing]);

  // Keep quantity clamped if switching to a variant with lower stock (e.g. qty=5 on Small -> switch to Large with stock=2)
  useEffect(() => {
    if (
      state.productId === cleanProductId &&
      resolved.maxPurchaseQuantity > 0 &&
      state.quantity > resolved.maxPurchaseQuantity
    ) {
      setState((prev) =>
        prev.productId === cleanProductId
          ? { ...prev, quantity: resolved.maxPurchaseQuantity }
          : prev
      );
    }
  }, [cleanProductId, resolved.maxPurchaseQuantity, state.productId, state.quantity]);

  // Always hold synchronous ref to latest resolved contract for rapid event handlers
  const latestResolvedRef = useRef<ResolvedVariantContract>(resolved);
  latestResolvedRef.current = resolved;

  const selectAttribute = useCallback(
    (category: string, value: string) => {
      setState((prev) => {
        const baseAttrs =
          prev.productId === cleanProductId
            ? prev.attributes
            : computeInitialSelection(schema, initialOptions);
        const nextAttrs = selectVariantAttribute(
          schema,
          baseAttrs,
          category,
          value,
          allowMarketplaceSourcing
        );
        const nextResolved = product
          ? resolveVariantSelection(product, nextAttrs, prev.quantity, {
              allowMarketplaceSourcing,
            })
          : null;
        const clampedQty =
          nextResolved && nextResolved.maxPurchaseQuantity > 0
            ? Math.min(prev.quantity, nextResolved.maxPurchaseQuantity)
            : Math.max(1, prev.quantity);

        return {
          productId: cleanProductId,
          attributes: nextAttrs,
          quantity: clampedQty,
        };
      });
    },
    [cleanProductId, schema, initialOptions, allowMarketplaceSourcing, product]
  );

  const setQuantity = useCallback(
    (nextOrUpdater: number | ((prevQty: number) => number)) => {
      setState((prev) => {
        const currentQty = prev.productId === cleanProductId ? prev.quantity : 1;
        const rawNext =
          typeof nextOrUpdater === "function" ? nextOrUpdater(currentQty) : nextOrUpdater;
        const maxQty = latestResolvedRef.current.maxPurchaseQuantity;
        const clamped =
          maxQty > 0
            ? Math.max(1, Math.min(Math.floor(rawNext) || 1, maxQty))
            : Math.max(1, Math.floor(rawNext) || 1);
        return {
          productId: cleanProductId,
          attributes:
            prev.productId === cleanProductId
              ? prev.attributes
              : computeInitialSelection(schema, initialOptions),
          quantity: clamped,
        };
      });
    },
    [cleanProductId, computeInitialSelection, schema, initialOptions]
  );

  // Active quantity in Cart matching THIS exact resolved variant
  const matchingCartItem = useMemo(() => {
    if (!Array.isArray(cart) || !cleanProductId) return null;
    return (
      cart.find((item) => {
        const itemCleanId = extractCleanEntityId(
          item.baseProductId || item.marketplaceListingId || item.id
        );
        if (itemCleanId !== cleanProductId) return false;
        if (item.variantId && item.variantId === resolved.variantId) return true;
        if (item.cartItemId && item.cartItemId === resolved.cartLineId) return true;
        if (!resolved.hasVariants) {
          const itemOpts = item.selectedOptions;
          return !itemOpts || Object.keys(itemOpts).length === 0;
        }
        const itemKeyMap = normalizeSelectionInputToKeyMap(
          item.selectedAttributes ?? item.selectedOptions ?? item.selectedOption,
          schema
        );
        return schema.groups.every(
          (g) =>
            itemKeyMap[g.categoryKey]?.toLowerCase() ===
            resolved.selectedAttributes[g.category]?.toLowerCase()
        );
      }) || null
    );
  }, [cart, cleanProductId, resolved, schema]);

  const activeCartQuantity = matchingCartItem?.quantity || 0;

  const allProductLinesInCart = useMemo(() => {
    if (!Array.isArray(cart) || !cleanProductId) return [];
    return cart.filter((item) => {
      const itemCleanId = extractCleanEntityId(
        item.baseProductId || item.marketplaceListingId || item.id
      );
      return itemCleanId === cleanProductId;
    });
  }, [cart, cleanProductId]);

  const buildCartPayload = useCallback(
    (qtyOverride?: number) => {
      if (!product) return null;
      const currentContract = latestResolvedRef.current;
      return buildCanonicalCartItem(
        product,
        currentContract,
        qtyOverride ?? currentContract.clampedQuantity
      );
    },
    [product]
  );

  return {
    schema,
    resolved,
    selectedAttributes: resolved.selectedAttributes,
    quantity: resolved.clampedQuantity,
    selectAttribute,
    setQuantity,
    matchingCartItem,
    activeCartQuantity,
    allProductLinesInCart,
    buildCartPayload,
  };
}

export default useProductVariantEngine;
