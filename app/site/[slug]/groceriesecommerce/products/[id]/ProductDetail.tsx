/* eslint-disable react-hooks/rules-of-hooks */
'use client';

import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  PlusIcon, 
  MinusIcon, 
  ShoppingBagIcon,
  CheckBadgeIcon,
  ClockIcon,
  MapPinIcon,
  BoltIcon
} from '@heroicons/react/24/solid';
import { SparklesIcon } from '@heroicons/react/24/outline';
import { useStateContext } from '@/contexts/ContextProvider';
import { MarketListingForm } from '@/types/typings';

import ProductCard from '@/components/site/layouts/EcommerceGroceriesLayout/body/components/ProductCard';
import WhatsAppInquiry from '@/components/site/layouts/EcommerceLayout/body/components/WhatsAppInquiry';
import UniversalQuickBuyDrawer from '@/components/site/shared/UniversalQuickBuyDrawer';
import { useProductVariantEngine } from '@/hooks/useProductVariantEngine';
import { ProductVariantSelector } from '@/components/site/shared/ProductVariantSelector';
import { formatSelectedVariantLabel } from '@/lib/products/variant-engine';

const loader = ({ src, width, quality }: { src: string; width: number; quality?: number }) =>
  `${src}?w=${width}&q=${quality || 75}`;

