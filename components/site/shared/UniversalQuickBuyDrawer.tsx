"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { toast } from "react-hot-toast";
import {
  HiXMark,
  HiShieldCheck,
  HiBolt,
  HiCheckBadge,
  HiCheckCircle,
  HiArrowPath,
  HiBuildingStorefront,
  HiCreditCard,
  HiTruck,
  HiDevicePhoneMobile,
  HiShoppingBag,
} from "react-icons/hi2";
import { resolveProductMedia } from "@/lib/product-media-resolver";
import { tracker } from "@/lib/analytics/tracker";
import { InteractionEventType, InteractionChannel } from "@/lib/analytics/types";
import { computeDigitalAwareShipping } from "@/lib/shop/digital-checkout";
import { useStateContext } from "@/contexts/ContextProvider";
import { useStoreContext } from "@/contexts/StoreContext";
import { useProductVariantEngine } from "@/hooks/useProductVariantEngine";
import { ProductVariantSelector } from "@/components/site/shared/ProductVariantSelector";

export interface UniversalQuickBuyProduct {
  id: string;
  productId?: string | null;
  sku?: string | null;
  name: string;
  price?: number;
  finalPrice?: number | null;
  sellingPrice?: number;
  discount?: number | null;
  isOnOffer?: boolean;
  isFlashDeal?: boolean;
  isDiscounted?: boolean;
  startDealDate?: Date | string | null;
  endDealDate?: Date | string | null;
  pricingTiers?: any[];
  quantity?: number;
  isAvailable?: boolean;
  listingMarketStatus?: string;
  option?: any;
  options?: any;
  color?: string[];
  size?: string[];
  weight?: string[];
  material?: string[];
  categoryAttributes?: any;
  images?: any[];
  media?: any;
  companyId?: string | null;
  company?: {
    id: string;
    slug?: string;
    name: string;
    contactPhone?: string;
  };
  seller?: {
    id: string;
    slug?: string;
    name: string;
    contactPhone?: string;
    isVerified?: boolean;
  };
  currency?: string;
}

interface UniversalQuickBuyDrawerProps {
  isOpen: boolean;
  product: UniversalQuickBuyProduct | null;
  onClose: () => void;
  storeId?: string | null;
  storeSlug?: string | null;
  isMarketplace?: boolean;
  initialOptions?: Record<string, string>;
  source?: string;
}

interface AvailableMethod {
  id: string;
  provider: string;
  name: string;
  description: string;
  badge?: string;
  iconType: string;
  ownership: string;
  isDefault?: boolean;
}

const DEFAULT_LOCATIONS = [
  "Nairobi CBD",
  "Westlands",
  "Kilimani / Kileleshwa",
  "Eastlands",
  "Karen / Langata",
  "Mombasa Road / Syokimau",
  "Thika Road / Kasarani",
  "Upcountry / Courier",
];

