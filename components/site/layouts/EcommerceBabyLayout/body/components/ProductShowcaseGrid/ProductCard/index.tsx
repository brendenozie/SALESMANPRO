'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { getTenantProductPublicUrl } from '@/lib/ghuba-slug';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MinusIcon,
  PlusIcon,
  StarIcon,
  TrashIcon,
  ShoppingBagIcon,
  XMarkIcon,
  ArrowRightIcon,
  VideoCameraIcon,
  BoltIcon,
} from '@heroicons/react/24/solid';
import { HeartIcon as HeartOutlineIcon } from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon } from '@heroicons/react/24/solid';
import { resolveProductMedia } from '@/lib/product-media-resolver';
import { MarketListingForm, VariantOptionItem } from '@/types/typings';
import { useStateContext } from '@/contexts/ContextProvider';
import { useStoreContext } from '@/contexts/StoreContext';
import Link from 'next/link';
import Image from 'next/image';
import UniversalQuickBuyDrawer from '@/components/site/shared/UniversalQuickBuyDrawer';

interface ProductCardProps {
  product: MarketListingForm;
  variant?: 'grid' | 'list';
}

const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.658 1.435 5.63 1.435h.008c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

const ProductCard: React.FC<ProductCardProps> = ({ product, variant = 'grid' }) => {
  const [isQuickBuyOpen, setIsQuickBuyOpen] = useState(false);
  const [isOpenQuickView, setIsOpenQuickView] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});

  const { cart, addToCart, decreaseQuantity } = useStateContext();
  const { storeFormData } = useStoreContext();

  const primary = storeFormData?.themeSettings?.primaryColor || '#FF8FA3';
  const secondary = storeFormData?.themeSettings?.secondaryColor || '#3B82F6';

  const { name, images, finalPrice, sellingPrice, id } = product;
  const productUrl = getTenantProductPublicUrl('/babyecommerce/products', {
    id,
    name: name || '',
  });

  const groupedVariants = useMemo(() => {
    const options = (product.option || []) as VariantOptionItem[];
    return options.reduce((acc, item) => {
      if (!acc[item.category]) acc[item.category] = [];
      acc[item.category].push(item);
      return acc;
    }, {} as Record<string, VariantOptionItem[]>);
  }, [product.option]);

  const hasVariants = Object.keys(groupedVariants).length > 0;
  const allOptionsSelected = Object.keys(groupedVariants).every(
    (cat) => selectedOptions[cat]
  );

  useEffect(() => {
    const initialSelections: Record<string, string> = {};
    Object.entries(groupedVariants).forEach(([category, items]) => {
      if (items.length > 0) initialSelections[category] = items[0].name;
    });
    setSelectedOptions(initialSelections);
  }, [groupedVariants]);

  const calculatedPrices = useMemo(() => {
    const baseFinalPrice = finalPrice ?? sellingPrice ?? 0;
    const baseSellingPrice = sellingPrice ?? 0;
    let totalSurcharge = 0;

    Object.entries(selectedOptions).forEach(([category, optionName]) => {
      const match = groupedVariants[category]?.find((v) => v.name === optionName);
      if (match?.extraPrice) totalSurcharge += match.extraPrice;
    });

    return {
      finalPrice: baseFinalPrice + totalSurcharge,
      sellingPrice:
        baseSellingPrice > 0 ? baseSellingPrice + totalSurcharge : undefined,
    };
  }, [selectedOptions, groupedVariants, finalPrice, sellingPrice]);

  const currentVariantQuantity = useMemo(() => {
    const match = cart.find((item: any) => {
      if (item.id !== id) return false;
      if (hasVariants) {
        if (!item.selectedOptions) return false;
        return Object.entries(selectedOptions).every(
          ([cat, val]) => item.selectedOptions[cat] === val
        );
      }
      return true;
    });
    return match?.quantity || 0;
  }, [cart, id, selectedOptions, hasVariants]);

  const totalProductQuantity = useMemo(() => {
    return cart
      .filter((item: any) => item.id === id)
      .reduce((sum: number, item: any) => sum + (item.quantity || 0), 0);
  }, [cart, id]);

  const optionsSummary = Object.entries(selectedOptions)
    .map(([cat, val]) => `${cat}: ${val}`)
    .join(', ');
  const whatsappNumber = `${storeFormData?.contactPhone || '254700000000'}`.replace(
    /\D/g,
    ''
  );
  const message = encodeURIComponent(
    `Hi! I'm looking at "${name}"${
      optionsSummary ? ` (${optionsSummary})` : ''
    } priced at KSh ${calculatedPrices.finalPrice.toLocaleString()} for my little one. Could you share availability details?`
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
    images?.[0] ||
    'https://images.unsplash.com/photo-1519408230728-0c7c8f0b2c5f';

  const handleAddToCart = (e?: React.MouseEvent, bypassModalCheck = false) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (hasVariants && !bypassModalCheck) {
      setIsOpenQuickView(true);
      return;
    }
    addToCart({
      ...product,
      finalPrice: calculatedPrices.finalPrice,
      sellingPrice: calculatedPrices.sellingPrice || product.sellingPrice,
      selectedOptions: { ...selectedOptions },
    });
  };

  const handleDecreaseQuantity = (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (typeof decreaseQuantity === 'function') {
      decreaseQuantity(id, { selectedOptions });
    }
  };

  /* ------------------------------------------------------------------------ */
  /* LIST CARD VARIANT (Used in 4-Column Curation Showcase)                   */
  /* ------------------------------------------------------------------------ */
  if (variant === 'list') {
    return (
      <>
        <div
          onClick={() => setIsOpenQuickView(true)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIsOpenQuickView(true);
            }
          }}
          className="group relative flex items-center gap-3.5 sm:gap-4 bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 p-3 rounded-[1.75rem] transition-all duration-300 hover:shadow-[0_14px_30px_-8px_rgba(0,0,0,0.08)] dark:hover:shadow-none hover:-translate-y-0.5 hover:border-zinc-300 dark:hover:border-zinc-700 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900"
        >
          {/* Image Thumbnail */}
          <div className="relative w-20 h-20 sm:w-22 sm:h-22 rounded-2xl bg-zinc-100 dark:bg-zinc-800 overflow-hidden shrink-0 border border-zinc-100 dark:border-zinc-700/60">
            <Image
              decoding="async"
              src={imageSrc}
              alt={name || 'Baby Product'}
              fill
              sizes="88px"
              className="object-cover group-hover:scale-105 transition-transform duration-500"
              {...(resolvedMedia.blurDataUrl
                ? { placeholder: 'blur', blurDataURL: resolvedMedia.blurDataUrl }
                : {})}
            />
            {discount && (
              <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[9px] font-black text-white bg-rose-500 shadow-2xs">
                -{discount}%
              </span>
            )}
          </div>

          {/* Info & Pricing */}
          <div className="flex-1 min-w-0 pr-1">
            <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate group-hover:text-zinc-950 dark:group-hover:text-white transition-colors">
              {name}
            </h4>

            <div className="mt-1 flex items-center gap-2 flex-wrap">
              <span className="text-sm sm:text-base font-black text-zinc-900 dark:text-white">
                KSh {calculatedPrices.finalPrice.toLocaleString()}
              </span>
              {calculatedPrices.sellingPrice &&
                calculatedPrices.sellingPrice > calculatedPrices.finalPrice && (
                  <span className="text-[11px] line-through text-zinc-400 dark:text-zinc-500 font-medium">
                    KSh {calculatedPrices.sellingPrice.toLocaleString()}
                  </span>
                )}
            </div>

            <div className="mt-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              <span>{hasVariants ? 'Select Options' : 'Quick View'}</span>
              {totalProductQuantity > 0 && (
                <span
                  className="px-2 py-0.5 rounded-full text-white text-[9px]"
                  style={{ backgroundColor: primary }}
                >
                  {totalProductQuantity} in bag
                </span>
              )}
            </div>
          </div>

          {/* Quick Add / Inspect Action Button */}
          <button
            type="button"
            aria-label={hasVariants ? `Choose options for ${name}` : `Quick add ${name}`}
            onClick={(e) => {
              if (!hasVariants) {
                handleAddToCart(e, true);
              } else {
                e.stopPropagation();
                setIsOpenQuickView(true);
              }
            }}
            className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 group-hover:bg-zinc-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-zinc-900 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            {hasVariants ? (
              <ArrowRightIcon className="h-4 w-4" />
            ) : (
              <PlusIcon className="h-4 w-4" />
            )}
          </button>
        </div>

        <AnimatePresence>{isOpenQuickView && renderQuickViewModal()}</AnimatePresence>
      </>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* GRID CARD VARIANT (Full Storefront Card)                                 */
  /* ------------------------------------------------------------------------ */
  return (
    <>
      <div className="relative flex flex-col bg-white dark:bg-zinc-900 rounded-[2rem] sm:rounded-[2.25rem] p-3.5 sm:p-4 transition-all duration-300 group border border-zinc-200/70 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-[0_20px_45px_-12px_rgba(0,0,0,0.08)] dark:hover:shadow-none">
        {/* Media Frame */}
        <div className="relative aspect-[4/4.2] w-full rounded-[1.5rem] sm:rounded-[1.75rem] overflow-hidden bg-zinc-100 dark:bg-zinc-800/60">
          <Link href={productUrl} className="block h-full w-full">
            <Image
              decoding="async"
              src={imageSrc}
              alt={name || 'Baby Product'}
              fill
              sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 25vw"
              className="object-cover transition-transform duration-700 group-hover:scale-105"
              {...(resolvedMedia.blurDataUrl
                ? { placeholder: 'blur', blurDataURL: resolvedMedia.blurDataUrl }
                : {})}
            />
          </Link>

          {resolvedMedia.hasVideo && (
            <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1 bg-zinc-950/85 backdrop-blur-xs text-white text-[9px] font-black px-2.5 py-1 rounded-full border border-white/10 uppercase tracking-wider pointer-events-none">
              <VideoCameraIcon className="w-3 h-3 text-emerald-400" />
              <span>Video</span>
            </div>
          )}

          {/* Discount Badge */}
          {discount && (
            <div
              className="absolute top-3 left-3 px-3 py-1 rounded-full text-[10px] font-black text-white uppercase tracking-wider shadow-xs pointer-events-none"
              style={{ backgroundColor: secondary }}
            >
              {discount}% OFF
            </div>
          )}

          {/* Top-Right Action Pills */}
          <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Ask about ${name} on WhatsApp`}
              onClick={(e) => e.stopPropagation()}
              className="p-2.5 rounded-full bg-emerald-500/95 hover:bg-emerald-500 backdrop-blur-md text-white shadow-xs hover:scale-105 transition-all active:scale-95"
            >
              <WhatsAppIcon className="w-4 h-4" />
            </a>

            <button
              type="button"
              aria-label={isSaved ? `Remove ${name} from saved` : `Save ${name}`}
              onClick={(e) => {
                e.stopPropagation();
                setIsSaved((prev) => !prev);
              }}
              className="p-2.5 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md shadow-xs text-zinc-500 hover:text-rose-500 transition-colors cursor-pointer"
            >
              {isSaved ? (
                <HeartSolidIcon className="w-4 h-4 text-rose-500" />
              ) : (
                <HeartOutlineIcon className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Floating Quick Bag Button */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            aria-label={`Quick view ${name}`}
            onClick={() => setIsOpenQuickView(true)}
            className="absolute bottom-3 right-3 p-3 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 shadow-lg opacity-100 lg:opacity-0 lg:translate-y-2 lg:group-hover:opacity-100 lg:group-hover:translate-y-0 transition-all duration-300 cursor-pointer"
          >
            <ShoppingBagIcon className="w-4 h-4 sm:w-5 sm:h-5" />
          </motion.button>
        </div>

        {/* Card Body */}
        <div className="px-1 pt-4 pb-1 flex flex-col flex-grow">
          <div className="flex justify-between items-center mb-1.5">
            <div className="flex items-center gap-1 text-amber-400">
              <StarIcon className="w-3.5 h-3.5" />
              <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                4.9
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpenQuickView(true)}
              style={{ color: primary }}
              className="text-[10px] font-black uppercase tracking-widest hover:underline cursor-pointer"
            >
              {hasVariants ? 'Options' : 'Quick View'}
            </button>
          </div>

          <Link href={productUrl}>
            <h4 className="text-base font-bold text-zinc-900 dark:text-zinc-100 line-clamp-1 group-hover:text-zinc-700 dark:group-hover:text-white transition-colors">
              {name}
            </h4>
          </Link>

          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-lg sm:text-xl font-black text-zinc-900 dark:text-white">
              KSh {calculatedPrices.finalPrice.toLocaleString()}
            </span>
            {calculatedPrices.sellingPrice &&
              calculatedPrices.sellingPrice > calculatedPrices.finalPrice && (
                <span className="text-xs line-through text-zinc-400 dark:text-zinc-500 font-medium">
                  KSh {calculatedPrices.sellingPrice.toLocaleString()}
                </span>
              )}
          </div>

          <div className="mt-4 pt-1 space-y-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsQuickBuyOpen(true);
              }}
              className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-[10px] uppercase tracking-wider shadow-2xs active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BoltIcon className="w-3.5 h-3.5" />
              <span>1-Tap Quick Buy</span>
            </button>

            <AnimatePresence mode="wait">
              {hasVariants ? (
                <button
                  type="button"
                  onClick={() => setIsOpenQuickView(true)}
                  className="w-full py-3 rounded-xl text-white font-bold text-xs uppercase tracking-wider shadow-sm hover:brightness-105 transition-all cursor-pointer"
                  style={{ backgroundColor: primary }}
                >
                  {totalProductQuantity > 0
                    ? `In Bag (${totalProductQuantity}) • Options`
                    : 'Choose Size / Options'}
                </button>
              ) : currentVariantQuantity > 0 ? (
                <div className="flex items-center justify-between bg-zinc-100 dark:bg-zinc-800/70 p-1 rounded-xl border border-zinc-200/70 dark:border-zinc-700">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={handleDecreaseQuantity}
                    className="p-2 rounded-lg bg-white dark:bg-zinc-900 shadow-2xs text-zinc-700 dark:text-zinc-200 hover:text-rose-500 transition-colors cursor-pointer"
                  >
                    {currentVariantQuantity === 1 ? (
                      <TrashIcon className="h-3.5 w-3.5" />
                    ) : (
                      <MinusIcon className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <span className="font-extrabold text-sm text-zinc-900 dark:text-zinc-100">
                    {currentVariantQuantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={(e) => handleAddToCart(e, true)}
                    className="p-2 rounded-lg bg-white dark:bg-zinc-900 shadow-2xs text-zinc-700 dark:text-zinc-200 hover:text-sky-600 transition-colors cursor-pointer"
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={(e) => handleAddToCart(e, true)}
                  className="w-full py-3 rounded-xl text-white font-bold text-xs uppercase tracking-wider shadow-sm hover:brightness-105 transition-all cursor-pointer"
                  style={{ backgroundColor: primary }}
                >
                  Add to Cart
                </button>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <AnimatePresence>{isOpenQuickView && renderQuickViewModal()}</AnimatePresence>

      <UniversalQuickBuyDrawer
        isOpen={isQuickBuyOpen}
        product={product}
        storeId={storeFormData?.id || (product as any)?.companyId}
        onClose={() => setIsQuickBuyOpen(false)}
      />
    </>
  );

  /* ------------------------------------------------------------------------ */
  /* QUICK VIEW MODAL                                                         */
  /* ------------------------------------------------------------------------ */
  function renderQuickViewModal() {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label={name || 'Product Quick View'}
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setIsOpenQuickView(false)}
          className="absolute inset-0 bg-zinc-950/50 backdrop-blur-xs"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          className="relative w-full max-w-md bg-white dark:bg-zinc-900 rounded-[2rem] shadow-2xl p-6 overflow-hidden border border-zinc-200/70 dark:border-zinc-800 max-h-[88vh] overflow-y-auto"
        >
          <button
            type="button"
            aria-label="Close quick view"
            onClick={() => setIsOpenQuickView(false)}
            className="absolute top-4 right-4 p-2 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 rounded-full hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>

          <div className="flex gap-4 border-b border-zinc-100 dark:border-zinc-800 pb-4 mb-5 mt-1 pr-8">
            <div className="relative w-20 h-20 rounded-2xl bg-zinc-100 dark:bg-zinc-800 overflow-hidden shrink-0">
              <Image
                decoding="async"
                src={imageSrc}
                alt={name || 'Product'}
                fill
                sizes="80px"
                className="object-cover"
                {...(resolvedMedia.blurDataUrl
                  ? { placeholder: 'blur', blurDataURL: resolvedMedia.blurDataUrl }
                  : {})}
              />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400 dark:text-zinc-500 block mb-0.5">
                Quick View
              </span>
              <h3 className="text-base font-bold text-zinc-900 dark:text-white line-clamp-2">
                {name}
              </h3>
              <p className="text-lg font-black text-zinc-900 dark:text-white mt-1">
                KSh {calculatedPrices.finalPrice.toLocaleString()}
              </p>
            </div>
          </div>

          {hasVariants && (
            <div className="space-y-4 mb-6">
              {Object.entries(groupedVariants).map(([category, items]) => (
                <div key={category} className="space-y-2">
                  <p className="text-[10px] font-black uppercase text-zinc-500 dark:text-zinc-400 tracking-wider">
                    Select {category}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {items.map((opt) => {
                      const isSelected = selectedOptions[category] === opt.name;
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
                            backgroundColor: isSelected ? primary : undefined,
                            borderColor: isSelected ? primary : undefined,
                          }}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            isSelected
                              ? 'text-white shadow-xs'
                              : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-800/60 hover:border-zinc-300'
                          }`}
                        >
                          {opt.name}{' '}
                          {opt.extraPrice > 0 && `(+KSh ${opt.extraPrice})`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {currentVariantQuantity > 0 ? (
              <div className="flex items-center justify-between bg-zinc-100 dark:bg-zinc-800 p-1.5 rounded-xl w-full">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={handleDecreaseQuantity}
                  className="p-2.5 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 rounded-lg shadow-2xs cursor-pointer"
                >
                  {currentVariantQuantity === 1 ? (
                    <TrashIcon className="h-4 w-4" />
                  ) : (
                    <MinusIcon className="h-4 w-4" />
                  )}
                </button>
                <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                  {currentVariantQuantity} In Bag
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={(e) => handleAddToCart(e, true)}
                  className="p-2.5 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 rounded-lg shadow-2xs cursor-pointer"
                >
                  <PlusIcon className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={hasVariants && !allOptionsSelected}
                onClick={(e) => handleAddToCart(e, true)}
                className="w-full py-3.5 text-white font-bold text-xs uppercase tracking-widest rounded-xl disabled:opacity-40 shadow-sm cursor-pointer"
                style={{ backgroundColor: primary }}
              >
                Add to Bag
              </button>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsOpenQuickView(false);
                  setIsQuickBuyOpen(true);
                }}
                className="py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <BoltIcon className="w-3.5 h-3.5" />
                <span>Quick Buy</span>
              </button>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 text-zinc-800 dark:text-zinc-200 rounded-xl font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <WhatsAppIcon className="w-4 h-4 text-emerald-500" />
                <span>WhatsApp</span>
              </a>
            </div>

            <Link
              href={productUrl}
              onClick={() => setIsOpenQuickView(false)}
              className="block w-full text-center pt-2 text-xs font-bold text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white underline underline-offset-4"
            >
              View Full Product Details
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }
};

export default ProductCard;