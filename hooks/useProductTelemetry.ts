/**
 * hooks/useProductTelemetry.ts
 *
 * React Hook for seamless, performant product telemetry:
 * - Viewport intersection observer for accurate impressions (1s dwell, 50% visibility).
 * - Click, view, share, cart, and inquiry tracking.
 */

import { useEffect, useRef, useCallback } from "react";
import { tracker } from "@/lib/analytics/tracker";
import { InteractionChannel } from "@/lib/analytics/types";

export interface ProductTelemetryContext {
  marketplaceListingId?: string;
  listingId?: string;
  productId?: string | null;
  companyId?: string | null;
  channel?: InteractionChannel;
  sourceSection?: string;
}

function resolveContext(context: ProductTelemetryContext) {
  return {
    marketplaceListingId: context.marketplaceListingId || context.listingId || undefined,
    productId: context.productId || undefined,
    companyId: context.companyId || undefined,
    channel: context.channel,
    sourceSection: context.sourceSection,
  };
}

// Shared IntersectionObserver for high performance across large grids
let sharedObserver: IntersectionObserver | null = null;
const observedElements = new WeakMap<
  Element,
  {
    context: ProductTelemetryContext;
    enterTime?: number;
    dwellTimer?: any;
  }
>();

function getOrCreateObserver(): IntersectionObserver | null {
  if (typeof window === "undefined" || !("IntersectionObserver" in window)) {
    return null;
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const data = observedElements.get(entry.target);
          if (!data) return;

          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            // Started viewing
            if (!data.dwellTimer) {
              data.dwellTimer = setTimeout(() => {
                // Met 1-second continuous visibility threshold
                const resolved = resolveContext(data.context);
                tracker.track({
                  eventType: "PRODUCT_IMPRESSION",
                  marketplaceListingId: resolved.marketplaceListingId,
                  productId: resolved.productId,
                  companyId: resolved.companyId,
                  channel: resolved.channel,
                  sourceSection: resolved.sourceSection || "catalog_grid",
                });
                data.dwellTimer = null;
                // Unobserve since impression has been tracked to eliminate observer overhead on future scrolls
                if (sharedObserver) {
                  sharedObserver.unobserve(entry.target);
                }
                observedElements.delete(entry.target);
              }, 1000);
            }
          } else {
            // Scrolled out before meeting dwell threshold
            if (data.dwellTimer) {
              clearTimeout(data.dwellTimer);
              data.dwellTimer = null;
            }
          }
        });
      },
      {
        threshold: [0.5],
      }
    );
  }
  return sharedObserver;
}

