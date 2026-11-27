'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getTenantProductPublicUrl } from '@/lib/ghuba-slug';
import { motion, AnimatePresence } from 'framer-motion';
import { MarketListingForm, VariantOptionItem } from '@/types/typings';
import { useStateContext } from '@/contexts/ContextProvider';
import { useStoreContext } from '@/contexts/StoreContext';
import Link from 'next/link';
import Image from 'next/image';
import QuickViewModal from '../QuickViewModal';
import UniversalQuickBuyDrawer from '@/components/site/shared/UniversalQuickBuyDrawer';
import { resolveProductMedia } from '@/lib/product-media-resolver';
import {
  ShoppingBagIcon,
  HeartIcon,
  PlusIcon,
  MinusIcon,
  EyeIcon,
  XMarkIcon,
  CheckIcon,
} from '@heroicons/react/24/outline';
import {
  HeartIcon as HeartSolidIcon,
  VideoCameraIcon,
  BoltIcon,
} from '@heroicons/react/24/solid';

const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.763.46 3.484 1.335 5.002L2 22l5.164-1.355a9.923 9.923 0 0 0 4.867 1.242h.004c5.515 0 9.965-4.452 9.965-9.968 0-2.664-1.038-5.168-2.922-7.052A9.908 9.908 0 0 0 12.031 2Zm5.826 14.233c-.244.687-1.416 1.314-1.946 1.399-.52.082-1.163.117-1.87-.108-.431-.137-.984-.32-1.693-.625-2.976-1.285-4.918-4.274-5.068-4.472-.149-.198-1.21-1.61-1.21-3.071 0-1.462.766-2.18 1.038-2.477.272-.297.594-.371.792-.371.198 0 .396.002.57.01.183.009.428-.069.67.511.248.595.844 2.055.918 2.204.074.149.124.322.025.52-.099.198-.149.322-.297.496-.149.174-.312.388-.446.52-.149.149-.304.31-.131.607.174.297.772 1.273 1.657 2.062 1.138 1.015 2.098 1.33 2.395 1.479.297.149.471.124.644-.074.174-.198.743-.867.941-1.165.198-.297.396-.248.669-.149.272.099 1.732.817 2.029.966.297.149.496.223.57.347.074.124.074.719-.17 1.406Z" />
  </svg>
);

interface ProductCardProps {
  product: MarketListingForm;
  /** Optional interval (ms) for automatic sequential photo cycling */
  cycleIntervalMs?: number;
}