export function ProductDetail({ product, related }: { product: MarketListingForm; related: MarketListingForm[] }) {
  const { addToCart, decreaseQuantity, cart } = useStateContext();
  const [mainIndex, setMainIndex] = useState(0);
  const [showQuickBuy, setShowQuickBuy] = useState(false);

  const {
    resolved,
    selectAttribute,
    matchingCartItem,
    activeCartQuantity: currentVariantQuantity,
    allProductLinesInCart: stagedProductVariants,
    buildCartPayload,
  } = useProductVariantEngine(product, { cart });

  useEffect(() => {
    if (resolved.media.imageIndex !== null && resolved.media.imageIndex >= 0) {
      setMainIndex(resolved.media.imageIndex);
    }
  }, [resolved.variantId, resolved.media.imageIndex]);

  const currentImages = product.images?.length ? product.images : ['https://images.unsplash.com/photo-1503602642458-232111445657?auto=format&fit=crop&w=800&q=80'];
  const currentImage =
    (currentImages[mainIndex] as any)?.url ||
    currentImages[mainIndex] ||
    resolved.media.imageUrl ||
    'https://images.unsplash.com/photo-1503602642458-232111445657?auto=format&fit=crop&w=800&q=80';

  const variantTotalPrice = resolved.pricing.finalUnitPrice;
  const regularUnitPrice = resolved.pricing.regularUnitPrice;

  const handleAddVariant = () => {
    if (!resolved.isValidSelection || !resolved.isAvailable) return;
    const payload = buildCartPayload(1);
    if (payload) addToCart(payload as any);
  };

  const handleSubtractVariant = () => {
    if (matchingCartItem) decreaseQuantity(matchingCartItem as any);
  };

  return (
    <div className="min-h-screen bg-[#FCFDFB] dark:bg-[#0A0C0B] text-slate-900 dark:text-slate-100 font-sans">
      <Head>
        <title>{product.name} | Groceries Duka Fresh</title>
      </Head>

      <main className="max-w-7xl mx-auto px-4 pt-24 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          
          {/* LEFT: FRESHNESS DISPLAY */}
          <div className="lg:col-span-6 xl:col-span-7">
            <div className="relative group aspect-square bg-white dark:bg-zinc-900 rounded-[3rem] overflow-hidden border border-emerald-100 dark:border-emerald-900/30 shadow-2xl shadow-emerald-500/5">
              {/* Natural Sunlight Glow */}
              <div className="absolute -top-24 -left-24 w-96 h-96 bg-emerald-400/10 blur-[100px] rounded-full" />
              <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-amber-400/10 blur-[100px] rounded-full" />
              
              <AnimatePresence mode="wait">
                <motion.div
                  key={mainIndex}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.05 }}
                  transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
                  className="relative w-full h-full flex items-center justify-center p-8 md:p-16"
                >
                  <Image
                    src={currentImage}
                    alt={product.name}
                    loader={loader}
                    fill
                    className="object-contain drop-shadow-2xl"
                    priority
                  />
                </motion.div>
              </AnimatePresence>

              {/* Minimal Gallery Strip */}
              <div className="absolute bottom-8 left-0 right-0 flex justify-center gap-4 px-4">
                {currentImages.map((img: any, idx: number) => (
                  <button
                    key={idx}
                    onClick={() => setMainIndex(idx)}
                    className={`group relative w-20 h-20 rounded-2xl overflow-hidden transition-all duration-300 ${
                      idx === mainIndex ? 'ring-2 ring-emerald-500 ring-offset-4 dark:ring-offset-zinc-900' : 'opacity-60 hover:opacity-100'
                    }`}
                  >
                    <Image src={img.url || img} alt="grocery thumb" fill className="object-cover group-hover:scale-110 transition-transform" loader={loader}/>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: MARKET DETAILS */}
          <div className="lg:col-span-6 xl:col-span-5 space-y-8">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 bg-emerald-50/60 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-bold rounded-lg tracking-wide">
                  {product.productCategory?.name || 'Fresh Produce'}
                </span>
                <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
                  <CheckBadgeIcon className="w-4 h-4 text-emerald-500" />
                  Verified Fresh
                </span>
              </div>

              <h1 className="text-4xl md:text-5xl font-serif font-bold text-slate-800 dark:text-white leading-tight">
                {product.name}
              </h1>

              <div className="flex items-center gap-6">
                <div className="flex flex-col">
                  <span className="text-4xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                    KSh {variantTotalPrice.toLocaleString()}
                  </span>
                  {regularUnitPrice > variantTotalPrice && (
                    <span className="text-sm line-through text-slate-400 font-semibold tabular-nums">
                      KSh {regularUnitPrice.toLocaleString()}
                    </span>
                  )}
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Price per Selected Configuration</span>
                </div>
                {regularUnitPrice > variantTotalPrice && (
                  <div className="px-3 py-2 bg-rose-500 text-white rounded-2xl text-sm font-black shadow-lg shadow-rose-500/20">
                    SAVE {Math.round(((regularUnitPrice - variantTotalPrice) / regularUnitPrice) * 100)}%
                  </div>
                )}
              </div>
            </div>

            {/* Info Bento Grid */}
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 bg-white dark:bg-zinc-900 border border-slate-100 dark:border-zinc-800 rounded-3xl">
                <ClockIcon className="w-5 h-5 text-amber-500 mb-2" />
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Shelf Life</p>
                <p className="text-sm font-bold">5-7 Days Fresh</p>
              </div>
              <div className="p-4 bg-white dark:bg-zinc-900 border border-slate-100 dark:border-zinc-800 rounded-3xl">
                <MapPinIcon className="w-5 h-5 text-blue-500 mb-2" />
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Source</p>
                <p className="text-sm font-bold">Local Farms</p>
              </div>
            </div>

            {/* AUTHORITATIVE SHARED VARIANT SELECTOR */}
            <ProductVariantSelector
              resolved={resolved}
              onSelect={selectAttribute}
              accentColor="#059669"
              showMetaBar={true}
            />

            {/* STAGED LISTING MATRIX - COMPONENT VIEW FOR MULTIPLE DISTINCT VARIATIONS */}
            <AnimatePresence>
              {stagedProductVariants.length > 0 && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="p-5 bg-slate-50 dark:bg-zinc-900/40 border border-slate-100 dark:border-zinc-800/80 rounded-[2rem] space-y-3"
                >
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <span>Staged Configurations</span>
                    <span className="text-emerald-600 font-black">{stagedProductVariants.length} Unique Configs</span>
                  </div>
                  <div className="space-y-2 max-h-[150px] overflow-y-auto pr-1">
                    {stagedProductVariants.map((item: any, idx: number) => (
                      <div key={item.cartItemId || idx} className="flex items-center justify-between bg-white dark:bg-zinc-900 p-3 rounded-xl border border-slate-100 dark:border-slate-800/60 text-xs shadow-sm">
                        <div className="flex items-center gap-2">
                          <SparklesIcon className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
                          <span className="font-bold">{formatSelectedVariantLabel(item.selectedOptions) || 'Standard Setup'}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-slate-400 font-bold">Qty: {item.quantity}</span>
                          <div className="flex items-center gap-1">
                            <button 
                              type="button"
                              onClick={() => decreaseQuantity(item)}
                              className="p-1 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 rounded transition-colors"
                            >
                              <MinusIcon className="w-3 h-3 text-slate-500" />
                            </button>
                            <button 
                              type="button"
                              onClick={() => addToCart({ ...item, quantity: 1 })}
                              className="p-1 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 rounded transition-colors"
                            >
                              <PlusIcon className="w-3 h-3 text-slate-500" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="prose prose-slate dark:prose-invert">
              <p className="text-slate-600 dark:text-slate-400 font-medium leading-relaxed">
                {product.description || "Hand-picked and sourced directly from sustainable local farms to ensure peak nutritional value and taste for your kitchen."}
              </p>
            </div>

            {/* ACTION FOOTER */}
            <div className="p-6 bg-emerald-50 dark:bg-zinc-900/80 backdrop-blur-xl rounded-[2.5rem] border border-emerald-100 dark:border-emerald-900/30 space-y-3">
              <button
                type="button"
                disabled={!resolved.isAvailable || !resolved.isValidSelection}
                onClick={() => setShowQuickBuy(true)}
                className="w-full py-3.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-md flex items-center justify-center gap-2 transition-all disabled:opacity-45"
              >
                <BoltIcon className="w-4 h-4" />
                Instant Quick Buy
              </button>
              <div className="flex items-center gap-6">
                {currentVariantQuantity > 0 ? (
                  <div className="flex-1 flex items-center justify-between bg-white dark:bg-zinc-800 p-2 rounded-2xl border border-emerald-200 shadow-sm h-[60px]">
                    <button 
                      type="button"
                      onClick={handleSubtractVariant} 
                      className="p-3 text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors"
                    >
                      <MinusIcon className="w-5 h-5" />
                    </button>
                    <span className="text-lg font-black text-center tracking-wide">
                      {currentVariantQuantity} Selected Variant
                    </span>
                    <button 
                      type="button"
                      onClick={handleAddVariant} 
                      className="p-3 text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors"
                    >
                      <PlusIcon className="w-5 h-5" />
                    </button>
                  </div>
                ) : (
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    disabled={!resolved.isAvailable || !resolved.isValidSelection}
                    onClick={handleAddVariant}
                    className="flex-1 py-5 bg-emerald-600 text-white rounded-3xl font-black text-sm uppercase tracking-[0.2em] shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-3 disabled:opacity-45"
                  >
                    <ShoppingBagIcon className="w-5 h-5" />
                    {resolved.isAvailable ? 'Add Configuration To Basket' : 'Out of Stock'}
                  </motion.button>
                )}
              </div>
              <p className="text-center text-[10px] font-bold text-emerald-600/60 uppercase tracking-widest mt-4">
                Delivered within 2 hours in Nairobi
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* RECENTLY PICKED SECTION */}
      <section className="bg-white dark:bg-[#050505] py-20">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex justify-between items-end mb-12">
            <div>
              <h2 className="text-3xl font-serif font-bold italic">Perfect Pairings</h2>
              <p className="text-slate-500 font-medium">Items usually bought with this</p>
            </div>
            <button className="text-emerald-600 font-bold text-sm underline underline-offset-8">View Market</button>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6">
            {related?.slice(0, 5).map((item) => (
              <motion.div key={item.id} whileHover={{ y: -8 }} className="group">
                <ProductCard product={item} />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <UniversalQuickBuyDrawer
        isOpen={showQuickBuy}
        product={product as any}
        storeId={product.companyId}
        initialOptions={resolved.selectedAttributes}
        source="GROCERIES_PDP"
        onClose={() => setShowQuickBuy(false)}
      />

      <WhatsAppInquiry 
        productName={`${product.name} (${resolved.variantLabel || 'Standard'})`}
        productPrice={variantTotalPrice}
        productUrl={typeof window !== 'undefined' ? window.location.href : ''}
        phoneNumber="254712345678"
      />
    </div>
  );
}