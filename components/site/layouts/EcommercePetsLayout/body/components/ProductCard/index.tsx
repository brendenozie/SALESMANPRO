'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { getTenantProductPublicUrl } from '@/lib/ghuba-slug';
import {
  MinusIcon,
  PlusIcon,
  StarIcon,
  ShoppingBagIcon,
  TrashIcon,
  XMarkIcon,
  AdjustmentsHorizontalIcon,
  VideoCameraIcon,
  BoltIcon,
} from '@heroicons/react/24/solid';
import { HeartIcon as HeartOutlineIcon } from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon } from '@heroicons/react/24/solid';
import { MarketListingForm } from '@/types/typings';
import { motion, AnimatePresence } from 'framer-motion';
import { useStateContext } from '@/contexts/ContextProvider';
import { useStoreContext } from '@/contexts/StoreContext';
import Link from 'next/link';
import Image from 'next/image';
import { resolveProductMedia } from '@/lib/product-media-resolver';
import UniversalQuickBuyDrawer from '@/components/site/shared/UniversalQuickBuyDrawer';

const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.658 1.435 5.63 1.435h.008c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

const ProductCard: React.FC<{ product: MarketListingForm }> = ({ product }) => {
  const [isQuickBuyOpen, setIsQuickBuyOpen] = useState(false);
  const [isSelectingOptions, setIsSelectingOptions] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});

  const { cart, addToCart, decreaseQuantity } = useStateContext();
  const { storeFormData } = useStoreContext();
  const primary = storeFormData?.themeSettings?.primaryColor || '#FFB344';
  const resolvedMedia = useMemo(() => resolveProductMedia(product), [product]);

  const productUrl = getTenantProductPublicUrl('/petsecommerce/products', product);

  // 1. Group Product Options by category
  const groupedVariants = useMemo(() => {
    const options = (product.option || []) as any[];
    return options.reduce((acc, item) => {
      if (!acc[item.category]) acc[item.category] = [];
      acc[item.category].push(item);
      return acc;
    }, {} as Record<string, any[]>);
  }, [product.option]);

  const hasVariants = Object.keys(groupedVariants).length > 0;
  const allOptionsSelected = Object.keys(groupedVariants).every(
    (cat) => selectedOptions[cat]
  );

  // Pre-select first option per category so modal opens ready to customize or confirm
  useEffect(() => {
    const defaults: Record<string, string> = {};
    Object.entries(groupedVariants).forEach(([category, items]) => {
      if (items.length > 0) defaults[category] = items[0].name;
    });
    setSelectedOptions(defaults);
  }, [groupedVariants]);

  // 2. Dynamic Surcharged Pricing
  const calculatedPrices = useMemo(() => {
    const baseFinalPrice = product.finalPrice ?? product.sellingPrice ?? 0;
    const baseSellingPrice = product.sellingPrice ?? 0;

    let totalSurcharge = 0;
    Object.entries(selectedOptions).forEach(([category, optionName]) => {
      const match = groupedVariants[category]?.find((v) => v.name === optionName);
      if (match?.extraPrice) {
        totalSurcharge += match.extraPrice;
      }
    });

    return {
      finalPrice: baseFinalPrice + totalSurcharge,
      sellingPrice:
        baseSellingPrice > 0 ? baseSellingPrice + totalSurcharge : undefined,
    };
  }, [selectedOptions, groupedVariants, product.finalPrice, product.sellingPrice]);

  // 3. Total quantity across all variants of this product
  const totalProductQuantity = useMemo(() => {
    return cart
      .filter((item: any) => item.id === product.id)
      .reduce((sum: number, item: any) => sum + (item.quantity || 0), 0);
  }, [cart, product.id]);

  // 4. Quantity of the active variant combination
  const currentVariantQuantity = useMemo(() => {
    if (!hasVariants) {
      return cart.find((item: any) => item.id === product.id)?.quantity || 0;
    }
    if (!allOptionsSelected) return 0;

    return (
      cart.find((item: any) => {
        if (item.id !== product.id || !item.selectedOptions) return false;
        return Object.keys(groupedVariants).every(
          (cat) => item.selectedOptions[cat] === selectedOptions[cat]
        );
      })?.quantity || 0
    );
  }, [
    cart,
    product.id,
    hasVariants,
    selectedOptions,
    allOptionsSelected,
    groupedVariants,
  ]);

  // 5. WhatsApp Context Builder
  const optionsSummary = Object.entries(selectedOptions)
    .map(([cat, val]) => `${cat}: ${val}`)
    .join(', ');

  const whatsappNumber = `${storeFormData?.contactPhone || '254732771353'}`.replace(
    /\D/g,
    ''
  );
  const message = encodeURIComponent(
    `Hi! I'm interested in "${product.name}"${
      optionsSummary ? ` (${optionsSummary})` : ''
    } priced at KSh ${calculatedPrices.finalPrice.toLocaleString()}. Is this suitable for my pet?`
  );
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${message}`;

  const discount =
    product.sellingPrice &&
    product.finalPrice &&
    product.sellingPrice > product.finalPrice
      ? Math.round(
          ((product.sellingPrice - product.finalPrice) / product.sellingPrice) *
            100
        )
      : null;

  const imageSrc =
    resolvedMedia.thumbnailUrl ||
    resolvedMedia.primaryImageUrl ||
    'https://images.unsplash.com/photo-1583511655826-05700d52f4d9?auto=format&fit=crop&w=600&q=80';

  const handleActionTrigger = (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();

    if (hasVariants) {
      setIsSelectingOptions(true);
      return;
    }

    addToCart({
      ...product,
      finalPrice: calculatedPrices.finalPrice,
      sellingPrice: calculatedPrices.sellingPrice || product.sellingPrice,
      selectedOptions: {},
    });
  };

  return (
    <>
      <motion.article
        whileHover={{ y: -6 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="group relative bg-white dark:bg-stone-900 rounded-[2rem] sm:rounded-[2.25rem] border border-stone-200/75 dark:border-stone-800 p-3 sm:p-3.5 h-full flex flex-col transition-shadow duration-300 hover:shadow-[0_24px_48px_-14px_rgba(0,0,0,0.1)] dark:hover:shadow-[0_24px_48px_-14px_rgba(0,0,0,0.45)] overflow-hidden"
      >
        {/* Product Image Container */}
        <div className="relative aspect-[10/10.5] rounded-[1.5rem] sm:rounded-[1.75rem] overflow-hidden bg-stone-100 dark:bg-stone-800/70">
          <Link href={productUrl} className="block w-full h-full">
            <Image
              decoding="async"
              src={imageSrc}
              alt={product.name || 'Pet Product'}
              fill
              sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 25vw"
              className="object-cover transition-transform duration-700 group-hover:scale-108"
              {...(resolvedMedia.blurDataUrl
                ? { placeholder: 'blur', blurDataURL: resolvedMedia.blurDataUrl }
                : {})}
            />
          </Link>

          {/* Top-Left Badges (Video & Discount) */}
          <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5 pointer-events-none">
            {discount && (
              <span className="px-3 py-1 bg-rose-500 text-white rounded-full text-[10px] font-black uppercase tracking-wider shadow-xs">
                -{discount}% OFF
              </span>
            )}
            {resolvedMedia.hasVideo && (
              <span className="inline-flex items-center gap-1 bg-stone-950/85 backdrop-blur-xs text-white text-[10px] font-bold px-2.5 py-1 rounded-full border border-white/15 shadow-xs">
                <VideoCameraIcon className="w-3 h-3 text-sky-400" />
                <span>Video</span>
              </span>
            )}
          </div>

          {/* Top-Right Floating Controls (WhatsApp + Wishlist) */}
          <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Ask a pet specialist about ${product.name} on WhatsApp`}
              onClick={(e) => e.stopPropagation()}
              className="p-2.5 bg-[#25D366] hover:brightness-105 text-white rounded-full shadow-md transition-transform hover:scale-105 active:scale-95"
              title="Ask a Pet Specialist"
            >
              <WhatsAppIcon className="w-4 h-4" />
            </a>

            <button
              type="button"
              aria-label={
                isSaved
                  ? `Remove ${product.name} from favorites`
                  : `Save ${product.name} to favorites`
              }
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsSaved((prev) => !prev);
              }}
              className="p-2.5 bg-white/95 dark:bg-stone-900/95 backdrop-blur-xs text-stone-500 hover:text-rose-500 rounded-full shadow-md transition-transform hover:scale-105 active:scale-95 cursor-pointer"
            >
              {isSaved ? (
                <HeartSolidIcon className="w-4 h-4 text-rose-500" />
              ) : (
                <HeartOutlineIcon className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Bottom-Right Quick Action Trigger (Visible on mobile, hover-animated on desktop) */}
          {((!hasVariants && currentVariantQuantity === 0) || hasVariants) && (
            <button
              type="button"
              aria-label={
                hasVariants
                  ? `Configure options for ${product.name}`
                  : `Quick add ${product.name} to cart`
              }
              onClick={handleActionTrigger}
              style={{ backgroundColor: primary }}
              className="absolute bottom-3 right-3 z-10 w-11 h-11 flex items-center justify-center rounded-2xl text-stone-950 font-bold shadow-lg opacity-100 lg:opacity-0 lg:translate-y-3 lg:group-hover:opacity-100 lg:group-hover:translate-y-0 transition-all duration-300 hover:brightness-105 active:scale-95 cursor-pointer"
            >
              {hasVariants ? (
                <AdjustmentsHorizontalIcon className="w-5 h-5" />
              ) : (
                <PlusIcon className="w-5 h-5" />
              )}
            </button>
          )}
        </div>

        {/* Product Details & Action Area */}
        <div className="px-1.5 pt-4 pb-1 flex flex-col flex-grow">
          {/* Rating + WhatsApp Link Row */}
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1">
              <StarIcon className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-xs font-bold text-stone-700 dark:text-stone-300">
                4.9
              </span>
              <span className="text-[10px] text-stone-400 font-medium">
                (120)
              </span>
            </div>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider hover:underline"
            >
              <WhatsAppIcon className="w-3 h-3" />
              <span>Ask Expert</span>
            </a>
          </div>

          {/* Product Title */}
          <Link href={productUrl} className="mb-3">
            <h4 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-white leading-snug line-clamp-2 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
              {product.name}
            </h4>
          </Link>

          {/* Price & Cart Actions Footer */}
          <div className="mt-auto pt-3 border-t border-stone-100 dark:border-stone-800 space-y-2.5">
            {/* Price Row */}
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-lg sm:text-xl font-black text-stone-900 dark:text-white">
                  KSh {calculatedPrices.finalPrice.toLocaleString()}
                </span>
                {calculatedPrices.sellingPrice &&
                  calculatedPrices.sellingPrice > calculatedPrices.finalPrice && (
                    <span className="text-xs text-stone-400 dark:text-stone-500 line-through font-medium">
                      KSh {calculatedPrices.sellingPrice.toLocaleString()}
                    </span>
                  )}
              </div>

              {hasVariants && (
                <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">
                  {Object.keys(groupedVariants).length} Options
                </span>
              )}
            </div>

            {/* Action Buttons Stack */}
            <div className="grid grid-cols-1 gap-2">
              <AnimatePresence mode="wait">
                {hasVariants ? (
                  <button
                    type="button"
                    onClick={() => setIsSelectingOptions(true)}
                    className="w-full py-3 px-4 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 font-extrabold text-[11px] uppercase tracking-wider flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
                  >
                    <ShoppingBagIcon className="w-4 h-4" />
                    <span>
                      {totalProductQuantity > 0
                        ? `In Bag (${totalProductQuantity}) • Options`
                        : 'Select Options'}
                    </span>
                  </button>
                ) : currentVariantQuantity > 0 ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    className="flex items-center justify-between bg-stone-100 dark:bg-stone-800 rounded-xl p-1 border border-stone-200/70 dark:border-stone-700"
                  >
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        decreaseQuantity(product.id, {});
                      }}
                      className="p-2 bg-white dark:bg-stone-900 hover:bg-stone-50 rounded-lg transition-colors shadow-2xs cursor-pointer"
                    >
                      {currentVariantQuantity === 1 ? (
                        <TrashIcon className="w-4 h-4 text-rose-500" />
                      ) : (
                        <MinusIcon className="w-4 h-4 text-stone-700 dark:text-stone-200" />
                      )}
                    </button>
                    <span className="px-3 text-sm font-black text-stone-900 dark:text-white">
                      {currentVariantQuantity} in Bag
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleActionTrigger();
                      }}
                      className="p-2 bg-white dark:bg-stone-900 hover:bg-stone-50 rounded-lg transition-colors shadow-2xs cursor-pointer"
                    >
                      <PlusIcon className="w-4 h-4 text-emerald-600" />
                    </button>
                  </motion.div>
                ) : (
                  <button
                    type="button"
                    onClick={handleActionTrigger}
                    className="w-full py-3 px-4 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 font-extrabold text-[11px] uppercase tracking-wider flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
                  >
                    <ShoppingBagIcon className="w-4 h-4" />
                    <span>Add to Cart</span>
                  </button>
                )}
              </AnimatePresence>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsQuickBuyOpen(true);
                }}
                style={{ backgroundColor: primary }}
                className="w-full py-2.5 px-4 rounded-xl text-stone-950 font-black text-[10px] uppercase tracking-wider shadow-xs hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <BoltIcon className="w-3.5 h-3.5" />
                <span>1-Tap Quick Buy</span>
              </button>
            </div>
          </div>
        </div>
      </motion.article>

      {/* ================= OPTIONS SELECTION MODAL ================= */}
      <AnimatePresence>
        {isSelectingOptions && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Configure ${product.name}`}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSelectingOptions(false)}
              className="absolute inset-0 bg-stone-950/50 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              transition={{ type: 'spring', duration: 0.4 }}
              className="relative w-full max-w-md bg-white dark:bg-stone-900 rounded-[2rem] shadow-2xl overflow-hidden border border-stone-200/70 dark:border-stone-800 flex flex-col z-10"
            >
              <div style={{ backgroundColor: primary }} className="h-2 w-full" />

              <button
                type="button"
                aria-label="Close options modal"
                onClick={() => setIsSelectingOptions(false)}
                className="absolute top-5 right-5 p-2 bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 rounded-full hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4" />
              </button>

              <div className="p-6 sm:p-7 space-y-5">
                {/* Product Mini Header */}
                <div className="flex items-center gap-3.5 pr-8">
                  <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-stone-100 dark:bg-stone-800 shrink-0">
                    <Image
                      src={imageSrc}
                      alt={product.name || 'Pet Product'}
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <span
                      style={{ color: primary }}
                      className="text-[10px] font-black uppercase tracking-widest block mb-0.5"
                    >
                      Customize Fit & Style
                    </span>
                    <h3 className="text-lg font-black text-stone-900 dark:text-white tracking-tight leading-snug line-clamp-2">
                      {product.name}
                    </h3>
                  </div>
                </div>

                {/* Variant Option Groups */}
                <div className="space-y-5 overflow-y-auto max-h-[50vh] pr-1 [scrollbar-width:thin]">
                  {Object.entries(groupedVariants).map(([category, items]) => (
                    <div key={category} className="space-y-2.5">
                      <p className="text-xs font-extrabold text-stone-500 dark:text-stone-400 uppercase tracking-wider">
                        Select {category}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {items.map((opt) => {
                          const isSelected =
                            selectedOptions[category] === opt.name;
                          return (
                            <button
                              key={opt.name}
                              type="button"
                              onClick={() =>
                                setSelectedOptions({
                                  ...selectedOptions,
                                  [category]: opt.name,
                                })
                              }
                              style={{
                                borderColor: isSelected ? primary : undefined,
                                backgroundColor: isSelected ? primary : undefined,
                              }}
                              className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                                isSelected
                                  ? 'text-stone-950 shadow-sm'
                                  : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:border-stone-300'
                              }`}
                            >
                              {opt.name}
                              {opt.extraPrice > 0 &&
                                ` (+KSh ${opt.extraPrice.toLocaleString()})`}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Modal Footer */}
                <div className="pt-4 border-t border-stone-100 dark:border-stone-800 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex flex-col leading-tight">
                      <span className="text-[10px] font-extrabold text-stone-400 uppercase tracking-wider">
                        Total Price
                      </span>
                      <span className="text-xl font-black text-stone-900 dark:text-white">
                        KSh {calculatedPrices.finalPrice.toLocaleString()}
                      </span>
                    </div>

                    <div className="flex items-center">
                      {!allOptionsSelected ? (
                        <button
                          type="button"
                          disabled
                          className="px-5 py-3 bg-stone-200 dark:bg-stone-800 text-stone-500 rounded-xl font-black text-xs uppercase tracking-wider cursor-not-allowed"
                        >
                          Select Options
                        </button>
                      ) : currentVariantQuantity > 0 ? (
                        <div className="flex items-center bg-stone-100 dark:bg-stone-800 rounded-xl p-1 border border-stone-200/70 dark:border-stone-700">
                          <button
                            type="button"
                            aria-label="Decrease variant quantity"
                            onClick={() =>
                              decreaseQuantity(product.id, selectedOptions)
                            }
                            className="p-2 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 rounded-lg shadow-2xs cursor-pointer"
                          >
                            <MinusIcon className="w-4 h-4" />
                          </button>
                          <span className="px-4 text-sm font-black text-stone-900 dark:text-white min-w-[2.25rem] text-center">
                            {currentVariantQuantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase variant quantity"
                            onClick={() =>
                              addToCart({
                                ...product,
                                finalPrice: calculatedPrices.finalPrice,
                                sellingPrice:
                                  calculatedPrices.sellingPrice ||
                                  product.sellingPrice,
                                selectedOptions,
                              })
                            }
                            className="p-2 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 rounded-lg shadow-2xs cursor-pointer"
                          >
                            <PlusIcon className="w-4 h-4 text-emerald-600" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            addToCart({
                              ...product,
                              finalPrice: calculatedPrices.finalPrice,
                              sellingPrice:
                                calculatedPrices.sellingPrice ||
                                product.sellingPrice,
                              selectedOptions,
                            })
                          }
                          style={{ backgroundColor: primary }}
                          className="px-6 py-3.5 text-stone-950 rounded-xl font-black text-xs uppercase tracking-wider shadow-md hover:brightness-105 active:scale-95 transition-all cursor-pointer"
                        >
                          Add to Bag
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      <WhatsAppIcon className="w-4 h-4" />
                      <span>Ask on WhatsApp</span>
                    </a>

                    <Link
                      href={productUrl}
                      onClick={() => setIsSelectingOptions(false)}
                      className="font-bold text-stone-500 hover:text-stone-900 dark:hover:text-white underline underline-offset-4"
                    >
                      Full Details
                    </Link>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <UniversalQuickBuyDrawer
        isOpen={isQuickBuyOpen}
        product={product}
        storeId={storeFormData?.id || (product as any)?.companyId}
        onClose={() => setIsQuickBuyOpen(false)}
      />
    </>
  );
};

export default ProductCard;