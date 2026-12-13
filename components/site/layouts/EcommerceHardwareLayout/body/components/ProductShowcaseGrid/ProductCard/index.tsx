'use client';

import React, { useState, useMemo } from 'react';
import { getTenantProductPublicUrl } from '@/lib/ghuba-slug';
import { motion, AnimatePresence } from 'framer-motion';
import {
  PlusIcon,
  ShoppingBagIcon,
  ShieldCheckIcon,
  BoltIcon,
  XMarkIcon,
  VideoCameraIcon,
  CheckIcon,
  ArrowUpRightIcon,
  AdjustmentsHorizontalIcon,
} from '@heroicons/react/24/solid';
import { MarketListingForm, VariantOptionItem } from '@/types/typings';
import { useStateContext } from '@/contexts/ContextProvider';
import { useStoreContext } from '@/contexts/StoreContext';
import { resolveProductMedia } from '@/lib/product-media-resolver';
import Link from 'next/link';
import Image from 'next/image';
import UniversalQuickBuyDrawer from '@/components/site/shared/UniversalQuickBuyDrawer';

interface ProductCardProps {
  product: MarketListingForm;
}

const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.658 1.435 5.63 1.435h.008c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

export default function ProductCard({ product }: ProductCardProps) {
  const { cart, addToCart } = useStateContext();
  const { storeFormData } = useStoreContext();

  const [isQuickBuyOpen, setIsQuickBuyOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [justAdded, setJustAdded] = useState(false);

  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';
  const currency = storeFormData?.themeSettings?.currency || 'KES';
  const { name, finalPrice, sellingPrice, option } = product;

  const productHref = useMemo(
    () => getTenantProductPublicUrl('/hardwareecommerce/products', product),
    [product]
  );

  const categoryLabel = useMemo(() => {
    const rawCat =
      (product as any)?.category?.name ||
      (product as any)?.categoryName ||
      (typeof (product as any)?.category === 'string' ? (product as any).category : null);
    return rawCat && String(rawCat).trim() ? String(rawCat).trim() : 'Hardware Supply';
  }, [product]);

  const rawOptionsList = useMemo(() => (option || []) as VariantOptionItem[], [option]);

  const groupedCategories = useMemo(() => {
    const groups: Record<string, VariantOptionItem[]> = {};
    rawOptionsList.forEach((item) => {
      if (!groups[item.category]) groups[item.category] = [];
      groups[item.category].push(item);
    });
    return groups;
  }, [rawOptionsList]);

  const hasOptions = Object.keys(groupedCategories).length > 0;

  const currentSurcharge = useMemo(() => {
    let totalSurcharge = 0;
    Object.entries(selectedOptions).forEach(([catKey, chosenVal]) => {
      const match = groupedCategories[catKey]?.find((v) => v.name === chosenVal);
      if (match) totalSurcharge += match.extraPrice || 0;
    });
    return totalSurcharge;
  }, [selectedOptions, groupedCategories]);

  const activeBasePrice = finalPrice ?? sellingPrice ?? 0;
  const liveCalculatedPrice = activeBasePrice + currentSurcharge;

  const currentCompositeKey = useMemo(() => {
    if (!hasOptions) return product.id;
    const sortedOptions = Object.keys(selectedOptions)
      .sort()
      .reduce((acc, key) => ({ ...acc, [key]: selectedOptions[key] }), {});
    return `${product.id}-${JSON.stringify(sortedOptions)}`;
  }, [selectedOptions, product.id, hasOptions]);

  const totalProductQuantity = useMemo(() => {
    return (cart || [])
      .filter((item: any) => item.id === product.id)
      .reduce((acc: number, curr: any) => acc + (curr.quantity || 0), 0);
  }, [cart, product.id]);

  const triggerAddedFeedback = () => {
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  const openOptionSelector = () => {
    if (hasOptions) {
      const defaults: Record<string, string> = {};
      Object.entries(groupedCategories).forEach(([category, variants]) => {
        if (variants.length > 0) defaults[category] = variants[0].name;
      });
      setSelectedOptions(defaults);
    }
    setIsModalOpen(true);
  };

  const handleAddToCart = () => {
    addToCart({
      ...product,
      uid: currentCompositeKey,
      finalPrice: liveCalculatedPrice,
      selectedOptions: hasOptions ? { ...selectedOptions } : undefined,
    });
    triggerAddedFeedback();
  };

  const handleCommitSelection = () => {
    handleAddToCart();
    setIsModalOpen(false);
  };

  const whatsappNumber = `${storeFormData?.contactPhone || '254732771353'}`.replace(/\D/g, '');
  const skuCode = (product.id || 'ITEM').slice(0, 6).toUpperCase();
  const message = encodeURIComponent(
    `Hello, I'm inquiring about SKU ${skuCode} ("${name}") listed at ${currency} ${activeBasePrice.toLocaleString()}. Is it available for dispatch?`
  );
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${message}`;

  const discount =
    sellingPrice && finalPrice && sellingPrice > finalPrice
      ? Math.round(((sellingPrice - finalPrice) / sellingPrice) * 100)
      : null;

  const resolvedMedia = useMemo(() => resolveProductMedia(product), [product]);
  const imageSrc =
    resolvedMedia.thumbnailUrl ||
    resolvedMedia.primaryImageUrl ||
    'https://images.unsplash.com/photo-1581244277943-fe4a9c777189';

  return (
    <>
      <article className="group relative h-full flex flex-col bg-white dark:bg-[#111114] text-zinc-900 dark:text-zinc-100 transition-colors duration-300 select-none">
        {/* ===================================================================
            1. VISUAL STAGE & TELEMETRY OVERLAYS
        ==================================================================== */}
        <div className="relative aspect-[4/3] sm:aspect-square w-full overflow-hidden bg-gradient-to-b from-zinc-50 via-zinc-100/70 to-zinc-100 dark:from-zinc-900/90 dark:via-zinc-900/50 dark:to-zinc-950 border-b border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-center">
          {/* Subtle Blueprint Crosshair Grid inside Media Bay */}
          <div
            className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none text-zinc-900 dark:text-white"
            style={{
              backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
              backgroundSize: '24px 24px',
            }}
          />

          <Link
            href={productHref}
            aria-label={`View ${name}`}
            className="relative w-full h-full p-4 sm:p-6 flex items-center justify-center z-10"
          >
            <div className="relative w-full h-full">
              <Image
                decoding="async"
                src={imageSrc}
                alt={name}
                fill
                sizes="(max-width: 640px) 85vw, (max-width: 1024px) 45vw, 25vw"
                className="object-contain transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                {...(resolvedMedia.blurDataUrl
                  ? { placeholder: 'blur', blurDataURL: resolvedMedia.blurDataUrl }
                  : {})}
              />
            </div>
          </Link>

          {/* Top-Left Status Badges */}
          <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 flex flex-col items-start gap-1.5 z-20 pointer-events-none">
            {discount && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-red-600 text-white font-mono text-[10px] font-black tracking-tight uppercase shadow-xs">
                -{discount}% OFF
              </span>
            )}

            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md text-zinc-800 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-800 font-mono text-[9px] font-bold uppercase tracking-wider shadow-2xs">
              <ShieldCheckIcon className="w-3 h-3 text-emerald-500 flex-shrink-0" />
              <span>Verified</span>
            </span>

            {resolvedMedia.hasVideo && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-white font-mono text-[9px] font-extrabold uppercase tracking-wider shadow-xs"
                style={{ backgroundColor: primaryColor }}
              >
                <VideoCameraIcon className="w-3 h-3 flex-shrink-0" />
                <span>Demo</span>
              </span>
            )}
          </div>

          {/* Top-Right WhatsApp Trade Inquiry Button */}
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            aria-label={`Inquire about ${name} on WhatsApp`}
            title="Ask on WhatsApp"
            className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800 text-[#25D366] flex items-center justify-center shadow-xs hover:bg-[#25D366] hover:text-white hover:border-[#25D366] transition-all duration-200 active:scale-95"
          >
            <WhatsAppIcon className="w-4 h-4" />
          </a>

          {/* Bottom-Docked SKU & Spec Strip (Reveals on Desktop Hover, Subtle Pill on Mobile) */}
          <div className="absolute bottom-2 inset-x-2.5 sm:bottom-2.5 sm:inset-x-3 z-20 flex items-center justify-between px-2.5 py-1 rounded-lg bg-zinc-950/80 backdrop-blur-md border border-white/10 font-mono text-[9px] text-zinc-300 opacity-90 sm:opacity-0 sm:translate-y-1 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 transition-all duration-200 pointer-events-none">
            <span className="inline-flex items-center gap-1 font-bold text-white">
              <BoltIcon className="w-3 h-3" style={{ color: primaryColor }} />
              <span>PRO SPEC</span>
            </span>
            <span className="text-zinc-400">SKU // {skuCode}</span>
          </div>
        </div>

        {/* ===================================================================
            2. PRODUCT DETAILS & PRICING
        ==================================================================== */}
        <div className="p-3.5 sm:p-5 flex flex-col flex-1">
          {/* Category & Live Stock Row */}
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 truncate">
              {categoryLabel}
            </span>

            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 flex-shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>In Stock</span>
            </span>
          </div>

          {/* Product Title */}
          <Link
            href={productHref}
            className="group/title block mb-3"
          >
            <h3 className="text-sm sm:text-[15px] font-extrabold text-zinc-900 dark:text-white leading-snug line-clamp-2 group-hover/title:opacity-80 transition-opacity">
              {name}
            </h3>
          </Link>

          {/* Price Block */}
          <div className="mt-auto pt-3 border-t border-zinc-100 dark:border-zinc-800/80">
            <div className="flex items-baseline justify-between gap-2 mb-3">
              <div className="flex flex-col">
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-[10px] font-bold uppercase text-zinc-400 dark:text-zinc-500">
                    {currency}
                  </span>
                  <span className="text-lg sm:text-xl font-black text-zinc-950 dark:text-white tabular-nums tracking-tight leading-none">
                    {activeBasePrice.toLocaleString()}
                  </span>
                </div>
                {discount && sellingPrice && (
                  <span className="font-mono text-[11px] line-through text-zinc-400 dark:text-zinc-500 mt-0.5">
                    {currency} {sellingPrice.toLocaleString()}
                  </span>
                )}
              </div>

              {hasOptions && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 font-mono text-[9px] font-bold uppercase text-zinc-500 dark:text-zinc-400">
                  <AdjustmentsHorizontalIcon className="w-3 h-3" />
                  <span>Options</span>
                </span>
              )}
            </div>

            {/* ===============================================================
                3. BALANCED DUAL-ACTION ROW (Add to Cart + 1-Tap Quick Buy)
            ================================================================ */}
            <div className="grid grid-cols-1 xs:grid-cols-2 gap-2">
              {/* Primary Add / Configure / In-Cart Button */}
              <AnimatePresence mode="wait" initial={false}>
                {justAdded ? (
                  <motion.button
                    key="added-state"
                    initial={{ scale: 0.95 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0.95 }}
                    type="button"
                    onClick={hasOptions ? openOptionSelector : handleAddToCart}
                    className="h-10 px-3 rounded-xl bg-emerald-600 text-white font-extrabold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <CheckIcon className="w-4 h-4 flex-shrink-0" />
                    <span>Added</span>
                  </motion.button>
                ) : totalProductQuantity > 0 ? (
                  <motion.button
                    key="in-cart-state"
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={hasOptions ? openOptionSelector : handleAddToCart}
                    className="h-10 px-3 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 font-extrabold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-xs hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <ShoppingBagIcon
                      className="w-3.5 h-3.5 flex-shrink-0"
                      style={{ color: primaryColor }}
                    />
                    <span>In Cart ({totalProductQuantity})</span>
                  </motion.button>
                ) : (
                  <motion.button
                    key="add-state"
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={hasOptions ? openOptionSelector : handleAddToCart}
                    className="h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 text-zinc-900 dark:text-white font-extrabold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <PlusIcon className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{hasOptions ? 'Configure' : 'Add Cart'}</span>
                  </motion.button>
                )}
              </AnimatePresence>

              {/* 1-Tap Quick Buy CTA */}
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsQuickBuyOpen(true);
                }}
                style={{ backgroundColor: primaryColor }}
                className="h-10 px-3 rounded-xl text-white font-extrabold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm hover:brightness-105 transition-all cursor-pointer"
              >
                <BoltIcon className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Quick Buy</span>
              </motion.button>
            </div>
          </div>
        </div>
      </article>

      {/* =====================================================================
          SPECIFICATION CONFIGURATION MODAL
      ====================================================================== */}
      <AnimatePresence>
        {isModalOpen && hasOptions && (
          <div
            className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`spec-modal-title-${product.id}`}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="fixed inset-0 bg-zinc-950/75 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 28, scale: 0.98 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full sm:max-w-md bg-white dark:bg-[#121215] border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col z-10 text-zinc-900 dark:text-white max-h-[88vh]"
            >
              {/* Top Accent Bar */}
              <div
                className="w-full h-1"
                style={{ backgroundColor: primaryColor }}
              />

              {/* Modal Header */}
              <div className="p-5 sm:p-6 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <span
                    className="inline-block font-mono text-[10px] font-extrabold uppercase tracking-[0.2em] mb-1"
                    style={{ color: primaryColor }}
                  >
                    Specification Configurator
                  </span>
                  <h3
                    id={`spec-modal-title-${product.id}`}
                    className="text-base sm:text-lg font-black uppercase tracking-tight leading-snug line-clamp-2"
                  >
                    {name}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close configurator"
                  className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors flex-shrink-0"
                >
                  <XMarkIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Option Groups */}
              <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
                {Object.entries(groupedCategories).map(([optionKey, variantItems]) => (
                  <div key={optionKey} className="space-y-2.5">
                    <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Select {optionKey}
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      {variantItems.map((variant) => {
                        const isSelected = selectedOptions[optionKey] === variant.name;
                        return (
                          <button
                            key={variant.name}
                            type="button"
                            onClick={() =>
                              setSelectedOptions((prev) => ({
                                ...prev,
                                [optionKey]: variant.name,
                              }))
                            }
                            style={
                              isSelected
                                ? {
                                  borderColor: primaryColor,
                                  backgroundColor: `${primaryColor}14`,
                                }
                                : undefined
                            }
                            className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between min-h-[56px] ${isSelected
                                ? 'text-zinc-950 dark:text-white shadow-xs'
                                : 'bg-zinc-50 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                              }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-extrabold uppercase tracking-tight">
                                {variant.name}
                              </span>
                              {isSelected && (
                                <CheckIcon
                                  className="w-3.5 h-3.5 flex-shrink-0"
                                  style={{ color: primaryColor }}
                                />
                              )}
                            </div>

                            {variant.extraPrice > 0 ? (
                              <span
                                className="font-mono text-[10px] font-bold mt-1"
                                style={{ color: primaryColor }}
                              >
                                + {currency} {variant.extraPrice.toLocaleString()}
                              </span>
                            ) : (
                              <span className="font-mono text-[10px] text-zinc-400 mt-1">
                                Standard
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Modal Footer Total & Commit Action */}
              <div className="p-5 sm:p-6 bg-zinc-50 dark:bg-zinc-950 border-t border-zinc-200/80 dark:border-zinc-800/80 mt-auto">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Configured Total
                  </span>
                  <div className="text-right">
                    <span className="font-mono text-xs font-bold text-zinc-400 mr-1">
                      {currency}
                    </span>
                    <span className="text-xl sm:text-2xl font-black tracking-tight tabular-nums">
                      {liveCalculatedPrice.toLocaleString()}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCommitSelection}
                  style={{ backgroundColor: primaryColor }}
                  className="w-full py-3.5 px-5 rounded-xl text-white font-extrabold text-xs uppercase tracking-[0.16em] flex items-center justify-center gap-2 shadow-md hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer"
                >
                  <ShoppingBagIcon className="w-4 h-4" />
                  <span>Add Configured Item</span>
                  <ArrowUpRightIcon className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 1-Tap Quick Buy Drawer */}
      <UniversalQuickBuyDrawer
        isOpen={isQuickBuyOpen}
        product={product}
        storeId={storeFormData?.id || (product as any)?.companyId}
        onClose={() => setIsQuickBuyOpen(false)}
      />
    </>
  );
}