const ProductCard: React.FC<ProductCardProps> = React.memo(
  ({ product, cycleIntervalMs = 2600 }) => {
    const {
      id,
      name,
      images = [],
      brand,
      sellingPrice,
      finalPrice,
      isNewArrival,
      isDiscounted,
    } = product;

    const cardRef = useRef<HTMLElement | null>(null);
    const [isInView, setIsInView] = useState(false);
    const [isUserInteracting, setIsUserInteracting] = useState(false);
    const [isQuickBuyOpen, setIsQuickBuyOpen] = useState(false);
    const [isQuickViewOpen, setIsQuickViewOpen] = useState(false);
    const [isWishlisted, setIsWishlisted] = useState(false);
    const [activeSlide, setActiveSlide] = useState(0);
    const [isSizeDrawerOpen, setIsSizeDrawerOpen] = useState(false);
    const [justAdded, setJustAdded] = useState(false);

    const { addToCart, decreaseQuantity, cart } = useStateContext();
    const { storeFormData } = useStoreContext();

    const primaryColor = storeFormData?.themeSettings?.primaryColor || '#18181b';
    const productUrl = useMemo(
      () => getTenantProductPublicUrl('/fashionecommerce/products', { id, name: name || '' }),
      [id, name]
    );

    // Deduplicated list of product images
    const slides = useMemo(() => {
      const resolved = resolveProductMedia(product);
      const urls: string[] = [];
      const main = resolved.thumbnailUrl || resolved.primaryImageUrl;
      if (main) urls.push(main);

      if (Array.isArray(images)) {
        images.forEach((img) => {
          const u = typeof img === 'string' ? img : (img as any)?.url;
          if (u && !urls.includes(u)) urls.push(u);
        });
      }
      return urls.slice(0, 5);
    }, [product, images]);

    // Observe visibility so off-screen cards don't waste timers or CPU
    useEffect(() => {
      const node = cardRef.current;
      if (!node || typeof IntersectionObserver === 'undefined') {
        setIsInView(true);
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          setIsInView(Boolean(entry?.isIntersecting));
        },
        { rootMargin: '80px 0px', threshold: 0.25 }
      );

      observer.observe(node);
      return () => observer.disconnect();
    }, []);

    // Sequential auto-advance while visible and idle
    useEffect(() => {
      if (
        slides.length <= 1 ||
        !isInView ||
        isUserInteracting ||
        isQuickViewOpen ||
        isQuickBuyOpen ||
        isSizeDrawerOpen
      ) {
        return;
      }

      const timer = window.setInterval(() => {
        setActiveSlide((prev) => (prev + 1) % slides.length);
      }, cycleIntervalMs);

      return () => window.clearInterval(timer);
    }, [
      slides.length,
      isInView,
      isUserInteracting,
      isQuickViewOpen,
      isQuickBuyOpen,
      isSizeDrawerOpen,
      cycleIntervalMs,
    ]);

    // Preload next slide in background for smooth swaps
    useEffect(() => {
      if (slides.length <= 1 || !isInView || typeof window === 'undefined') return;
      const nextUrl = slides[(activeSlide + 1) % slides.length];
      if (nextUrl) {
        const preloader = new window.Image();
        preloader.src = nextUrl;
      }
    }, [activeSlide, slides, isInView]);

    // Group variants
    const groupedVariants = useMemo(() => {
      const options = (product.option || []) as VariantOptionItem[];
      return options.reduce((acc, item) => {
        const cat = item.category || 'Option';
        if (!acc[cat]) acc[cat] = [];
        acc[cat].push(item);
        return acc;
      }, {} as Record<string, VariantOptionItem[]>);
    }, [product.option]);

    const variantCategories = Object.keys(groupedVariants);
    const hasVariants = variantCategories.length > 0;
    const isSingleVariantAxis = variantCategories.length === 1;
    const primaryVariantCategory = variantCategories[0] || '';
    const primaryVariantOptions = primaryVariantCategory
      ? groupedVariants[primaryVariantCategory]
      : [];

    const totalQuantityInCart = useMemo(() => {
      return cart
        .filter((item: any) => item.id === id)
        .reduce((sum: number, item: any) => sum + (item.quantity || 0), 0);
    }, [cart, id]);

    const effectivePrice = finalPrice ?? sellingPrice ?? 0;
    const discount =
      sellingPrice && finalPrice != null && sellingPrice > finalPrice
        ? Math.round(((sellingPrice - finalPrice) / sellingPrice) * 100)
        : null;

    const whatsappNumber = `${storeFormData?.contactPhone || '254732771353'}`.replace(/\D/g, '');
    const whatsappMessage = encodeURIComponent(
      `Hi! I'm interested in "${name}"${brand ? ` by ${brand}` : ''} priced at KES ${effectivePrice.toLocaleString()}. Is it in stock?`
    );
    const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${whatsappMessage}`;

    const flashAdded = () => {
      setJustAdded(true);
      window.setTimeout(() => setJustAdded(false), 1200);
    };

    const handlePointerMove = (e: React.MouseEvent<HTMLElement>) => {
      if (slides.length <= 1) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width));
      const targetIdx = Math.floor(ratio * slides.length);
      if (targetIdx !== activeSlide) setActiveSlide(targetIdx);
    };

    const handlePrimaryAdd = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (!hasVariants) {
        addToCart({
          ...product,
          finalPrice: effectivePrice,
          sellingPrice,
          selectedOptions: {},
        });
        flashAdded();
        return;
      }

      if (isSingleVariantAxis) {
        setIsSizeDrawerOpen(true);
      } else {
        setIsQuickViewOpen(true);
      }
    };

    const handleSelectInlineVariant = (e: React.MouseEvent, optionValue: string) => {
      e.preventDefault();
      e.stopPropagation();

      addToCart({
        ...product,
        finalPrice: effectivePrice,
        sellingPrice,
        selectedOptions: { [primaryVariantCategory]: optionValue },
      });
      setIsSizeDrawerOpen(false);
      flashAdded();
    };

    return (
      <>
        <article
          ref={cardRef}
          onMouseEnter={() => setIsUserInteracting(true)}
          onMouseMove={handlePointerMove}
          onMouseLeave={() => {
            setIsUserInteracting(false);
            setIsSizeDrawerOpen(false);
          }}
          className="group relative aspect-[3/4] w-full rounded-[1.75rem] overflow-hidden bg-zinc-900 select-none shadow-md hover:shadow-2xl transition-shadow duration-500"
        >
          {/* --- FULL-BLEED RUNWAY IMAGE --- */}
          <Link href={productUrl} className="block w-full h-full relative">
            <Image
              src={slides[activeSlide] || slides[0] || ''}
              alt={name}
              fill
              loading="lazy"
              decoding="async"
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-cover object-center transition-all duration-700 ease-out group-hover:scale-[1.03]"
            />

            <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/50 via-black/15 to-transparent pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/85 via-black/35 to-transparent pointer-events-none" />
          </Link>

          {/* --- STORY-STYLE FILMSTRIP PROGRESS BARS --- */}
          {slides.length > 1 && (
            <div className="absolute top-2.5 inset-x-3.5 z-20 flex items-center gap-1">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`View photo ${idx + 1}`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsUserInteracting(true);
                    setActiveSlide(idx);
                  }}
                  className="h-1 flex-1 rounded-full overflow-hidden bg-white/30 backdrop-blur-sm transition-all"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      idx === activeSlide ? 'w-full bg-white' : 'w-0 bg-white'
                    }`}
                  />
                </button>
              ))}
            </div>
          )}

          {/* --- TOP FLOATING HEADER --- */}
          <div className="absolute top-5 inset-x-3.5 z-20 flex items-start justify-between gap-2 pointer-events-none">
            <div className="flex flex-wrap items-center gap-1.5">
              {isNewArrival && (
                <span className="px-2.5 py-1 rounded-full bg-white text-zinc-950 text-[9px] font-black uppercase tracking-[0.2em] shadow-sm">
                  New
                </span>
              )}
              {isDiscounted && discount && (
                <span
                  className="px-2.5 py-1 rounded-full text-white text-[9px] font-black uppercase tracking-[0.15em] shadow-sm"
                  style={{ backgroundColor: primaryColor }}
                >
                  -{discount}%
                </span>
              )}
              {resolveProductMedia(product).hasVideo && (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-[9px] font-bold uppercase tracking-wider border border-white/15">
                  <VideoCameraIcon className="w-3 h-3 text-emerald-400" />
                  Video
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsWishlisted((prev) => !prev);
                }}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/75 backdrop-blur-md border border-white/15 flex items-center justify-center text-white transition active:scale-90"
              >
                {isWishlisted ? (
                  <HeartSolidIcon className="w-4 h-4 text-rose-400" />
                ) : (
                  <HeartIcon className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsQuickViewOpen(true)}
                aria-label="Quick view details"
                className="hidden lg:flex w-8 h-8 rounded-full bg-black/45 hover:bg-white hover:text-zinc-950 backdrop-blur-md border border-white/15 items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-all duration-300"
              >
                <EyeIcon className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* --- BOTTOM FLOATING GLASS LOOKBOOK DOCK --- */}
          <div className="absolute inset-x-2.5 bottom-2.5 sm:inset-x-3 sm:bottom-3 z-20 flex flex-col gap-2">
            <AnimatePresence>
              {isSizeDrawerOpen && isSingleVariantAxis && (
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.97 }}
                  transition={{ duration: 0.2 }}
                  className="p-2.5 rounded-2xl bg-zinc-950/90 backdrop-blur-xl border border-white/15 shadow-2xl"
                >
                  <div className="flex items-center justify-between mb-2 px-1">
                    <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-300">
                      Select {primaryVariantCategory}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsSizeDrawerOpen(false);
                      }}
                      className="text-zinc-400 hover:text-white p-0.5"
                      aria-label="Close selector"
                    >
                      <XMarkIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {primaryVariantOptions.map((opt, idx) => {
                      const label = opt.value || opt.name || `Option ${idx + 1}`;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={(e) => handleSelectInlineVariant(e, label)}
                          className="flex-1 min-w-[2.25rem] py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white hover:text-zinc-950 text-white text-[10px] font-bold uppercase tracking-wider transition text-center"
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="p-3 rounded-2xl bg-black/50 backdrop-blur-xl border border-white/15 shadow-2xl transition-colors duration-300 group-hover:bg-black/65">
              <Link href={productUrl} className="block mb-2.5">
                {brand && (
                  <p className="text-[9px] font-bold uppercase tracking-[0.28em] text-white/65 truncate mb-0.5">
                    {brand}
                  </p>
                )}
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-xs sm:text-[13px] font-semibold text-white tracking-wide truncate">
                    {name}
                  </h3>
                  <div className="flex items-baseline gap-1.5 shrink-0">
                    <span className="text-xs sm:text-sm font-extrabold text-white">
                      KES {effectivePrice.toLocaleString()}
                    </span>
                    {isDiscounted && sellingPrice && (
                      <span className="text-[10px] text-white/50 line-through hidden sm:inline">
                        {sellingPrice.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              </Link>

              <div className="flex items-center gap-1.5">
                {!hasVariants && totalQuantityInCart > 0 ? (
                  <div className="flex-1 h-8 sm:h-9 flex items-center justify-between px-2.5 rounded-xl bg-white text-zinc-950">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        decreaseQuantity(id);
                      }}
                      aria-label="Decrease quantity"
                      className="p-0.5 hover:opacity-60"
                    >
                      <MinusIcon className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[10px] font-black uppercase tracking-wider">
                      {totalQuantityInCart} In Bag
                    </span>
                    <button
                      type="button"
                      onClick={handlePrimaryAdd}
                      aria-label="Increase quantity"
                      className="p-0.5 hover:opacity-60"
                    >
                      <PlusIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handlePrimaryAdd}
                    className="flex-1 h-8 sm:h-9 px-2.5 rounded-xl bg-white hover:bg-zinc-100 text-zinc-950 text-[10px] font-extrabold uppercase tracking-[0.14em] flex items-center justify-center gap-1.5 active:scale-[0.97] transition"
                  >
                    {justAdded ? (
                      <>
                        <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Added</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBagIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {totalQuantityInCart > 0
                            ? `Bag (${totalQuantityInCart})`
                            : hasVariants
                            ? 'Select Size'
                            : 'Add'}
                        </span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsQuickBuyOpen(true)}
                  aria-label="Instant Quick Buy"
                  className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[10px] font-black uppercase tracking-wider inline-flex items-center justify-center gap-1 active:scale-[0.97] transition shrink-0"
                >
                  <BoltIcon className="w-3.5 h-3.5" />
                  <span>Buy</span>
                </button>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Inquire on WhatsApp"
                  title="Inquire on WhatsApp"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white flex items-center justify-center shadow-sm active:scale-95 transition shrink-0"
                >
                  <WhatsAppIcon className="w-4 h-4" />
                </a>
              </div>
            </div>
          </div>
        </article>

        <QuickViewModal
          isOpen={isQuickViewOpen}
          onClose={() => setIsQuickViewOpen(false)}
          product={product}
          primaryColor={primaryColor}
        />

        <UniversalQuickBuyDrawer
          isOpen={isQuickBuyOpen}
          product={product}
          storeId={storeFormData?.id || (product as any)?.companyId}
          onClose={() => setIsQuickBuyOpen(false)}
        />
      </>
    );
  }
);

ProductCard.displayName = 'RunwayProductCard';

export default ProductCard;