export function useProductTelemetry() {
  const currentObservedNode = useRef<HTMLElement | null>(null);

  // Ensure element is unobserved on unmount
  useEffect(() => {
    return () => {
      const node = currentObservedNode.current;
      if (node) {
        if (sharedObserver) {
          sharedObserver.unobserve(node);
        }
        const data = observedElements.get(node);
        if (data?.dwellTimer) {
          clearTimeout(data.dwellTimer);
        }
        observedElements.delete(node);
        currentObservedNode.current = null;
      }
    };
  }, []);

  /**
   * Ref callback to observe a product card's impression with automatic unobserve cleanup.
   */
  const observeImpression = useCallback(
    (context: ProductTelemetryContext) => (node: HTMLElement | null) => {
      const observer = getOrCreateObserver();

      // If the node changed or unmounted, unobserve previous node
      if (currentObservedNode.current && currentObservedNode.current !== node) {
        if (observer) {
          observer.unobserve(currentObservedNode.current);
        }
        const prevData = observedElements.get(currentObservedNode.current);
        if (prevData?.dwellTimer) {
          clearTimeout(prevData.dwellTimer);
        }
        observedElements.delete(currentObservedNode.current);
      }

      currentObservedNode.current = node;

      if (node && observer) {
        observedElements.set(node, { context });
        observer.observe(node);
      }
    },
    []
  );

  /**
   * Records a product card click.
   */
  const trackCardClick = useCallback(
    (context: ProductTelemetryContext, extraMeta?: Record<string, any>) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "PRODUCT_CARD_CLICK",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: r.sourceSection,
        metadata: extraMeta,
      });
    },
    []
  );

  /**
   * Records a product detail page view.
   */
  const trackProductView = useCallback(
    (context: ProductTelemetryContext, extraMeta?: Record<string, any>) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "PRODUCT_VIEW",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: "product_detail_page",
        metadata: extraMeta,
      });
    },
    []
  );

  /**
   * Records an add-to-cart action.
   */
  const trackAddToCart = useCallback(
    (context: ProductTelemetryContext, quantity = 1, price?: number) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "PRODUCT_ADD_TO_CART",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: r.sourceSection,
        metadata: { quantity, price },
      });
    },
    []
  );

  /**
   * Records a WhatsApp contact conversion click.
   */
  const trackWhatsAppClick = useCallback(
    (context: ProductTelemetryContext) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "WHATSAPP_CLICK",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel || "WHATSAPP",
        sourceSection: r.sourceSection,
      });
    },
    []
  );

  /**
   * Records a share action.
   */
  const trackShare = useCallback(
    (context: ProductTelemetryContext, shareMethod = "native") => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "PRODUCT_SHARE",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: r.sourceSection,
        metadata: { shareMethod },
      });
    },
    []
  );

  /**
   * Records an inquiry or schedule showing submission.
   */
  const trackInquiry = useCallback(
    (context: ProductTelemetryContext, inquiryType: "inquiry" | "showing") => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "PRODUCT_INQUIRY",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        metadata: { inquiryType },
      });
    },
    []
  );

  /**
   * Records variant, size, or color option selection.
   */
  const trackVariantSelect = useCallback(
    (
      context: ProductTelemetryContext,
      variant: { category: string; name: string; extraPrice?: number }
    ) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "PRODUCT_VARIANT_SELECT",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: r.sourceSection || "variant_selector",
        metadata: variant,
      });
    },
    []
  );

  /**
   * Records image gallery interaction (thumbnail switch, zoom, lightbox).
   */
  const trackGalleryInteraction = useCallback(
    (
      context: ProductTelemetryContext,
      details: { action: "image_change" | "zoom" | "lightbox"; imageIndex?: number; imageUrl?: string }
    ) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "PRODUCT_GALLERY_INTERACTION",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: r.sourceSection || "gallery",
        metadata: details,
      });
    },
    []
  );

  /**
   * Records an attempted add to cart action (e.g. before validation or if validation fails).
   */
  const trackAddToCartAttempt = useCallback(
    (
      context: ProductTelemetryContext,
      details: { quantity?: number; price?: number; selectedOptions?: any; error?: string }
    ) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "PRODUCT_ADD_TO_CART_ATTEMPT",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: r.sourceSection,
        metadata: details,
      });
    },
    []
  );

  /**
   * Records a cart quantity modification.
   */
  const trackQuantityChange = useCallback(
    (
      context: ProductTelemetryContext,
      details: { previousQuantity: number; newQuantity: number; action: "increase" | "decrease" }
    ) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "CART_QUANTITY_CHANGE",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: r.sourceSection || "cart",
        metadata: details,
      });
    },
    []
  );

  /**
   * Records a product removal from cart.
   */
  const trackCartRemoval = useCallback(
    (context: ProductTelemetryContext, details?: Record<string, any>) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "PRODUCT_REMOVE_FROM_CART",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: r.sourceSection || "cart",
        metadata: details,
      });
    },
    []
  );

  /**
   * Records checkout initiation.
   */
  const trackCheckoutStarted = useCallback(
    (
      context: ProductTelemetryContext,
      details?: { orderTotal?: number; itemCount?: number; cartItems?: any[] }
    ) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "CHECKOUT_STARTED",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: r.sourceSection || "checkout",
        metadata: details,
      });
    },
    []
  );

  /**
   * Records wishlist addition or removal.
   */
  const trackWishlistToggle = useCallback(
    (context: ProductTelemetryContext, isAdded: boolean) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: isAdded ? "PRODUCT_WISHLIST_ADD" : "PRODUCT_WISHLIST_REMOVE",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: r.sourceSection || "wishlist",
      });
    },
    []
  );

  /**
   * Records product description or technical specifications expansion.
   */
  const trackDescriptionExpand = useCallback(
    (context: ProductTelemetryContext) => {
      const r = resolveContext(context);
      tracker.track({
        eventType: "PRODUCT_DESCRIPTION_EXPAND",
        marketplaceListingId: r.marketplaceListingId,
        productId: r.productId,
        companyId: r.companyId,
        channel: r.channel,
        sourceSection: "product_description",
      });
    },
    []
  );

  return {
    observeImpression,
    trackCardClick,
    trackProductView,
    trackAddToCart,
    trackAddToCartAttempt,
    trackVariantSelect,
    trackGalleryInteraction,
    trackQuantityChange,
    trackCartRemoval,
    trackCheckoutStarted,
    trackWishlistToggle,
    trackDescriptionExpand,
    trackWhatsAppClick,
    trackShare,
    trackInquiry,
  };
}
