"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  XMarkIcon,
  ShoppingCartIcon,
  PlusIcon,
  MinusIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { StarIcon, VideoCameraIcon, BoltIcon } from "@heroicons/react/24/solid";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { createPortal } from "react-dom";
import { MarketListingForm } from "@/types/typings";
import { useStateContext } from "@/contexts/ContextProvider";
import { resolveProductMedia } from "@/lib/product-media-resolver";
import UniversalQuickBuyDrawer from "@/components/site/shared/UniversalQuickBuyDrawer";
import { useProductVariantEngine } from "@/hooks/useProductVariantEngine";
import { ProductVariantSelector } from "@/components/site/shared/ProductVariantSelector";
import { formatSelectedVariantLabel } from "@/lib/products/variant-engine";

export interface UniversalQuickViewProps {
  isOpen: boolean;
  onClose: () => void;
  product: MarketListingForm;
  primaryColor?: string;
}

export default function UniversalQuickViewModal({
  isOpen,
  onClose,
  product,
  primaryColor = "#4f46e5",
}: UniversalQuickViewProps) {
  const { cart, addToCart, decreaseQuantity, removeFromCart } = useStateContext();
  const [selectedImage, setSelectedImage] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [showQuickBuy, setShowQuickBuy] = useState(false);

  const {
    resolved,
    selectAttribute,
    activeCartQuantity,
    allProductLinesInCart,
    buildCartPayload,
  } = useProductVariantEngine(product, {
    isOpen,
    cart,
  });

  useEffect(() => {
    setMounted(true);
    if (isOpen) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  // Switch active gallery image when a variant defines a variant-specific image index
  useEffect(() => {
    if (resolved.media.imageIndex !== null && resolved.media.imageIndex >= 0) {
      setSelectedImage(resolved.media.imageIndex);
    }
  }, [resolved.variantId, resolved.media.imageIndex]);

  // Reset image index when product changes
  useEffect(() => {
    setSelectedImage(0);
  }, [product?.id]);

  const resolvedMedia = useMemo(() => resolveProductMedia(product), [product]);
  const mediaGallery = resolvedMedia.gallery;
  const currentMedia = mediaGallery[selectedImage] || mediaGallery[0];
  const displayMediaUrl = resolved.media.imageUrl || currentMedia?.url || resolvedMedia.primaryImageUrl || "";

  if (!mounted) return null;

  const handleAddActiveCombination = () => {
    if (!resolved.isValidSelection || !resolved.isAvailable) return;
    const payload = buildCartPayload(1);
    if (payload) {
      addToCart(payload as any);
    }
  };

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-[2.5rem] bg-white dark:bg-zinc-900 shadow-2xl border border-slate-100 dark:border-zinc-800 no-scrollbar z-10"
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-6 top-6 z-20 p-2 rounded-full bg-white/80 dark:bg-zinc-800/80 text-slate-500 hover:text-slate-900 dark:hover:text-white backdrop-blur-md transition-all shadow-sm"
              aria-label="Close quick view"
            >
              <XMarkIcon className="w-6 h-6" />
            </button>

            <div className="flex flex-col md:flex-row">
              {/* Left: Product Media Gallery & Configured Cart Lines */}
              <div className="w-full md:w-1/2 p-4 md:p-8 bg-slate-50 dark:bg-zinc-950/40 flex flex-col justify-between">
                <div>
                  <div className="relative aspect-square w-full overflow-hidden rounded-3xl bg-white dark:bg-zinc-900 border border-slate-100 dark:border-zinc-800">
                    {resolved.pricing.hasDiscount && (
                      <div className="absolute top-4 left-4 z-10 bg-rose-600 text-white px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shadow-md">
                        Save {resolved.pricing.discountPercentage}%
                      </div>
                    )}
                    <motion.div
                      key={`${selectedImage}-${displayMediaUrl}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="h-full w-full relative"
                    >
                      {currentMedia?.type === "VIDEO" && !resolved.media.imageUrl ? (
                        <video
                          src={currentMedia.url}
                          poster={currentMedia.posterUrl}
                          controls
                          autoPlay
                          playsInline
                          className="w-full h-full object-contain bg-black"
                        />
                      ) : (
                        <Image
                          decoding="async"
                          src={displayMediaUrl}
                          alt={product.name}
                          fill
                          className="object-contain p-6"
                          sizes="(max-width: 768px) 100vw, 50vw"
                        />
                      )}
                    </motion.div>
                  </div>

                  {mediaGallery.length > 1 && (
                    <div className="mt-4 flex gap-3 overflow-x-auto pb-2 no-scrollbar">
                      {mediaGallery.map((item, idx: number) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedImage(idx)}
                          className={`relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                            selectedImage === idx
                              ? "scale-105 shadow-md"
                              : "border-transparent opacity-60 hover:opacity-100"
                          }`}
                          style={{
                            borderColor: selectedImage === idx ? primaryColor : "transparent",
                          }}
                        >
                          <Image
                            decoding="async"
                            src={item.thumbnailUrl || item.posterUrl || item.url}
                            alt=""
                            fill
                            className="object-cover"
                          />
                          {item.type === "VIDEO" && (
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center pointer-events-none">
                              <VideoCameraIcon className="w-4 h-4 text-white drop-shadow-md" />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {allProductLinesInCart.length > 0 && (
                  <div className="mt-8 border-t border-slate-200/60 dark:border-zinc-800 pt-6">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500 mb-3 flex items-center justify-between">
                      <span>Configured Selections in Your Bag</span>
                      <span className="bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 px-2 py-0.5 rounded-full text-[10px]">
                        {allProductLinesInCart.length} Unique{" "}
                        {allProductLinesInCart.length === 1 ? "Line" : "Lines"}
                      </span>
                    </h4>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {allProductLinesInCart.map((line: any, index: number) => {
                        const lineOptionsLabel =
                          line.variantLabel || formatSelectedVariantLabel(line.selectedOptions);

                        return (
                          <div
                            key={line.cartItemId || line.variantId || index}
                            className="flex items-center justify-between bg-white dark:bg-zinc-800/60 p-3 rounded-xl border border-slate-100 dark:border-zinc-800/80 shadow-xs text-xs"
                          >
                            <div className="flex flex-col space-y-0.5 max-w-[55%]">
                              <span className="font-extrabold text-slate-800 dark:text-slate-200 truncate">
                                {lineOptionsLabel || "Standard Configuration"}
                              </span>
                              <span className="text-[11px] font-medium text-slate-400">
                                KES {(line.finalPrice ?? line.sellingPrice ?? 0).toLocaleString()}{" "}
                                each
                              </span>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="h-8 bg-slate-100 dark:bg-zinc-900 rounded-lg flex items-center border border-slate-200 dark:border-zinc-800 p-0.5">
                                <button
                                  type="button"
                                  onClick={() => decreaseQuantity(line)}
                                  className="w-6 h-6 rounded-md hover:bg-white dark:hover:bg-zinc-800 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
                                >
                                  <MinusIcon className="w-3 h-3" />
                                </button>
                                <span className="font-black text-slate-800 dark:text-slate-100 px-2 text-center min-w-[20px]">
                                  {line.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => addToCart({ ...line, quantity: 1 })}
                                  disabled={
                                    typeof line.maxQuantity === "number" &&
                                    line.quantity >= line.maxQuantity
                                  }
                                  className="w-6 h-6 rounded-md hover:bg-white dark:hover:bg-zinc-800 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors disabled:opacity-30"
                                >
                                  <PlusIcon className="w-3 h-3" />
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => removeFromCart(line)}
                                className="p-1.5 rounded-lg text-slate-300 hover:text-red-500 dark:text-zinc-600 dark:hover:text-red-400 hover:bg-slate-50 dark:hover:bg-zinc-800/80 transition-colors"
                                title="Remove configuration"
                              >
                                <TrashIcon className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Authoritative Shared Variant Configuration & Pricing */}
              <div className="w-full md:w-1/2 p-8 md:p-10 flex flex-col justify-between">
                <div>
                  <div className="mb-4">
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-3 py-1 rounded-full">
                      {resolved.hasVariants ? "Configure Product Options" : "Verified Store Item"}
                    </span>
                    <h3 className="text-3xl font-black text-slate-900 dark:text-white leading-tight mt-4">
                      {product.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-4 mb-4">
                    <div className="flex text-amber-400">
                      {[...Array(5)].map((_, i) => (
                        <StarIcon key={i} className="w-4 h-4" />
                      ))}
                    </div>
                    <span className="text-xs font-mono text-slate-400">SKU: {resolved.sku}</span>
                  </div>

                  {product.description && (
                    <p className="text-slate-500 dark:text-gray-400 text-sm leading-relaxed mb-6 line-clamp-3">
                      {product.description}
                    </p>
                  )}

                  <ProductVariantSelector
                    resolved={resolved}
                    onSelect={selectAttribute}
                    accentColor={primaryColor}
                    showMetaBar={true}
                  />
                </div>

                {/* Authoritative Pricing & Actions Footer */}
                <div className="mt-6 border-t border-slate-100 dark:border-zinc-800/40 pt-4">
                  <div className="flex flex-col mb-4">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                      Selected Configuration Price
                    </span>
                    <div className="flex items-baseline gap-3 mt-1">
                      <span className="text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                        KES {resolved.pricing.finalUnitPrice.toLocaleString()}
                      </span>
                      {resolved.pricing.hasDiscount && (
                        <span className="text-lg line-through text-slate-400 font-bold tabular-nums">
                          KES {resolved.pricing.regularUnitPrice.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      disabled={!resolved.isAvailable}
                      onClick={() => setShowQuickBuy(true)}
                      className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 transition-all disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <BoltIcon className="w-4 h-4 text-black" />
                      <span>Quick Buy</span>
                    </motion.button>

                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      disabled={!resolved.isValidSelection || !resolved.isAvailable}
                      onClick={handleAddActiveCombination}
                      className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-2xl text-white font-black text-xs uppercase tracking-wider shadow-md transition-all relative overflow-hidden disabled:opacity-45 disabled:cursor-not-allowed"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <ShoppingCartIcon className="w-4 h-4" />
                      <span>{resolved.isAvailable ? "Add To Bag" : "Out of Stock"}</span>
                      {activeCartQuantity > 0 && (
                        <span className="ml-1 bg-white text-zinc-900 text-[10px] px-1.5 py-0.5 rounded-md font-black">
                          {activeCartQuantity}
                        </span>
                      )}
                    </motion.button>

                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-3 rounded-2xl border border-slate-200 dark:border-zinc-700 text-slate-500 font-black text-xs uppercase tracking-wider hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      {createPortal(modalContent, document.body)}
      {/* Pass unmodified product + exact selectedAttributes so Quick Buy NEVER double-adds variant surcharges! */}
      <UniversalQuickBuyDrawer
        isOpen={showQuickBuy}
        product={product as any}
        storeId={product.companyId}
        initialOptions={resolved.selectedAttributes}
        source="QUICK_VIEW_MODAL"
        onClose={() => setShowQuickBuy(false)}
      />
    </>
  );
}
