'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MarketListingForm, VariantOptionItem } from '@/types/typings';
import { useStateContext } from '@/contexts/ContextProvider';
import { useStoreContext } from '@/contexts/StoreContext';
import Image from 'next/image';
import Link from 'next/link';
import { getTenantProductPublicUrl } from '@/lib/ghuba-slug';
import { resolveProductMedia } from '@/lib/product-media-resolver';
import {
  ShoppingBagIcon,
  PlusIcon,
  StarIcon,
  MinusIcon,
  FireIcon,
  ClockIcon,
  VideoCameraIcon,
  SparklesIcon,
  ArrowUpRightIcon,
} from '@heroicons/react/24/solid';
import { XMarkIcon, CheckIcon, AdjustmentsHorizontalIcon } from '@heroicons/react/24/outline';

const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.658 1.435 5.63 1.435h.008c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

interface DishCardProps {
  dish: MarketListingForm;
}

const DishCard: React.FC<DishCardProps> = React.memo(({ dish }) => {
  const { addToCart, decreaseQuantity, cart } = useStateContext();
  const { storeFormData } = useStoreContext();

  const resolvedMedia = useMemo(() => resolveProductMedia(dish), [dish]);
  const imageSrc =
    resolvedMedia.thumbnailUrl ||
    resolvedMedia.primaryImageUrl ||
    dish.images?.[0] ||
    '/placeholder-food.jpg';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});

  // 1. Safe Processing of Culinary Variant Arrays
  const activeVariants = useMemo(() => {
    const rawOptions = dish.option;
    if (!rawOptions) return [];
    if (typeof rawOptions === 'string') {
      try {
        return JSON.parse(rawOptions) as VariantOptionItem[];
      } catch {
        return [];
      }
    }
    return rawOptions as VariantOptionItem[];
  }, [dish.option]);

  // Group variant sub-items by category
  const groupedOptions = useMemo(() => {
    const groups: Record<string, string[]> = {};
    activeVariants.forEach((v) => {
      if (!groups[v.category]) groups[v.category] = [];
      if (!groups[v.category].includes(v.name)) {
        groups[v.category].push(v.name);
      }
    });
    return groups;
  }, [activeVariants]);

  const hasOptions = Object.keys(groupedOptions).length > 0;
  const optionCategoriesCount = Object.keys(groupedOptions).length;

  // 2. Hydrate Default Variants Setup
  useEffect(() => {
    if (hasOptions) {
      const initial: Record<string, string> = {};
      Object.entries(groupedOptions).forEach(([category, names]) => {
        if (names.length > 0) initial[category] = names[0];
      });
      setSelectedOptions(initial);
    }
  }, [groupedOptions, hasOptions]);

  // Lock body scroll when customization modal is open on mobile
  useEffect(() => {
    if (isModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isModalOpen]);

  // 3. Accumulate Dynamic Surcharge Configurations
  const totalSurcharge = useMemo(() => {
    let surcharge = 0;
    Object.entries(selectedOptions).forEach(([cat, val]) => {
      const match = activeVariants.find((v) => v.category === cat && v.name === val);
      if (match) surcharge += match.extraPrice || 0;
    });
    return surcharge;
  }, [selectedOptions, activeVariants]);

  const currentFinalPrice = (dish.finalPrice ?? 0) + totalSurcharge;
  const currentSellingPrice = (dish.sellingPrice ?? 0) + totalSurcharge;
  const hasDiscount = currentSellingPrice > currentFinalPrice;

  // 4. Matrix Generation for Match Signatures
  const currentKeySignature =
    hasOptions && Object.keys(selectedOptions).length > 0
      ? `${dish.id}-${Object.entries(selectedOptions)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([cat, val]) => `${cat}:${val}`)
        .join('-')}`
      : dish.id;

  // Exact variant match quantity in cart
  const currentVariantQuantity = useMemo(() => {
    return (
      cart.find((item: any) => {
        let itemKey = item.cartItemId;
        if (!itemKey && item.selectedOptions) {
          if (Array.isArray(item.selectedOptions)) {
            itemKey = `${item.id}-${[...item.selectedOptions]
              .sort((a, b) => a.category.localeCompare(b.category))
              .map((o) => `${o.category}:${o.name}`)
              .join('-')}`;
          } else {
            itemKey = `${item.id}-${Object.entries(item.selectedOptions)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([cat, val]) => `${cat}:${val}`)
              .join('-')}`;
          }
        }
        return (itemKey || item.id) === currentKeySignature;
      })?.quantity || 0
    );
  }, [cart, currentKeySignature]);

  // Total dish count across all variants in cart
  const totalDishQuantity = useMemo(() => {
    return cart
      .filter((item: any) => item.id === dish.id)
      .reduce((sum: number, item: any) => sum + item.quantity, 0);
  }, [cart, dish.id]);

  // WhatsApp Kitchen Concierge Link
  const cleanPhone = (storeFormData?.contactPhone || '254732771353').replace(/\D/g, '');
  const customMessage = encodeURIComponent(
    `Hi! I'd like to order / inquire about "${dish.name}"${hasOptions
      ? ` (${Object.entries(selectedOptions)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ')})`
      : ''
    } — Kes ${currentFinalPrice.toLocaleString()}.`
  );
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${customMessage}`;

  const productHref = useMemo(() => {
    return getTenantProductPublicUrl('/restaurent/products', dish);
  }, [dish]);

  const handlePrimaryAction = () => {
    if (hasOptions) {
      setIsModalOpen(true);
    } else {
      addToCart({
        ...dish,
        finalPrice: currentFinalPrice,
        sellingPrice: currentSellingPrice,
      });
    }
  };

  const handleCommitSelection = () => {
    const selectedOptionsArray = Object.entries(selectedOptions).map(([category, name]) => {
      const match = activeVariants.find((v) => v.category === category && v.name === name);
      return {
        category,
        name,
        extraPrice: match?.extraPrice || 0,
      };
    });

    addToCart({
      ...dish,
      finalPrice: currentFinalPrice,
      sellingPrice: currentSellingPrice,
      cartItemId: currentKeySignature,
      selectedOptions: selectedOptionsArray,
    });
  };

  return (
    <>
      <motion.article
        layout
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="group relative flex flex-col bg-white dark:bg-zinc-900/90 rounded-[2rem] border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden shadow-sm hover:shadow-2xl hover:shadow-orange-500/10 hover:border-orange-500/30 transition-all duration-500"
      >
        {/* Top Media Stage */}
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800">
          <Link href={productHref} className="block w-full h-full">
            <Image
              src={imageSrc}
              alt={dish.name}
              fill
              loading="lazy"
              decoding="async"
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              {...(resolvedMedia.blurDataUrl
                ? { placeholder: 'blur', blurDataURL: resolvedMedia.blurDataUrl }
                : {})}
            />
            {/* Subtle bottom vignette for crisp badge contrast */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent opacity-80 group-hover:opacity-90 transition-opacity" />
          </Link>

          {/* Top Floating Bar: Bestseller + Rating */}
          <div className="absolute top-3.5 inset-x-3.5 flex items-center justify-between pointer-events-none">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-950/75 backdrop-blur-md text-white text-[10px] font-bold uppercase tracking-wider border border-white/15 shadow-sm">
              <FireIcon className="w-3.5 h-3.5 text-orange-400" />
              Bestseller
            </span>

            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md text-zinc-900 dark:text-white text-xs font-extrabold shadow-sm border border-black/5 dark:border-white/10">
              <StarIcon className="w-3.5 h-3.5 text-amber-500" />
              <span>4.9</span>
            </div>
          </div>

          {/* Bottom Image Meta Strip: Prep Time + Media Indicator + In-Cart Badge */}
          <div className="absolute bottom-3 inset-x-3.5 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-white/95 text-[11px] font-semibold">
                <ClockIcon className="w-3.5 h-3.5 text-orange-400" />
                15–20 min
              </span>

              {resolvedMedia.hasVideo && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                  <VideoCameraIcon className="w-3.5 h-3.5" />
                  Reel
                </span>
              )}
            </div>

            {totalDishQuantity > 0 && (
              <motion.span
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="px-2.5 py-1 rounded-full bg-orange-600 text-white text-[11px] font-extrabold shadow-lg"
              >
                {totalDishQuantity} in order
              </motion.span>
            )}
          </div>
        </div>

        {/* Content & Controls Body */}
        <div className="p-5 sm:p-6 flex-grow flex flex-col">
          {/* Title & Quick Details Link */}
          <div className="flex items-start justify-between gap-3 mb-2">
            <Link
              href={productHref}
              className="group/title inline-flex items-start gap-1.5 text-zinc-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
            >
              <h3 className="text-lg sm:text-xl font-extrabold tracking-tight leading-snug line-clamp-1">
                {dish.name}
              </h3>
              <ArrowUpRightIcon className="w-4 h-4 mt-1 flex-shrink-0 opacity-40 group-hover/title:opacity-100 group-hover/title:translate-x-0.5 group-hover/title:-translate-y-0.5 transition-all" />
            </Link>
          </div>

          {/* Appetizing Description */}
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed mb-4">
            {dish.description ||
              'Freshly prepared to order using locally sourced ingredients and house-blended spices.'}
          </p>

          {/* Culinary Tags / Customization Hint */}
          <div className="flex flex-wrap items-center gap-1.5 mb-5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold">
              <SparklesIcon className="w-3 h-3" />
              Made Fresh
            </span>
            {hasOptions && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 text-[11px] font-semibold">
                <AdjustmentsHorizontalIcon className="w-3 h-3" />
                {optionCategoriesCount} {optionCategoriesCount === 1 ? 'Option' : 'Options'}
              </span>
            )}
          </div>

          {/* Price & Action Row */}
          <div className="mt-auto pt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-3">
            {/* Price Stack */}
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                {hasOptions ? 'From' : 'Price'}
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg sm:text-xl font-black text-zinc-900 dark:text-white tabular-nums">
                  <span className="text-xs font-bold text-orange-600 mr-0.5">KES</span>
                  {currentFinalPrice.toLocaleString()}
                </span>
                {hasDiscount && (
                  <span className="text-xs text-zinc-400 line-through tabular-nums">
                    {currentSellingPrice.toLocaleString()}
                  </span>
                )}
              </div>
            </div>

            {/* Action Cluster: WhatsApp Concierge + Primary Cart Action */}
            <div className="flex items-center gap-2">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Order or ask about ${dish.name} on WhatsApp`}
                title="Order or ask dietary questions on WhatsApp"
                className="w-11 h-11 rounded-2xl bg-[#25D366]/10 hover:bg-[#25D366] text-[#1da851] hover:text-white flex items-center justify-center transition-colors flex-shrink-0"
              >
                <WhatsAppIcon className="w-5 h-5" />
              </a>

              <AnimatePresence mode="wait" initial={false}>
                {hasOptions ? (
                  <motion.button
                    key="customize"
                    whileTap={{ scale: 0.96 }}
                    onClick={handlePrimaryAction}
                    className="h-11 px-4 sm:px-5 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 hover:bg-orange-600 dark:hover:bg-orange-500 hover:text-white font-bold text-xs tracking-wide flex items-center gap-2 shadow-sm transition-colors"
                  >
                    <AdjustmentsHorizontalIcon className="w-4 h-4" />
                    <span>{totalDishQuantity > 0 ? 'Customize +' : 'Customize'}</span>
                  </motion.button>
                ) : totalDishQuantity > 0 ? (
                  <motion.div
                    key="stepper"
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    className="h-11 flex items-center bg-orange-600 text-white rounded-2xl p-1 shadow-md shadow-orange-600/20"
                  >
                    <button
                      type="button"
                      onClick={() => decreaseQuantity(currentKeySignature, selectedOptions)}
                      aria-label="Decrease quantity"
                      className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-black/15 active:scale-90 transition"
                    >
                      <MinusIcon className="w-4 h-4 stroke-[2.5]" />
                    </button>
                    <span className="min-w-[28px] text-center text-sm font-black tabular-nums select-none">
                      {totalDishQuantity}
                    </span>
                    <button
                      type="button"
                      onClick={handleCommitSelection}
                      aria-label="Increase quantity"
                      className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-black/15 active:scale-90 transition"
                    >
                      <PlusIcon className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </motion.div>
                ) : (
                  <motion.button
                    key="add"
                    whileTap={{ scale: 0.96 }}
                    onClick={handlePrimaryAction}
                    className="h-11 px-4 sm:px-5 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 hover:bg-orange-600 dark:hover:bg-orange-500 hover:text-white font-bold text-xs tracking-wide flex items-center gap-2 shadow-sm transition-colors"
                  >
                    <ShoppingBagIcon className="w-4 h-4" />
                    <span>Add</span>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </motion.article>

      {/* Responsive Customization Drawer (Bottom Sheet on Mobile, Centered Modal on Desktop) */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center sm:p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="fixed inset-0 bg-zinc-950/70 backdrop-blur-sm"
            />

            {/* Modal Container */}
            <motion.div
              initial={{ opacity: 0, y: 60 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 60 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="relative w-full max-w-lg bg-white dark:bg-zinc-950 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl z-10 overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Mobile Drag Handle */}
              <div className="sm:hidden flex justify-center pt-3 pb-1">
                <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
              </div>

              {/* Dish Context Header */}
              <div className="flex items-center gap-4 p-5 sm:p-6 border-b border-zinc-100 dark:border-zinc-900">
                <div className="relative w-16 h-16 rounded-2xl overflow-hidden flex-shrink-0 bg-zinc-100 dark:bg-zinc-900">
                  <Image src={imageSrc} alt={dish.name} fill className="object-cover" />
                </div>

                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-orange-600">
                    Customize Your Dish
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-zinc-900 dark:text-white truncate">
                    {dish.name}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    Base price: KES {(dish.finalPrice ?? 0).toLocaleString()}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close customization modal"
                  className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center justify-center transition-colors flex-shrink-0"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Variant Groups */}
              <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1">
                {Object.entries(groupedOptions).map(([optionKey, values]) => (
                  <div key={optionKey} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-extrabold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                        {optionKey}
                      </label>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-900 text-zinc-500">
                        Required
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {values.map((val) => {
                        const isSelected = selectedOptions[optionKey] === val;
                        const matchingVariant = activeVariants.find(
                          (v) => v.category === optionKey && v.name === val
                        );
                        const extraPrice = matchingVariant?.extraPrice || 0;

                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              setSelectedOptions((prev) => ({ ...prev, [optionKey]: val }))
                            }
                            className={`p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 ${isSelected
                                ? 'bg-orange-600/10 dark:bg-orange-500/15 border-orange-600 text-zinc-900 dark:text-white ring-1 ring-orange-600'
                                : 'bg-zinc-50 dark:bg-zinc-900/60 border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                              }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-bold truncate">{val}</div>
                              <div
                                className={`text-[11px] font-semibold mt-0.5 ${extraPrice > 0
                                    ? 'text-orange-600 dark:text-orange-400'
                                    : 'text-zinc-400'
                                  }`}
                              >
                                {extraPrice > 0
                                  ? `+ KES ${extraPrice.toLocaleString()}`
                                  : 'Included'}
                              </div>
                            </div>

                            <div
                              className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${isSelected
                                  ? 'bg-orange-600 text-white'
                                  : 'border border-zinc-300 dark:border-zinc-700'
                                }`}
                            >
                              {isSelected && <CheckIcon className="w-3.5 h-3.5 stroke-[3]" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Sticky Footer Checkout Bar */}
              <div className="p-5 sm:p-6 border-t border-zinc-100 dark:border-zinc-900 bg-zinc-50/80 dark:bg-zinc-900/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block">
                      Item Total
                    </span>
                    <span className="text-xl sm:text-2xl font-black text-zinc-900 dark:text-white tabular-nums">
                      <span className="text-xs font-bold text-orange-600 mr-1">KES</span>
                      {currentFinalPrice.toLocaleString()}
                    </span>
                  </div>

                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#25D366]/15 text-[#1da851] hover:bg-[#25D366] hover:text-white text-xs font-bold transition-colors"
                  >
                    <WhatsAppIcon className="w-4 h-4" />
                    <span>Ask Chef</span>
                  </a>
                </div>

                {currentVariantQuantity === 0 ? (
                  <button
                    type="button"
                    onClick={handleCommitSelection}
                    className="w-full py-3.5 px-6 rounded-2xl bg-orange-600 hover:bg-orange-500 text-white font-extrabold text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-orange-600/25 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                  >
                    <ShoppingBagIcon className="w-4 h-4" />
                    <span>Add Custom Dish to Order</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-between bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-1 flex-1">
                      <button
                        type="button"
                        onClick={() => decreaseQuantity(currentKeySignature, selectedOptions)}
                        className="w-11 h-11 flex items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                      >
                        <MinusIcon className="w-4 h-4 stroke-[2.5]" />
                      </button>
                      <span className="text-xs sm:text-sm font-black text-zinc-900 dark:text-white">
                        {currentVariantQuantity} in Order
                      </span>
                      <button
                        type="button"
                        onClick={handleCommitSelection}
                        className="w-11 h-11 flex items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                      >
                        <PlusIcon className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="h-[52px] px-5 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 font-extrabold text-xs uppercase tracking-wider"
                    >
                      Done
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
});

DishCard.displayName = 'DishCard';

export default DishCard;