export const UniversalQuickBuyDrawer: React.FC<UniversalQuickBuyDrawerProps> = ({
  isOpen,
  product,
  onClose,
  storeId,
  storeSlug,
  isMarketplace = false,
  initialOptions,
  source = "UNIVERSAL_QUICK_BUY",
}) => {
  const { cart, addToCart } = useStateContext();
  const storeCtx = useStoreContext();

  const [mounted, setMounted] = useState<boolean>(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>("mpesa");
  const [availableMethods, setAvailableMethods] = useState<AvailableMethod[]>([]);
  const [loadingMethods, setLoadingMethods] = useState<boolean>(true);
  const [useBagPricing, setUseBagPricing] = useState<boolean>(false);

  // Authoritative shared variant & pricing engine (single source of truth shared with PDP & server)
  const {
    resolved,
    quantity,
    selectAttribute,
    setQuantity,
    activeCartQuantity,
    buildCartPayload,
  } = useProductVariantEngine(product, {
    initialOptions,
    isOpen,
    allowMarketplaceSourcing: isMarketplace,
    cart,
  });

  // SSR portal safety
  useEffect(() => {
    setMounted(true);
  }, []);

  // Prevent background scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  // Customer form
  const [customerName, setCustomerName] = useState<string>("");
  const [mpesaPhone, setMpesaPhone] = useState<string>("");
  const [customerEmail, setCustomerEmail] = useState<string>("");
  const [deliveryType, setDeliveryType] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [selectedLocation, setSelectedLocation] = useState<string>("Nairobi CBD");
  const [deliveryNotes, setDeliveryNotes] = useState<string>("");

  // Transaction state
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [paymentPending, setPaymentPending] = useState<boolean>(false);
  const [paymentConfirmed, setPaymentConfirmed] = useState<boolean>(false);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [createdTrackingNumber, setCreatedTrackingNumber] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(60);
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");

  // Promo code & free-claim state
  const [promoCodeInput, setPromoCodeInput] = useState<string>("");
  const [promoValidating, setPromoValidating] = useState<boolean>(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    name: string;
    discountAmount: number;
    finalAmount: number;
    isFreeOrder: boolean;
  } | null>(null);

  const effectiveCompanyId = useMemo(() => {
    return (
      storeId ||
      product?.companyId ||
      product?.company?.id ||
      product?.seller?.id ||
      storeCtx?.storeFormData?.id ||
      null
    );
  }, [storeId, product?.companyId, product?.company?.id, product?.seller?.id, storeCtx?.storeFormData?.id]);

  const effectiveStoreSlugOrId = useMemo(() => {
    return (
      storeSlug ||
      product?.company?.slug ||
      product?.seller?.slug ||
      storeCtx?.storeFormData?.slug ||
      effectiveCompanyId ||
      null
    );
  }, [storeSlug, product?.company?.slug, product?.seller?.slug, storeCtx?.storeFormData?.slug, effectiveCompanyId]);

  const currency = product?.currency || storeCtx?.storeFormData?.currency || "KES";

  const productBagItems = useMemo(() => {
    const targetId = resolved.productId || product?.id;
    if (!targetId || !Array.isArray(cart)) return [];
    return cart.filter((c: any) => {
      const cid = c.marketplaceListingId || c.baseProductId || c.id;
      return String(cid || "") === String(targetId);
    });
  }, [cart, resolved.productId, product?.id]);

  const isUsingBagItems = useBagPricing && productBagItems.length > 0;
  const bagUnitsCount = useMemo(
    () => productBagItems.reduce((sum: number, c: any) => sum + Math.max(1, Number(c.quantity) || 1), 0),
    [productBagItems]
  );

  // Authoritative Dynamic Totals derived directly from `resolved.pricing` (or active bag items once user clicks Add Selected to Cart)
  const dynamicPricing = useMemo(() => {
    const bagRegularSubtotal = productBagItems.reduce(
      (sum: number, c: any) =>
        sum +
        Number(c.sellingPrice ?? c.regularPrice ?? c.finalPrice ?? c.price ?? 0) *
          Math.max(1, Number(c.quantity) || 1),
      0
    );
    const bagSubtotal = productBagItems.reduce(
      (sum: number, c: any) =>
        sum + Number(c.finalPrice ?? c.sellingPrice ?? c.price ?? 0) * Math.max(1, Number(c.quantity) || 1),
      0
    );
    const bagOfferSavings = Math.max(0, bagRegularSubtotal - bagSubtotal);

    const regularUnitPrice = resolved.pricing.regularUnitPrice;
    const unitPrice = resolved.pricing.finalUnitPrice;
    const unitDiscount = resolved.pricing.unitDiscount;
    const discountPercentage = resolved.pricing.discountPercentage;
    const itemsRegularSubtotal = isUsingBagItems
      ? bagRegularSubtotal
      : resolved.pricing.lineRegularTotal;
    const itemsSubtotal = isUsingBagItems ? bagSubtotal : resolved.pricing.lineFinalTotal;
    const itemsOfferSavings = isUsingBagItems
      ? bagOfferSavings
      : resolved.pricing.lineDiscountTotal;
    const hasOfferDiscount = isUsingBagItems
      ? itemsOfferSavings > 0
      : resolved.pricing.hasDiscount;

    const rawDeliveryFee =
      deliveryType === "PICKUP"
        ? 0
        : selectedLocation === "Upcountry / Courier"
          ? 350
          : 200;
    const digitalAnalysis = computeDigitalAwareShipping(
      product ? [product as any] : [],
      rawDeliveryFee
    );
    const deliveryFee = digitalAnalysis.effectiveShippingCost;
    const rawTotal = itemsSubtotal + deliveryFee;
    const promoDiscountAmount = appliedPromo
      ? Math.min(itemsSubtotal, Number(appliedPromo.discountAmount || 0))
      : 0;
    const grandTotal = Math.max(0, rawTotal - promoDiscountAmount);
    const isFreeCheckout = grandTotal <= 0 && resolved.isAvailable;

    return {
      regularUnitPrice,
      unitPrice,
      unitDiscount,
      discountPercentage,
      hasOfferDiscount,
      itemsRegularSubtotal,
      itemsSubtotal,
      itemsOfferSavings,
      deliveryFee,
      discountAmount: promoDiscountAmount,
      grandTotal,
      isDigitalOnly: digitalAnalysis.isDigitalOnly,
      isFreeCheckout,
    };
  }, [
    isUsingBagItems,
    productBagItems,
    resolved.pricing,
    resolved.isAvailable,
    deliveryType,
    selectedLocation,
    product,
    appliedPromo,
  ]);

  // Track session transitions cleanly: ONLY reset transaction/promo state when opening drawer or switching product ID!
  const wasOpenRef = useRef<boolean>(false);
  const lastProductIdRef = useRef<string>("");

  useEffect(() => {
    const currentProdId = resolved.productId || product?.id || "";
    const openedNow = isOpen && !wasOpenRef.current;
    const switchedProduct = Boolean(isOpen && currentProdId && currentProdId !== lastProductIdRef.current);

    wasOpenRef.current = isOpen;
    if (isOpen && currentProdId) {
      lastProductIdRef.current = currentProdId;
    }

    if ((openedNow || switchedProduct) && isOpen && product) {
      setIsSubmitting(false);
      setPaymentPending(false);
      setPaymentConfirmed(false);
      setCreatedOrderId(null);
      setCreatedTrackingNumber(null);
      setCountdown(60);
      setPromoCodeInput("");
      setPromoError(null);
      setAppliedPromo(null);
      setUseBagPricing(false);

      const freshKey = `QB-${currentProdId}-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      setIdempotencyKey(freshKey);

      try {
        const savedPhone =
          localStorage.getItem("sp_checkout_phone") ||
          localStorage.getItem("ghuba_checkout_phone");
        const savedName =
          localStorage.getItem("sp_checkout_name") ||
          localStorage.getItem("ghuba_checkout_name");
        const savedEmail = localStorage.getItem("sp_checkout_email");
        if (savedPhone) setMpesaPhone(savedPhone);
        if (savedName) setCustomerName(savedName);
        if (savedEmail) setCustomerEmail(savedEmail);
      } catch {}

      setLoadingMethods(true);
      const url = `/api/shop/payment-methods?${new URLSearchParams({
        ...(effectiveCompanyId ? { storeId: effectiveCompanyId } : {}),
        isMarketplace: String(isMarketplace),
      }).toString()}`;

      fetch(url)
        .then((res) => res.json())
        .then((data) => {
          if (
            data.success &&
            Array.isArray(data.availableMethods) &&
            data.availableMethods.length > 0
          ) {
            setAvailableMethods(data.availableMethods);
            const defaultMethod =
              data.defaultPaymentMethod || data.availableMethods[0]?.id || "mpesa";
            setSelectedPaymentMethod(defaultMethod);
          } else {
            setAvailableMethods([
              {
                id: "mpesa",
                provider: "MPESA",
                name: "M-Pesa Express",
                description: "Lipa na M-Pesa prompt sent to your phone.",
                badge: "Popular",
                iconType: "mpesa",
                ownership: "GHUBA_MANAGED",
                isDefault: true,
              },
            ]);
            setSelectedPaymentMethod("mpesa");
          }
        })
        .catch(() => {
          setAvailableMethods([
            {
              id: "mpesa",
              provider: "MPESA",
              name: "M-Pesa Express",
              description: "Lipa na M-Pesa prompt sent to your phone.",
              badge: "Popular",
              iconType: "mpesa",
              ownership: "GHUBA_MANAGED",
              isDefault: true,
            },
          ]);
        })
        .finally(() => setLoadingMethods(false));

      try {
        tracker.track({
          eventType: InteractionEventType.PRODUCT_VIEW,
          marketplaceListingId: currentProdId,
          productId: resolved.sourceProductId || currentProdId,
          companyId: effectiveCompanyId || undefined,
          channel: isMarketplace ? InteractionChannel.REELS : InteractionChannel.STORE,
          sourceSection: source || "universal_quick_buy",
          metadata: {
            productName: product.name,
            variantId: resolved.variantId,
            price: resolved.pricing.finalUnitPrice,
            source,
          },
        });
      } catch {}
    }
  }, [
    isOpen,
    product,
    resolved.productId,
    resolved.sourceProductId,
    resolved.variantId,
    resolved.pricing.finalUnitPrice,
    effectiveCompanyId,
    isMarketplace,
    source,
  ]);

  // Dynamically recalculate applied promo code whenever variant selection or quantity changes!
  const appliedPromoCode = appliedPromo?.code || null;
  useEffect(() => {
    if (!isOpen || !product || !appliedPromoCode || !effectiveStoreSlugOrId) return;

    let active = true;
    const revalidatePromoForNewSubtotal = async () => {
      try {
        const targetType = dynamicPricing.isDigitalOnly ? "DIGITAL" : "PRODUCT";
        const res = await fetch(
          `/api/site/${encodeURIComponent(effectiveStoreSlugOrId)}/offers/validate`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code: appliedPromoCode,
              subtotal: resolved.pricing.lineFinalTotal,
              customerEmail: customerEmail.trim() || undefined,
              targetType,
              targetId: resolved.productId,
            }),
          }
        );
        const data = await res.json();
        if (!active) return;
        if (res.ok && data?.success && data?.data) {
          setAppliedPromo({
            code: data.data.code,
            name: data.data.name,
            discountAmount: Number(data.data.discountAmount || 0),
            finalAmount: Number(data.data.finalAmount || 0),
            isFreeOrder: Boolean(data.data.isFreeOrder),
          });
        } else {
          setAppliedPromo(null);
          setPromoError(data?.message || "Promo code no longer eligible for this selection.");
        }
      } catch {
        // Retain current promo on transient network error
      }
    };

    revalidatePromoForNewSubtotal();
    return () => {
      active = false;
    };
  }, [
    isOpen,
    product,
    appliedPromoCode,
    effectiveStoreSlugOrId,
    resolved.variantId,
    resolved.pricing.lineFinalTotal,
    resolved.productId,
    dynamicPricing.isDigitalOnly,
    customerEmail,
  ]);

  // Refresh idempotency key when variant or quantity changes so a new intentional configuration isn't deduped against an older pending attempt
  useEffect(() => {
    if (!isOpen || !resolved.productId || paymentPending || paymentConfirmed) return;
    setIdempotencyKey(
      `QB-${resolved.productId}-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`
    );
  }, [isOpen, resolved.productId, resolved.variantId, quantity, paymentPending, paymentConfirmed]);

  // STK Push Countdown Timer
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (paymentPending && countdown > 0 && !paymentConfirmed) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [paymentPending, countdown, paymentConfirmed]);

  // Real-time Payment Verification Polling
  useEffect(() => {
    let pollInterval: NodeJS.Timeout;
    if (paymentPending && createdOrderId && !paymentConfirmed) {
      pollInterval = setInterval(async () => {
        try {
          const res = await fetch(`/api/shop/orders/${createdOrderId}/status`);
          if (res.ok) {
            const data = await res.json();
            if (data.success && data.order?.isPaid) {
              setPaymentConfirmed(true);
              setPaymentPending(false);
              toast.success("Payment verified! Your order is confirmed.", {
                icon: "🎉",
                duration: 6000,
              });
              if (typeof navigator !== "undefined" && navigator.vibrate) {
                try {
                  navigator.vibrate([40, 60, 40, 60, 80]);
                } catch {}
              }
            }
          }
        } catch (pollErr) {
          console.warn("[Polling Error]", pollErr);
        }
      }, 2500);
    }
    return () => clearInterval(pollInterval);
  }, [paymentPending, createdOrderId, paymentConfirmed]);

  const sanitizePhone = (val: string) => {
    let cleaned = val.replace(/\D/g, "");
    if (cleaned.startsWith("0")) {
      cleaned = "254" + cleaned.slice(1);
    } else if (cleaned.startsWith("+254")) {
      cleaned = cleaned.slice(1);
    }
    return cleaned;
  };

  const handleVariantChange = (category: string, value: string) => {
    selectAttribute(category, value);
    try {
      tracker.track({
        eventType: InteractionEventType.PRODUCT_VARIANT_SELECT,
        marketplaceListingId: resolved.productId,
        productId: resolved.sourceProductId || resolved.productId,
        companyId: effectiveCompanyId || undefined,
        channel: isMarketplace ? InteractionChannel.REELS : InteractionChannel.STORE,
        sourceSection: "quick_buy_drawer",
        metadata: {
          category,
          name: value,
        },
      });
    } catch {}
  };

  const handleAddToCartFromQuickBuy = () => {
    if (!product) return;
    if (!resolved.isValidSelection || !resolved.isAvailable) {
      toast.error(resolved.validationError || "Selected variant is unavailable.");
      return;
    }
    const payload = buildCartPayload(quantity);
    if (!payload) return;
    addToCart(payload as any);
    setUseBagPricing(true);
  };

  const handleApplyPromo = async () => {
    if (!product || !promoCodeInput.trim()) return;
    if (!effectiveStoreSlugOrId) {
      setPromoError("Store context unavailable for promo validation.");
      return;
    }
    setPromoValidating(true);
    setPromoError(null);
    try {
      const targetType = dynamicPricing.isDigitalOnly ? "DIGITAL" : "PRODUCT";
      const res = await fetch(
        `/api/site/${encodeURIComponent(effectiveStoreSlugOrId)}/offers/validate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: promoCodeInput.trim(),
            subtotal: dynamicPricing.itemsSubtotal,
            customerEmail: customerEmail.trim() || undefined,
            targetType,
            targetId: resolved.productId,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success || !data.data) {
        setAppliedPromo(null);
        setPromoError(data.message || "Invalid promo code.");
      } else {
        setAppliedPromo({
          code: data.data.code,
          name: data.data.name,
          discountAmount: Number(data.data.discountAmount || 0),
          finalAmount: Number(data.data.finalAmount || 0),
          isFreeOrder: Boolean(data.data.isFreeOrder),
        });
        toast.success(`Promo "${data.data.code}" applied!`);
      }
    } catch {
      setPromoError("Could not validate promo code.");
    } finally {
      setPromoValidating(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;

    if (!resolved.isValidSelection || !resolved.isAvailable) {
      toast.error(resolved.validationError || "This variant is currently unavailable.");
      return;
    }

    if (!customerName.trim()) {
      toast.error("Please enter your name");
      return;
    }

    // Free (price === 0) or 100%-Off Promo Code bypass
    if (dynamicPricing.isFreeCheckout) {
      const emailClean = customerEmail.trim().toLowerCase();
      if (!emailClean || !emailClean.includes("@")) {
        toast.error("Please enter your email address to unlock free access");
        return;
      }
      if (!effectiveStoreSlugOrId) {
        toast.error("Store context unavailable.");
        return;
      }
      setIsSubmitting(true);
      try {
        try {
          localStorage.setItem("sp_checkout_name", customerName);
          localStorage.setItem("sp_checkout_email", emailClean);
        } catch {}

        const res = await fetch(
          `/api/site/${encodeURIComponent(effectiveStoreSlugOrId)}/access/claim`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              targetType: "DIGITAL",
              targetId: resolved.productId,
              promoCode: appliedPromo?.code || undefined,
              customerEmail: emailClean,
              customerName: customerName.trim(),
            }),
          }
        );
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || "Unable to claim free access.");
        }
        setCreatedTrackingNumber(data.grantSource || "FREE-ACCESS");
        setPaymentConfirmed(true);
        toast.success("Access unlocked! Check My Downloads / Profile.", { icon: "🎉" });
      } catch (err: any) {
        toast.error(err.message || "Failed to claim free access.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const formattedPhone = sanitizePhone(mpesaPhone);
    if (!formattedPhone || formattedPhone.length !== 12 || !formattedPhone.startsWith("254")) {
      toast.error("Please enter a valid Safaricom number (e.g. 0712345678 or 0112345678)");
      return;
    }

    setIsSubmitting(true);

    try {
      tracker.track({
        eventType: InteractionEventType.CHECKOUT_STARTED,
        marketplaceListingId: resolved.productId,
        productId: resolved.sourceProductId || resolved.productId,
        companyId: effectiveCompanyId || undefined,
        channel: isMarketplace ? InteractionChannel.REELS : InteractionChannel.STORE,
        sourceSection: "quick_buy_drawer",
        metadata: {
          orderTotal: dynamicPricing.grandTotal,
          quantity,
          variantId: resolved.variantId,
          sku: resolved.sku,
          selectedVariants: resolved.selectedAttributes,
        },
      });
    } catch {}

    try {
      try {
        localStorage.setItem("sp_checkout_phone", mpesaPhone);
        localStorage.setItem("sp_checkout_name", customerName);
        if (customerEmail) localStorage.setItem("sp_checkout_email", customerEmail);
      } catch {}

      const shippingAddressText =
        deliveryType === "PICKUP"
          ? "Store Pickup / Click & Collect"
          : `${selectedLocation}${deliveryNotes ? ` - ${deliveryNotes}` : ""}`;

      const orderPayload = {
        companyId: effectiveCompanyId,
        orderType: "PRODUCT",
        source: isMarketplace ? "REELS_FEED" : "WEBSITE",
        name: customerName.trim(),
        email: customerEmail.trim() || `${formattedPhone}@salesmanpro.store`,
        phone: formattedPhone,
        mpesaPhone: formattedPhone,
        paymentOption: selectedPaymentMethod,
        shippingAddress: shippingAddressText,
        shippingMethod: deliveryType === "PICKUP" ? "Shop-Pickup" : "EXPRESS_RIDER",
        delivery: deliveryType === "DELIVERY",
        promoCode: appliedPromo?.code || undefined,
        idempotencyKey,
        items: isUsingBagItems
          ? productBagItems.map((c: any) => {
              const qty = Math.max(1, Number(c.quantity) || 1);
              const price = Number(c.finalPrice ?? c.sellingPrice ?? c.price ?? dynamicPricing.unitPrice);
              return {
                marketplaceListingId: resolved.productId,
                ...(resolved.sourceProductId ? { productId: resolved.sourceProductId } : {}),
                variantId: c.variantId ?? undefined,
                sku: c.sku ?? undefined,
                quantity: qty,
                price,
                totalPrice: price * qty,
                selectedOptions: c.selectedOptions || c.selectedAttributes || {},
              };
            })
          : [
              {
                marketplaceListingId: resolved.productId,
                ...(resolved.sourceProductId ? { productId: resolved.sourceProductId } : {}),
                variantId: resolved.variantId,
                sku: resolved.sku,
                quantity,
                price: dynamicPricing.unitPrice,
                totalPrice: dynamicPricing.itemsSubtotal,
                selectedOptions: resolved.selectedOptions,
              },
            ],
        metadata: {
          channel: isMarketplace ? "REELS_QUICK_BUY" : "UNIVERSAL_QUICK_BUY",
          isMarketplace,
          idempotencyKey,
          variantId: resolved.variantId,
          sku: resolved.sku,
          ...(appliedPromo
            ? {
                promoCode: appliedPromo.code,
                promoDiscountAmount: appliedPromo.discountAmount,
              }
            : {}),
        },
      };

      const res = await fetch("/api/shop/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(orderPayload),
      });

      const data = await res.json();

      if (!res.ok && !data.success && !data.order) {
        throw new Error(data.error || data.message || "Failed to process order.");
      }

      const orderData = data.data || data;
      const orderId = orderData.order?.id || orderData.id;
      const tracking =
        orderData.trackingNumber || orderData.order?.trackingNumber || orderId;

      setCreatedOrderId(orderId);
      setCreatedTrackingNumber(tracking);

      const authUrl =
        orderData.authorizationUrl ||
        orderData.approveLink ||
        orderData.payment?.authorizationUrl;

      if (authUrl) {
        window.location.href = authUrl;
        return;
      }

      if (selectedPaymentMethod === "mpesa") {
        setPaymentPending(true);
        setCountdown(60);
        toast.success("M-Pesa STK Prompt sent! Enter your PIN on your phone.", {
          icon: "📱",
          duration: 5000,
        });

        if (typeof navigator !== "undefined" && navigator.vibrate) {
          try {
            navigator.vibrate([30, 50, 30]);
          } catch {}
        }
      } else {
        setPaymentConfirmed(true);
        toast.success("Order placed successfully!", { icon: "✅" });
      }
    } catch (err: any) {
      console.error("[QuickBuy Error]", err);
      toast.error(err.message || "Unable to complete order. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen || !product || !mounted) return null;

  const resolvedMedia = resolveProductMedia(product as any);
  const displayImage =
    resolved.media.imageUrl ||
    resolvedMedia.thumbnailUrl ||
    resolvedMedia.primaryImageUrl ||
    "https://images.unsplash.com/photo-1552346154-21d32810aba3?w=300";

  const maxAllowedQty = resolved.maxPurchaseQuantity;

  const renderPaymentIcon = (type: string) => {
    switch (type) {
      case "mpesa":
        return <HiDevicePhoneMobile className="h-4 w-4 text-emerald-400" />;
      case "card":
      case "stripe":
        return <HiCreditCard className="h-4 w-4 text-blue-400" />;
      case "pickup":
        return <HiBuildingStorefront className="h-4 w-4 text-amber-400" />;
      default:
        return <HiBolt className="h-4 w-4 text-amber-400" />;
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-end justify-center bg-black/80 backdrop-blur-sm transition-opacity"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl bg-zinc-950 text-white border-t border-zinc-800 shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden animate-in slide-in-from-bottom duration-300"
        onClick={(e) => e.stopPropagation()}
        style={{ paddingBottom: "env(safe-area-inset-bottom, 16px)" }}
      >
        {/* Drawer Drag Handle & Header */}
        <div className="relative pt-3 pb-2 px-5 border-b border-zinc-800 flex items-center justify-between shrink-0">
          <div className="absolute top-2 left-1/2 -translate-x-1/2 w-12 h-1.5 rounded-full bg-zinc-700" />

          <div className="flex items-center gap-2 mt-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <HiBolt className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-black text-white tracking-wide">Instant Quick Buy</h3>
              <span className="text-[10px] font-bold text-zinc-400 block -mt-0.5">
                {isMarketplace ? "Ghuba Escrow Protected" : "Direct Store Checkout"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors mt-2"
            aria-label="Close Quick Buy"
          >
            <HiXMark className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-5 py-4 space-y-4 scrollbar-none">
          {/* 1. Product Summary Card (Live Variant Price, Offer Discount, SKU, Stock & Quantity) */}
          <div className="flex gap-3 bg-zinc-900/90 p-3 rounded-2xl border border-zinc-800 items-center">
            <div className="relative h-16 w-16 rounded-xl overflow-hidden bg-zinc-800 shrink-0 border border-white/10">
              <Image
                src={displayImage}
                alt={product.name}
                fill
                sizes="64px"
                className="object-cover"
              />
              {dynamicPricing.hasOfferDiscount && (
                <span className="absolute top-0.5 left-0.5 bg-rose-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded-md uppercase">
                  -{dynamicPricing.discountPercentage}%
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5 text-[10px] text-zinc-400 font-bold mb-0.5">
                <span className="truncate flex items-center gap-1">
                  @{product.seller?.name || product.company?.name || "Verified Merchant"}
                  {product.seller?.isVerified && (
                    <HiCheckBadge className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                  )}
                </span>
                <span className="font-mono text-[9px] text-zinc-500 shrink-0">
                  SKU: {resolved.sku}
                </span>
              </div>
              <h4 className="text-xs font-bold text-white line-clamp-1 mb-0.5">{product.name}</h4>
              {resolved.variantLabel && (
                <p className="text-[10px] text-amber-300/90 font-semibold truncate mb-1">
                  {resolved.variantLabel}
                </p>
              )}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-sm font-black text-amber-400 tabular-nums">
                    {currency} {dynamicPricing.unitPrice.toLocaleString()}
                  </span>
                  {dynamicPricing.hasOfferDiscount && (
                    <span className="text-[11px] line-through text-zinc-500 font-semibold tabular-nums">
                      {currency} {dynamicPricing.regularUnitPrice.toLocaleString()}
                    </span>
                  )}
                </div>

                {/* Stock-Aware Quantity Controls */}
                <div className="flex items-center gap-2 bg-zinc-800 px-2.5 py-1 rounded-lg border border-zinc-700 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={paymentPending || !resolved.isAvailable || quantity <= 1}
                    className="text-xs font-black text-zinc-400 hover:text-white disabled:opacity-30 px-1"
                    aria-label="Decrease quantity"
                  >
                    -
                  </button>
                  <span className="text-xs font-bold text-white min-w-[14px] text-center tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    disabled={
                      paymentPending ||
                      !resolved.isAvailable ||
                      (maxAllowedQty > 0 && quantity >= maxAllowedQty)
                    }
                    className="text-xs font-black text-zinc-400 hover:text-white disabled:opacity-30 px-1"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Authoritative Shared Product Variant Selection */}
          {resolved.hasVariants ? (
            <ProductVariantSelector
              resolved={resolved}
              onSelect={handleVariantChange}
              currency={currency}
              variant="compact-dark"
              showMetaBar={true}
            />
          ) : (
            <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-zinc-900/60 border border-zinc-800/80 text-[11px]">
              <span className="font-mono text-zinc-400">
                SKU: <strong className="text-zinc-200">{resolved.sku}</strong>
              </span>
              {resolved.isAvailable ? (
                <span className="font-bold text-emerald-400">
                  {resolved.stockQuantity !== null
                    ? `In Stock (${resolved.stockQuantity} available)`
                    : "In Stock"}
                </span>
              ) : (
                <span className="font-bold text-rose-400">
                  {resolved.validationError || "Out of Stock"}
                </span>
              )}
            </div>
          )}

          {/* Quick Add-to-Cart Action Bar (Shares exact resolved variant with Instant Checkout) */}
          {!paymentPending && !paymentConfirmed && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!resolved.isValidSelection || !resolved.isAvailable}
                onClick={handleAddToCartFromQuickBuy}
                className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white font-bold text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <HiShoppingBag className="h-4 w-4 text-amber-400" />
                <span>
                  Add Selected to Cart ({quantity})
                  {activeCartQuantity > 0 ? ` • ${activeCartQuantity} in bag` : ""}
                </span>
              </button>
            </div>
          )}

          {/* 3. Escrow & Security Trust Banner */}
          <div className="flex items-center gap-2.5 bg-emerald-950/40 border border-emerald-500/30 px-3.5 py-2.5 rounded-xl text-emerald-400">
            <HiShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
            <div className="text-[11px] leading-tight">
              <span className="font-bold text-emerald-300 block">
                {isMarketplace ? "Ghuba Escrow Protection Active" : "Authoritative Store Transaction"}
              </span>
              <span className="text-emerald-400/80">
                {isMarketplace
                  ? "Funds held safely in escrow until you receive and verify your item."
                  : "Encrypted payment dispatched directly to verified merchant settlement."}
              </span>
            </div>
          </div>

          {/* 4. Payment States (Pending Verification vs Confirmed vs Form) */}
          {paymentConfirmed ? (
            <div className="bg-emerald-950/40 border border-emerald-500/50 p-6 rounded-2xl text-center space-y-3">
              <div className="mx-auto w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center text-emerald-400">
                <HiCheckCircle className="h-8 w-8" />
              </div>
              <h4 className="text-base font-black text-white">Payment Confirmed & Order Placed</h4>
              <p className="text-xs text-zinc-300 max-w-xs mx-auto">
                Thank you, <strong className="text-white">{customerName}</strong>! Your order #
                <span className="font-mono text-emerald-400">{createdTrackingNumber}</span>
                {resolved.variantLabel ? ` (${resolved.variantLabel})` : ""} has been verified.
              </p>
              <div className="pt-2 flex flex-col gap-2">
                <Link
                  href={`/ghuba/orderTracking?orderId=${createdOrderId || createdTrackingNumber}`}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs uppercase tracking-wider text-center transition-all"
                >
                  Track Live Order
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs transition-colors"
                >
                  Close & Continue Browsing
                </button>
              </div>
            </div>
          ) : paymentPending ? (
            <div className="bg-zinc-900 border border-amber-500/40 p-5 rounded-2xl text-center space-y-3">
              <div className="mx-auto w-14 h-14 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
                <HiArrowPath className="h-7 w-7 text-amber-400 animate-spin" />
              </div>
              <h4 className="text-base font-bold text-white">M-Pesa STK Prompt Sent</h4>
              <p className="text-xs text-zinc-300 max-w-xs mx-auto">
                Check your phone for the prompt of{" "}
                <span className="text-amber-400 font-bold">
                  {currency} {dynamicPricing.grandTotal.toLocaleString()}
                </span>{" "}
                and enter your M-Pesa PIN.
              </p>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-800 text-xs font-bold text-zinc-300">
                <span>Expires in:</span>
                <span className="text-amber-400">{countdown}s</span>
              </div>
              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentPending(false);
                    setCountdown(60);
                  }}
                  className="w-full py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs transition-colors"
                >
                  Resend or Change Details
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitOrder} className="space-y-3.5">
              {/* Payment Methods Selector */}
              {!dynamicPricing.isFreeCheckout && (
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
                    Select Payment Method
                  </label>
                  {loadingMethods ? (
                    <div className="h-12 bg-zinc-900 rounded-xl animate-pulse" />
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {availableMethods.map((m) => {
                        const isSelected = selectedPaymentMethod === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setSelectedPaymentMethod(m.id)}
                            className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2 ${
                              isSelected
                                ? "bg-amber-500/10 border-amber-500 text-white shadow-sm ring-1 ring-amber-500"
                                : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700"
                            }`}
                          >
                            <span className="p-1.5 rounded-lg bg-zinc-800 shrink-0">
                              {renderPaymentIcon(m.iconType)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span className="text-xs font-bold block truncate text-white">
                                {m.name}
                              </span>
                              {m.badge && (
                                <span className="text-[9px] font-black text-amber-400 block -mt-0.5 truncate">
                                  {m.badge}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Customer Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Alex Mutua"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 transition-colors"
                  />
                </div>
                {dynamicPricing.isFreeCheckout ? (
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                      Email (For Access Delivery)
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="you@example.com"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500 transition-colors"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                      M-Pesa Phone (STK Prompt Target)
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="0712 345 678"
                      value={mpesaPhone}
                      onChange={(e) => setMpesaPhone(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 transition-colors"
                    />
                  </div>
                )}
              </div>

              {dynamicPricing.isDigitalOnly && !dynamicPricing.isFreeCheckout && (
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                    Email (For Digital Download Link)
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>
              )}

              {/* Promo Code / Offer Input */}
              <div className="bg-zinc-900/50 p-3 rounded-xl border border-zinc-800/80 space-y-2">
                <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                  Have a promo code?
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter code (e.g. SAVE20 or FREE100)"
                    value={promoCodeInput}
                    onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white uppercase placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                  {appliedPromo ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedPromo(null);
                        setPromoCodeInput("");
                        setPromoError(null);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-300"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      disabled={promoValidating || !promoCodeInput.trim()}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold disabled:opacity-40 transition"
                    >
                      {promoValidating ? "Checking…" : "Apply"}
                    </button>
                  )}
                </div>
                {promoError && (
                  <p className="text-[11px] text-rose-400 font-medium">{promoError}</p>
                )}
                {appliedPromo && (
                  <p className="text-[11px] text-emerald-400 font-semibold">
                    ✓ {appliedPromo.code} applied — saving {currency}{" "}
                    {dynamicPricing.discountAmount.toLocaleString()}
                  </p>
                )}
              </div>

              {/* Fulfilment Selector */}
              {dynamicPricing.isDigitalOnly ? (
                <div className="flex items-center gap-2.5 bg-indigo-950/40 border border-indigo-500/30 px-3.5 py-2.5 rounded-xl text-indigo-300">
                  <HiBolt className="h-4 w-4 shrink-0 text-indigo-400" />
                  <div className="text-[11px] leading-tight">
                    <span className="font-bold text-indigo-200 block">
                      Instant Digital Delivery (Free)
                    </span>
                    <span className="text-indigo-300/80">
                      No physical shipping required. Download access unlocks immediately after
                      payment.
                    </span>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
                    Fulfilment Option
                  </label>
                  <div className="grid grid-cols-2 gap-2 mb-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryType("DELIVERY")}
                      className={`py-2 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                        deliveryType === "DELIVERY"
                          ? "bg-zinc-800 border-amber-500 text-white"
                          : "bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-white"
                      }`}
                    >
                      <HiTruck className="h-4 w-4" />
                      <span>Courier Delivery</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryType("PICKUP")}
                      className={`py-2 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                        deliveryType === "PICKUP"
                          ? "bg-zinc-800 border-amber-500 text-white"
                          : "bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-white"
                      }`}
                    >
                      <HiBuildingStorefront className="h-4 w-4" />
                      <span>Store Pickup (Free)</span>
                    </button>
                  </div>

                  {deliveryType === "DELIVERY" && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1">
                        {DEFAULT_LOCATIONS.map((loc) => (
                          <button
                            key={loc}
                            type="button"
                            onClick={() => setSelectedLocation(loc)}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-all ${
                              selectedLocation === loc
                                ? "bg-amber-500 text-black border-amber-400 font-black"
                                : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:border-zinc-700"
                            }`}
                          >
                            {loc}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        placeholder="Building, street, or house notes (optional)"
                        value={deliveryNotes}
                        onChange={(e) => setDeliveryNotes(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Authoritative Live Price Breakdown */}
              <div className="bg-zinc-900/60 p-3 rounded-xl border border-zinc-800/80 space-y-1 text-xs">
                {dynamicPricing.hasOfferDiscount && (
                  <>
                    <div className="flex justify-between text-zinc-500">
                      <span>Regular Price ({isUsingBagItems ? `${bagUnitsCount} in bag` : `${quantity}x`})</span>
                      <span className="line-through tabular-nums">
                        {currency} {dynamicPricing.itemsRegularSubtotal.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between text-emerald-400 font-semibold">
                      <span>
                        Offer Savings
                        {!isUsingBagItems && dynamicPricing.discountPercentage > 0
                          ? ` (${dynamicPricing.discountPercentage}% OFF)`
                          : ""}
                      </span>
                      <span className="tabular-nums">
                        -{currency} {dynamicPricing.itemsOfferSavings.toLocaleString()}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-zinc-300">
                  <span>
                    {isUsingBagItems
                      ? `Subtotal (${bagUnitsCount} in bag)`
                      : `Subtotal (${quantity}x${resolved.variantLabel ? ` • ${resolved.variantLabel}` : ""})`}
                  </span>
                  <span className="font-bold tabular-nums">
                    {currency} {dynamicPricing.itemsSubtotal.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>
                    Fulfilment (
                    {dynamicPricing.isDigitalOnly
                      ? "Instant Digital"
                      : deliveryType === "PICKUP"
                        ? "Pickup"
                        : selectedLocation}
                    )
                  </span>
                  <span>
                    {dynamicPricing.deliveryFee === 0
                      ? "Free"
                      : `${currency} ${dynamicPricing.deliveryFee.toLocaleString()}`}
                  </span>
                </div>
                {dynamicPricing.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-400 font-semibold">
                    <span>Promo Discount ({appliedPromo?.code})</span>
                    <span className="tabular-nums">
                      -{currency} {dynamicPricing.discountAmount.toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="flex justify-between font-black text-white text-sm pt-1 border-t border-zinc-800">
                  <span>Total Payable</span>
                  <span
                    className={
                      dynamicPricing.isFreeCheckout ? "text-emerald-400" : "text-amber-400"
                    }
                  >
                    {dynamicPricing.isFreeCheckout
                      ? `FREE (${currency} 0)`
                      : `${currency} ${dynamicPricing.grandTotal.toLocaleString()}`}
                  </span>
                </div>
              </div>

              {/* Submit CTA */}
              <button
                type="submit"
                disabled={isSubmitting || !resolved.isValidSelection || !resolved.isAvailable}
                className={`w-full py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed ${
                  dynamicPricing.isFreeCheckout
                    ? "bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-zinc-950 shadow-emerald-500/20"
                    : "bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-zinc-950 shadow-amber-500/20"
                }`}
              >
                {!resolved.isAvailable ? (
                  <span>{resolved.validationError || "Selected Variant Out of Stock"}</span>
                ) : isSubmitting ? (
                  <>
                    <div className="h-4 w-4 rounded-full border-2 border-black border-t-transparent animate-spin" />
                    <span>
                      {dynamicPricing.isFreeCheckout
                        ? "Unlocking Access..."
                        : "Preparing Secure Checkout..."}
                    </span>
                  </>
                ) : dynamicPricing.isFreeCheckout ? (
                  <>
                    <HiCheckCircle className="h-4 w-4" />
                    <span>Claim Free Access Now</span>
                  </>
                ) : (
                  <>
                    <HiBolt className="h-4 w-4" />
                    <span>
                      Pay {currency} {dynamicPricing.grandTotal.toLocaleString()} via{" "}
                      {selectedPaymentMethod.toUpperCase()}
                    </span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default UniversalQuickBuyDrawer;
