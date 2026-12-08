'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { AnimatePresence, motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';

// Contexts
import { useStateContext } from '@/contexts/ContextProvider';

// Icons
import {
  HeartIcon, StarIcon, BoltIcon, TrashIcon, MinusIcon, PlusIcon,
  ShoppingBagIcon, XMarkIcon, HomeIcon, BeakerIcon, KeyIcon,
  CalendarDaysIcon, VideoCameraIcon
} from '@heroicons/react/24/solid';
import {
  Square2StackIcon, MapPinIcon, CalendarIcon, BookmarkIcon, ShareIcon
} from '@heroicons/react/24/outline';
import { BookmarkIcon as BookmarkSolidIcon } from '@heroicons/react/24/solid';
import { useProductTelemetry } from '@/hooks/useProductTelemetry';

import { resolveProductType } from '@/lib/ghuba-product-type';
import { getListingPublicUrl } from '@/lib/ghuba-slug';
import { resolveProductMedia } from '@/lib/product-media-resolver';
import UniversalQuickBuyDrawer from '@/components/site/shared/UniversalQuickBuyDrawer';
import { useProductVariantEngine } from '@/hooks/useProductVariantEngine';
import { ProductVariantSelector } from '@/components/site/shared/ProductVariantSelector';

const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.658 1.435 5.63 1.435h.008c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

function GhubaProductCardComponent({ product, toggleLike, likedItems, priority = false }: any) {
  const router = useRouter();
  const { cart, addToCart, decreaseQuantity } = useStateContext();
  const { observeImpression, trackCardClick, trackShare, trackWhatsAppClick } = useProductTelemetry();

  const [mounted, setMounted] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [bookingName, setBookingName] = useState('');
  const [bookingPhone, setBookingPhone] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [bookingNotes, setBookingNotes] = useState('');
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [isQuickBuyOpen, setIsQuickBuyOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSaved, setIsSaved] = useState(Boolean(product.isSaved));

  const {
    resolved,
    selectAttribute,
    matchingCartItem,
    activeCartQuantity,
    allProductLinesInCart,
    buildCartPayload,
  } = useProductVariantEngine(product, {
    allowMarketplaceSourcing: true,
    cart,
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  const impressionContext = useMemo(() => ({
    marketplaceListingId: product?.id,
    productId: product?.productId,
    companyId: product?.companyId,
    sourceSection: "catalog_card",
  }), [product?.id, product?.productId, product?.companyId]);

  const cardRef = useMemo(() => observeImpression(impressionContext), [observeImpression, impressionContext]);

  const itemType = useMemo(() => resolveProductType(product), [product]);
  const displayTitle = itemType === "AUTO" && product.make ? `${product.make} ${product.model}` : product.name || product.title;

  const viewCountDisplay = useMemo(() => {
    const rawViews = product.views ?? product.viewsCount ?? product.viewCount ?? product.uniqueViews;
    if (typeof rawViews !== "number" || rawViews <= 0) return null;
    if (rawViews >= 1_000_000) return `${(rawViews / 1_000_000).toFixed(1)}M`;
    if (rawViews >= 1_000) return `${(rawViews / 1_000).toFixed(1)}k`;
    return `${rawViews}`;
  }, [product.views, product.viewsCount, product.viewCount, product.uniqueViews]);

  const handleToggleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextSaved = !isSaved;
    setIsSaved(nextSaved);
    try {
      await fetch(`/api/ghuba/listings/${product.id}/save`, {
        method: nextSaved ? "POST" : "DELETE",
      });
    } catch {
      setIsSaved(!nextSaved);
    }
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    trackShare({
      marketplaceListingId: product.id,
      productId: product.productId,
      companyId: product.companyId,
    });
    const url = typeof window !== "undefined" ? `${window.location.origin}${getListingPublicUrl(product)}` : "";
    if (navigator.share) {
      try {
        await navigator.share({ title: displayTitle, url });
      } catch {}
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
    }
  };

  const resolvedMedia = useMemo(() => resolveProductMedia(product), [product]);
  const primaryImage = resolvedMedia.primaryImageUrl;

  const canAddToCart = itemType === "ECOMMERCE";
  const hasOptions = canAddToCart && resolved.hasVariants;

  const quantity = hasOptions
    ? allProductLinesInCart.reduce((sum: number, line: any) => sum + (line.quantity || 0), 0)
    : activeCartQuantity;

  const handleActionClick = (e: React.MouseEvent) => {
    e.stopPropagation();

    if (!canAddToCart) {
      setIsBookingModalOpen(true);
      return;
    }

    if (hasOptions) {
      setFormError('');
      setIsModalOpen(true);
    } else {
      const payload = buildCartPayload(1);
      if (payload) addToCart(payload as any);
    }
  };

  const handleConfirmOptions = () => {
    if (!resolved.isValidSelection) {
      setFormError(resolved.validationError || 'Please select a valid configuration.');
      return;
    }
    const payload = buildCartPayload(1);
    if (payload) addToCart(payload as any);
    setIsModalOpen(false);
  };

  const whatsappNumber = `${product.company?.contactPhone || "254700000000"}`;
  const message = encodeURIComponent(`I'm interested in: ${displayTitle}. Could you provide more details?`);
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${message}`;

  const renderBadge = () => {
    if (itemType === "PROPERTY") {
      return (
        <div className="absolute top-3 left-0 z-20 bg-indigo-600 text-white text-[10px] font-black px-3 py-1 rounded-r-full shadow-md uppercase tracking-widest">
          {product.status === 'ACTIVE' ? 'Available' : 'Listing'}
        </div>
      );
    }
    if (itemType === "AUTO") {
      return (
        <div className="absolute top-3 left-0 z-20 bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 text-white text-[10px] font-black px-3 py-1 rounded-r-full shadow-md uppercase tracking-widest">
          {product.condition || 'Vehicle'}
        </div>
      );
    }
    if (itemType === "SERVICE") {
      return (
        <div className="absolute top-3 left-0 z-20 bg-emerald-600 text-white text-[10px] font-black px-3 py-1 rounded-r-full shadow-md uppercase tracking-widest">
          Service
        </div>
      );
    }
    const priceVal = Number(product.finalPrice ?? product.sellingPrice ?? 0);
    if (product.hasGrant || product.grantAvailable) {
      return (
        <div className="absolute top-3 left-0 z-20 bg-emerald-600 text-white text-[10px] font-black px-3 py-1 rounded-r-full shadow-md uppercase tracking-wider">
          Grant Available
        </div>
      );
    }
    if (product.isSponsored || product.sponsoredAccess) {
      return (
        <div className="absolute top-3 left-0 z-20 bg-indigo-600 text-white text-[10px] font-black px-3 py-1 rounded-r-full shadow-md uppercase tracking-wider">
          Sponsored
        </div>
      );
    }
    if (priceVal === 0 && product.sellingPrice !== undefined) {
      return (
        <div className="absolute top-3 left-0 z-20 bg-teal-600 text-white text-[10px] font-black px-3 py-1 rounded-r-full shadow-md uppercase tracking-wider">
          Free Offer
        </div>
      );
    }
    if (resolved.pricing.hasDiscount && resolved.pricing.discountPercentage > 0) {
      return (
        <div className="absolute top-3 left-0 z-20 bg-[#E63946] text-white text-[10px] font-black px-3 py-1 rounded-r-full shadow-md">
          {resolved.pricing.discountPercentage}% OFF
        </div>
      );
    }
    if (product.isOnOffer || product.isFlashDeal) {
      return (
        <div className="absolute top-3 left-0 z-20 bg-amber-500 text-zinc-950 text-[10px] font-black px-3 py-1 rounded-r-full shadow-md uppercase tracking-wider">
          Limited Offer
        </div>
      );
    }
    return null;
  };

  const renderQuickStats = () => {
    if (itemType === "PROPERTY") {
      const beds = product.bedrooms?.length > 0 ? product.bedrooms[0].type : "N/A";
      return (
        <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400 font-bold">
          <span className="flex items-center gap-1"><HomeIcon className="w-3 h-3" /> {beds}</span>
          <span className="flex items-center gap-1"><BeakerIcon className="w-3 h-3" /> {product.bathrooms || '-'}</span>
          <span className="flex items-center gap-1"><Square2StackIcon className="w-3 h-3" /> {product.area ? `${product.area} sqft` : '-'}</span>
        </div>
      );
    }
    if (itemType === "AUTO") {
      return (
        <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400 font-bold">
          <span className="flex items-center gap-1"><CalendarIcon className="w-3 h-3" /> {product.year || '-'}</span>
          <span className="flex items-center gap-1"><KeyIcon className="w-3 h-3" /> {product.transmission?.substring(0, 4) || '-'}</span>
          <span className="flex items-center gap-1"><MapPinIcon className="w-3 h-3" /> {product.mileage ? `${(product.mileage / 1000).toFixed(0)}k` : '-'}</span>
        </div>
      );
    }
    if (itemType === "SERVICE") {
      return (
        <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400 font-bold">
          <span className="flex items-center gap-1"><CalendarDaysIcon className="w-3 h-3" /> {product.duration || 'Flexible'}</span>
          <span className="flex items-center gap-1"><MapPinIcon className="w-3 h-3" /> {product.location || 'Local'}</span>
        </div>
      );
    }
    const hasGenuineReviews = (typeof product.reviews === 'number' && product.reviews > 0) || (typeof product.rating === 'number' && product.rating > 0);
    if (!hasGenuineReviews) {
      return (
        <div className="flex items-center gap-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wider">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>In Stock • Verified</span>
        </div>
      );
    }
    return (
      <div className="flex items-center space-x-0.5">
        {[...Array(5)].map((_, i) => (
          <StarIcon key={i} className={`h-3 w-3 ${i < Math.round(product.rating || 0) ? "text-amber-400" : "text-zinc-200 dark:text-zinc-700"}`} />
        ))}
        <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-bold ml-1.5">({product.reviews})</span>
      </div>
    );
  };

  const actionConfig = (() => {
    switch (itemType) {
      case "PROPERTY": return { icon: <CalendarDaysIcon className="w-3.5 h-3.5" />, text: "Schedule" };
      case "AUTO": return { icon: <CalendarDaysIcon className="w-3.5 h-3.5" />, text: "Inspect" };
      case "SERVICE": return { icon: <CalendarDaysIcon className="w-3.5 h-3.5" />, text: "Book" };
      case "ECOMMERCE":
      default: return { icon: <ShoppingBagIcon className="w-3.5 h-3.5" />, text: hasOptions ? "Options" : "Add" };
    }
  })();

  return (
    <>
      <div className="relative group h-full">
        <div
          ref={cardRef}
          onClick={() => {
            trackCardClick({
              marketplaceListingId: product.id,
              productId: product.productId,
              companyId: product.companyId,
              sourceSection: "catalog_card",
            });
            router.push(getListingPublicUrl(product));
          }}
          onMouseEnter={() => {
            const url = getListingPublicUrl(product);
            if (url) router.prefetch(url);
          }}
          className="relative h-full cursor-pointer bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-2xl sm:rounded-3xl overflow-hidden transition-all duration-200 shadow-sm hover:shadow-xl active:scale-[0.99] flex flex-col"
        >
          {/* --- IMAGE HEADER --- */}
          <div className="relative aspect-square overflow-hidden bg-zinc-100 dark:bg-zinc-950 shrink-0">
            {renderBadge()}

            {!imageLoaded && !imageError && (
              <div className="absolute inset-0 bg-gradient-to-tr from-zinc-200/50 via-zinc-100/50 to-zinc-200/50 dark:from-zinc-900 dark:via-zinc-800/80 dark:to-zinc-900 animate-pulse pointer-events-none" />
            )}

            <Image
              width={400}
              height={400}
              src={imageError ? 'https://via.placeholder.com/400x400?text=No+Image' : (resolvedMedia.thumbnailUrl || primaryImage)}
              alt={displayTitle}
              priority={priority}
              loading={priority ? undefined : "lazy"}
              decoding="async"
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className={`w-full h-full object-cover transition-opacity duration-300 group-hover:scale-105 ${
                imageLoaded ? 'opacity-100' : 'opacity-0'
              }`}
              onLoad={() => setImageLoaded(true)}
              onError={() => {
                setImageError(true);
                setImageLoaded(true);
              }}
              {...(resolvedMedia.blurDataUrl ? { placeholder: "blur", blurDataURL: resolvedMedia.blurDataUrl } : {})}
            />

            {/* Hover Details Overlay */}
            <div className="absolute inset-0 bg-black/20 dark:bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">
              <span className="bg-white/95 dark:bg-zinc-900/95 text-zinc-900 dark:text-zinc-100 font-bold text-[10px] uppercase tracking-widest px-4 py-2 rounded-full shadow-lg transform translate-y-3 group-hover:translate-y-0 transition-transform duration-300">
                View Details
              </span>
            </div>

            {/* Top Right Quick Actions */}
            <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Share listing"
                onClick={handleShare}
                className="p-1.5 sm:p-2 rounded-full bg-white/90 text-zinc-600 dark:bg-black/60 dark:text-zinc-300 hover:bg-white dark:hover:bg-black/80 transition-all hover:scale-110 active:scale-95 shadow-sm"
              >
                <ShareIcon className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                aria-label="Save to wishlist"
                onClick={handleToggleSave}
                className={`p-1.5 sm:p-2 rounded-full transition-all hover:scale-110 active:scale-95 shadow-sm ${
                  isSaved
                    ? "bg-amber-50 text-amber-500 dark:bg-amber-500/20 dark:text-amber-400"
                    : "bg-white/90 text-zinc-600 dark:bg-black/60 dark:text-zinc-300 hover:bg-white dark:hover:bg-black/80"
                }`}
              >
                {isSaved ? <BookmarkSolidIcon className="h-3.5 w-3.5" /> : <BookmarkIcon className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                aria-label="Like listing"
                onClick={(e) => { e.stopPropagation(); toggleLike?.(product.id); }}
                className={`p-1.5 sm:p-2 rounded-full transition-all hover:scale-110 active:scale-95 shadow-sm ${
                  likedItems?.[product.id]
                    ? "bg-red-50 text-[#E63946] dark:bg-red-500/20 dark:text-red-400"
                    : "bg-white/90 text-zinc-600 dark:bg-black/60 dark:text-zinc-300 hover:bg-white dark:hover:bg-black/80"
                }`}
              >
                <HeartIcon className="h-3.5 w-3.5" />
              </button>
            </div>

            {resolvedMedia.hasVideo && (
              <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1 bg-black/80 text-white text-[9px] font-black px-2 py-0.5 rounded-full shadow border border-white/10 uppercase pointer-events-none">
                <VideoCameraIcon className="w-3 h-3 text-rose-400" />
                <span>Reel</span>
              </div>
            )}
          </div>

          {/* --- PRODUCT INFO --- */}
          <div className="p-3 sm:p-4 flex flex-col flex-grow justify-between gap-2.5">
            <div className="space-y-1.5">
              <div className="flex justify-between items-start gap-1">
                <h3 className="text-xs sm:text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-100 line-clamp-2 leading-tight">
                  {displayTitle}
                </h3>
                {itemType === "ECOMMERCE" && (
                  <div className="flex items-center gap-0.5 bg-rose-50 dark:bg-rose-500/10 px-1.5 py-0.5 rounded shrink-0">
                    <BoltIcon className="w-2.5 h-2.5 text-[#E63946]" />
                    <span className="text-[8px] font-black text-[#E63946] uppercase">New</span>
                  </div>
                )}
              </div>

              {renderQuickStats()}

              {product.company && (
                <div className="flex items-center gap-1.5 text-[10px] sm:text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  <span className="shrink-0">By</span>
                  <span
                    onClick={(e) => {
                      if (product.company?.slug) {
                        e.stopPropagation();
                        router.push(`/site/${product.company.slug}`);
                      }
                    }}
                    onMouseEnter={() => {
                      if (product.company?.slug) {
                        router.prefetch(`/site/${product.company.slug}`);
                      }
                    }}
                    className="text-zinc-900 dark:text-zinc-200 font-bold hover:underline truncate cursor-pointer"
                  >
                    {product.company.name || "Verified Store"}
                  </span>
                </div>
              )}
            </div>

            {/* --- BOTTOM ACTIONS & PRICE --- */}
            <div className="mt-auto pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col">
                  <span className="text-[9px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Price</span>
                  <span className="text-sm sm:text-base font-black text-zinc-900 dark:text-white leading-tight">
                    <span className="text-[9px] mr-0.5 font-bold text-zinc-400">KES</span>
                    {resolved.pricing.finalUnitPrice.toLocaleString()}
                    {resolved.pricing.hasDiscount && (
                      <span className="text-[10px] ml-1.5 line-through text-zinc-400 font-medium">
                        {resolved.pricing.regularUnitPrice.toLocaleString()}
                      </span>
                    )}
                  </span>
                </div>

                {viewCountDisplay && (
                  <div
                    className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800/80 px-2 py-0.5 rounded-full border border-zinc-200/60 dark:border-zinc-700/60 shrink-0"
                    title={`${viewCountDisplay} views`}
                  >
                    <span className="text-[11px]">👁️</span>
                    <span>{viewCountDisplay}</span>
                  </div>
                )}
              </div>

              {/* Action Buttons Grid - Optimized for Mobile & Desktop Screen Fits */}
              <div className="grid grid-cols-2 gap-1.5">
                {canAddToCart ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsQuickBuyOpen(true);
                    }}
                    className="h-8 sm:h-9 px-2 bg-amber-500 hover:bg-amber-400 text-black flex items-center justify-center gap-1 rounded-xl font-black text-[10px] uppercase tracking-wider transition-transform active:scale-95 shadow-sm"
                    title="1-Tap Quick Buy"
                  >
                    <BoltIcon className="w-3 h-3 text-black shrink-0" />
                    <span className="truncate">Quick Buy</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push(getListingPublicUrl(product));
                    }}
                    className="h-8 sm:h-9 px-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 flex items-center justify-center gap-1 rounded-xl font-bold text-[10px] uppercase tracking-wider transition-transform active:scale-95 shadow-sm"
                  >
                    <span className="truncate">Details</span>
                  </button>
                )}

                {canAddToCart && quantity > 0 && !hasOptions ? (
                  <div
                    className="flex items-center justify-between bg-zinc-900 dark:bg-zinc-100 rounded-xl px-1 shadow-sm h-8 sm:h-9"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button onClick={() => matchingCartItem && decreaseQuantity(matchingCartItem as any)} className="p-1 text-white dark:text-zinc-900 hover:bg-white/20 rounded-lg">
                      {quantity === 1 ? <TrashIcon className="w-3 h-3 text-red-400" /> : <MinusIcon className="w-3 h-3" />}
                    </button>
                    <span className="text-white dark:text-zinc-900 font-black text-xs">{quantity}</span>
                    <button onClick={() => { const p = buildCartPayload(1); if (p) addToCart(p as any); }} className="p-1 text-white dark:text-zinc-900 hover:bg-white/20 rounded-lg">
                      <PlusIcon className="w-3 h-3 text-emerald-400" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={handleActionClick}
                    className={`h-8 sm:h-9 px-2.5 flex items-center justify-center gap-1 rounded-xl font-bold text-[10px] uppercase tracking-wider transition-transform active:scale-95 shadow-sm truncate ${
                      canAddToCart
                        ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                        : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800'
                    }`}
                  >
                    {actionConfig.icon}
                    <span className="truncate">{actionConfig.text}</span>
                  </button>
                )}
              </div>

              {/* WhatsApp Quick Inquire Button */}
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.stopPropagation();
                  trackWhatsAppClick({
                    marketplaceListingId: product.id,
                    productId: product.productId,
                    companyId: product.companyId,
                  });
                }}
                className="w-full bg-[#25D366]/10 dark:bg-[#25D366]/20 text-[#1da851] dark:text-[#25D366] hover:bg-[#25D366] hover:text-white py-1.5 rounded-xl flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors duration-200"
              >
                <WhatsAppIcon className="w-3.5 h-3.5" />
                <span>Quick Inquire</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Options Selection Modal */}
      {mounted && typeof document !== "undefined" && isModalOpen && canAddToCart && createPortal(
        <AnimatePresence>
          <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="fixed inset-0 bg-zinc-900/60 dark:bg-black/70 backdrop-blur-sm"
            />

            <motion.div
              initial={{ scale: 0.95, y: 15, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 15, opacity: 0 }}
              className="relative bg-white dark:bg-zinc-900 w-full max-w-md p-6 rounded-3xl shadow-2xl border border-zinc-200 dark:border-zinc-800 z-10 space-y-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-lg font-black text-zinc-900 dark:text-zinc-100 tracking-tight">Configure Item</h4>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">Specify preferences below to continue.</p>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              {formError && (
                <div className="text-sm bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/20 px-4 py-3 rounded-xl font-medium">
                  {formError}
                </div>
              )}

              <ProductVariantSelector
                resolved={resolved}
                onSelect={(cat, val) => {
                  selectAttribute(cat, val);
                  setFormError('');
                }}
                accentColor="#E63946"
              />

              <div className="flex items-baseline justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <span className="text-xs font-bold uppercase text-zinc-400">Selected Price</span>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-black text-zinc-900 dark:text-white">
                    KES {resolved.pricing.finalUnitPrice.toLocaleString()}
                  </span>
                  {resolved.pricing.hasDiscount && (
                    <span className="text-xs line-through text-zinc-400">
                      KES {resolved.pricing.regularUnitPrice.toLocaleString()}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={handleConfirmOptions}
                  disabled={!resolved.isValidSelection}
                  className="w-full bg-[#E63946] hover:bg-[#d62d3a] text-white py-3.5 rounded-xl font-bold text-sm uppercase tracking-wider transition-colors shadow-lg shadow-[#E63946]/20 disabled:opacity-45"
                >
                  Confirm Configuration (KES {resolved.pricing.finalUnitPrice.toLocaleString()})
                </button>
              </div>
            </motion.div>
          </div>
        </AnimatePresence>,
        document.body
      )}

      <UniversalQuickBuyDrawer
        isOpen={isQuickBuyOpen}
        product={product}
        storeId={product?.companyId || product?.company?.id}
        isMarketplace={true}
        initialOptions={resolved.selectedAttributes}
        source="ghuba_card"
        onClose={() => setIsQuickBuyOpen(false)}
      />

      {/* Card-level Booking / Inspection / Tour Modal */}
      {mounted && typeof document !== "undefined" && isBookingModalOpen && !canAddToCart && createPortal(
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setIsBookingModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-zinc-900 w-full max-w-md p-6 rounded-3xl shadow-2xl border border-zinc-200 dark:border-zinc-800 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-lg font-black text-zinc-900 dark:text-white">
                  {itemType === "PROPERTY" ? "Schedule a Tour" : itemType === "AUTO" ? "Book Inspection" : "Book Service"}
                </h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">{displayTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsBookingModalOpen(false)}
                className="p-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!bookingName.trim() || !bookingPhone.trim() || isSubmittingBooking) return;
                setIsSubmittingBooking(true);
                try {
                  const preferredDate = bookingDate || new Date().toISOString().split("T")[0];
                  const isService = itemType === "SERVICE";
                  const endpoint = isService ? "/api/services/bookings" : "/api/admin/showings";
                  const payload = isService
                    ? {
                        companyId: product.companyId || product.company?.id,
                        marketplaceListingId: product.id,
                        customerName: bookingName.trim(),
                        customerPhone: bookingPhone.trim(),
                        customerEmail: `${bookingPhone.replace(/\D/g, "") || "guest"}@ghuba.shop`,
                        bookingDate: preferredDate,
                        startTime: "09:00",
                        durationMinutes: Number(product.duration) || 60,
                        basePrice: Number(product.finalPrice || product.sellingPrice || product.price || 0),
                        totalAmount: Number(product.finalPrice || product.sellingPrice || product.price || 0),
                        channel: "GHUBA",
                        notes: bookingNotes.trim(),
                        idempotencyKey: `ghuba-card-${product.id}-${bookingPhone.replace(/\D/g, "")}-${preferredDate}`,
                      }
                    : {
                        companyId: product.companyId || product.company?.id,
                        propertyId: product.id,
                        propertyName: displayTitle,
                        clientName: bookingName.trim(),
                        clientPhone: bookingPhone.trim(),
                        clientEmail: `${bookingPhone.replace(/\D/g, "") || "guest"}@ghuba.shop`,
                        dateTime: new Date(`${preferredDate}T09:00`).toISOString(),
                        notes: `Phone: ${bookingPhone.trim()}\nNotes: ${bookingNotes.trim()}`,
                      };
                  const res = await fetch(endpoint, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                  });
                  const json = await res.json().catch(() => ({}));
                  if (!res.ok || json?.success === false) {
                    throw new Error(json?.error || json?.message || "Failed to submit booking.");
                  }
                  toast.success("Booking submitted! The provider will contact you shortly.");
                  setIsBookingModalOpen(false);
                  setBookingNotes("");
                } catch (err: any) {
                  toast.error(err?.message || "Failed to submit booking.");
                } finally {
                  setIsSubmittingBooking(false);
                }
              }}
            >
              <input
                required
                type="text"
                placeholder="Your Full Name"
                value={bookingName}
                onChange={(e) => setBookingName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500"
              />
              <input
                required
                type="tel"
                placeholder="Phone (e.g. 0712345678)"
                value={bookingPhone}
                onChange={(e) => setBookingPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500"
              />
              <input
                type="date"
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500"
              />
              <textarea
                rows={2}
                placeholder="Notes or preferred time (optional)"
                value={bookingNotes}
                onChange={(e) => setBookingNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500 resize-none"
              />
              <button
                type="submit"
                disabled={isSubmittingBooking}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs uppercase tracking-wider disabled:opacity-50"
              >
                {isSubmittingBooking ? "Submitting..." : "Confirm Booking"}
              </button>
            </form>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

const GhubaProductCard = React.memo(GhubaProductCardComponent, (prevProps, nextProps) => {
  return (
    prevProps.product?.id === nextProps.product?.id &&
    prevProps.product?.updatedAt === nextProps.product?.updatedAt &&
    prevProps.product?.finalPrice === nextProps.product?.finalPrice &&
    prevProps.product?.sellingPrice === nextProps.product?.sellingPrice &&
    prevProps.product?.isSaved === nextProps.product?.isSaved &&
    prevProps.priority === nextProps.priority &&
    Boolean(prevProps.likedItems?.[prevProps.product?.id]) === Boolean(nextProps.likedItems?.[nextProps.product?.id])
  );
});

export default GhubaProductCard;