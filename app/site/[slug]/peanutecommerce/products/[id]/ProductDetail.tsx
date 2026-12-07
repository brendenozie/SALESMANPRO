/* eslint-disable react-hooks/rules-of-hooks */
'use client';

import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { StarIcon, PlusIcon, MinusIcon, HeartIcon, BoltIcon } from '@heroicons/react/24/solid';
import { 
  FireIcon, 
  ShieldCheckIcon, 
  GlobeAltIcon, 
  ShoppingBagIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import { useStateContext } from '@/contexts/ContextProvider';
import ProductCard from '@/components/site/layouts/EcommercePeanutsLayout/body/components/ProductCard';
import { MarketListingForm } from '@/types/typings';
import WhatsAppInquiry from '@/components/site/layouts/EcommerceLayout/body/components/WhatsAppInquiry';
import UniversalQuickBuyDrawer from '@/components/site/shared/UniversalQuickBuyDrawer';
import { useProductVariantEngine } from '@/hooks/useProductVariantEngine';
import { ProductVariantSelector } from '@/components/site/shared/ProductVariantSelector';
import { formatSelectedVariantLabel } from '@/lib/products/variant-engine';

const loader = ({ src, width, quality }: { src: string; width: number; quality?: number }) =>
  `${src}?w=${width}&q=${quality || 75}`;

export function ProductDetail({
  product,
  related,
}: {
  product: MarketListingForm;
  related: MarketListingForm[];
}) {
  const { addToCart, decreaseQuantity, cart } = useStateContext();
  const [mainIndex, setMainIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [showQuickBuy, setShowQuickBuy] = useState(false);

  const {
    resolved,
    selectAttribute,
    matchingCartItem,
    activeCartQuantity: currentVariantQuantity,
    allProductLinesInCart: activeProductManifestInCart,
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

  const currentTotalPrice = resolved.pricing.finalUnitPrice;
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
    <div className="min-h-screen bg-[#FDF8F3] text-stone-900 selection:bg-orange-200 mt-32">
      <Head>
        <title>{product.name} | Peanut Duka Premium</title>
      </Head>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-start">
          
          {/* GALLERY: EARTHENWARE STYLE */}
          <div className="lg:sticky lg:top-10">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="group relative aspect-[5/6] rounded-[3rem] overflow-hidden bg-white shadow-[20px_20px_60px_#e5e0da,-20px_-20px_60px_#ffffff] border border-stone-100"
            >
              <Image
                src={currentImage}
                alt={product.name}
                loader={loader}
                fill
                className="object-cover transition-transform duration-700 group-hover:scale-110"
                onClick={() => setIsLightboxOpen(true)}
              />
              
              <div className="absolute bottom-6 right-6 flex flex-col gap-2">
                {currentImages.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setMainIndex(idx)}
                    className={`h-1.5 transition-all rounded-full ${idx === mainIndex ? 'w-8 bg-orange-600' : 'w-2 bg-stone-300'}`}
                  />
                ))}
              </div>

              <div className="absolute top-8 left-8">
                <div className="bg-orange-600 text-white px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-[0.2em] shadow-lg flex items-center gap-2">
                  <FireIcon className="h-4 w-4" /> Freshly Roasted
                </div>
              </div>
            </motion.div>

            {/* Nut Origin Preview */}
            <div className="mt-8 grid grid-cols-3 gap-4">
              {currentImages.slice(0, 3).map((img, idx) => (
                <div 
                  key={idx} 
                  onClick={() => setMainIndex(idx)}
                  className={`cursor-pointer relative aspect-square rounded-2xl overflow-hidden border-2 transition-all ${idx === mainIndex ? 'border-orange-600 scale-95' : 'border-transparent opacity-70'}`}
                >
                  <Image src={img.url || (img as any)} alt="detail" fill className="object-cover" loader={loader} />
                </div>
              ))}
            </div>
          </div>

          {/* CONTENT: THE ROASTERY DETAILS */}
          <div className="flex flex-col h-full pt-4 space-y-8">
            <div>
              <nav className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-4">
                <span>Shop</span> <span className="text-orange-300">/</span>
                <span>{product.productCategory?.name || 'Hand-Picked Nuts'}</span>
              </nav>

              <h1 className="text-5xl lg:text-6xl font-black text-stone-900 leading-[0.9] tracking-tighter mb-4">
                {product.name}
              </h1>

              <div className="flex items-center gap-6">
                <div className="flex items-center gap-1 bg-white px-3 py-1 rounded-full shadow-sm border border-stone-100">
                  <StarIcon className="h-4 w-4 text-orange-500" />
                  <span className="font-bold text-sm">4.8</span>
                </div>
                <span className="text-stone-400 text-sm font-semibold uppercase tracking-wider underline decoration-orange-200 decoration-2 underline-offset-4 cursor-pointer">
                  84 Verified Reviews
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <span className="text-4xl font-black text-stone-900 tabular-nums">KSh {currentTotalPrice.toLocaleString()}</span>
              {regularUnitPrice > currentTotalPrice && (
                <>
                  <span className="text-lg line-through text-stone-400 tabular-nums">KSh {regularUnitPrice.toLocaleString()}</span>
                  <span className="bg-red-50 text-red-600 px-3 py-1 rounded-lg text-sm font-bold">
                    SAVE {Math.round(((regularUnitPrice - currentTotalPrice) / regularUnitPrice) * 100)}%
                  </span>
                </>
              )}
            </div>

            {/* Nut Specs Grid */}
            <div className="grid grid-cols-2 gap-px bg-stone-200 border border-stone-200 rounded-3xl overflow-hidden">
              <div className="bg-white p-6 flex flex-col gap-1">
                <SparklesIcon className="h-5 w-5 text-orange-600" />
                <span className="text-[10px] font-black uppercase text-stone-400 pt-2">Selection Profile</span>
                <span className="font-bold text-stone-800 truncate">{resolved.variantLabel || 'Standard'}</span>
              </div>
              <div className="bg-white p-6 flex flex-col gap-1">
                <GlobeAltIcon className="h-5 w-5 text-orange-600" />
                <span className="text-[10px] font-black uppercase text-stone-400 pt-2">Origin</span>
                <span className="font-bold text-stone-800">{product.brand || 'Western Kenya'}</span>
              </div>
            </div>

            <p className="text-lg text-stone-600 leading-relaxed font-medium">
              {product.description || "Slow-roasted in small batches to unlock the natural oils and peak nuttiness. Perfectly salted, protein-packed, and guaranteed to satisfy your crunch cravings."}
            </p>

            {/* AUTHORITATIVE SHARED VARIANT SELECTOR */}
            <ProductVariantSelector
              resolved={resolved}
              onSelect={selectAttribute}
              accentColor="#EA580C"
              showMetaBar={true}
            />

            {/* --- STAGED MANIFEST: LIVE ORDER BASKET MIX OVERVIEW --- */}
            <AnimatePresence>
              {activeProductManifestInCart.length > 0 && (
                <motion.div 
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 12 }}
                  className="bg-stone-900 text-stone-100 p-6 rounded-[2.5rem] shadow-xl space-y-3"
                >
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-stone-400">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                      Active Selection Build Summary
                    </span>
                    <span className="text-orange-400 font-black">{activeProductManifestInCart.length} Unique Variant Tiers</span>
                  </div>
                  
                  <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
                    {activeProductManifestInCart.map((item: any, itemIdx: number) => (
                      <div key={item.cartItemId || itemIdx} className="flex items-center justify-between bg-stone-800/80 p-3.5 rounded-xl border border-stone-800 text-xs">
                        <div className="flex flex-col">
                          <span className="font-bold text-stone-200">{formatSelectedVariantLabel(item.selectedOptions) || 'Default Variant'}</span>
                          <span className="text-[9px] font-bold text-orange-400 uppercase tracking-tight">KSh {(item.finalPrice || item.sellingPrice || 0).toLocaleString()} each</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-stone-400 font-bold text-[10px]">Qty: {item.quantity}</span>
                          <div className="flex items-center gap-1 bg-stone-950 p-1 rounded-xl border border-stone-700">
                            <button 
                              type="button"
                              onClick={() => decreaseQuantity(item)}
                              className="p-1 text-stone-400 hover:text-white hover:bg-stone-800 rounded-lg transition-colors"
                            >
                              <MinusIcon className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              type="button"
                              onClick={() => addToCart({ ...item, quantity: 1 })}
                              className="p-1 text-stone-400 hover:text-white hover:bg-stone-800 rounded-lg transition-colors"
                            >
                              <PlusIcon className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* ACTION AREA */}
            <div className="space-y-6">
              <button
                type="button"
                disabled={!resolved.isAvailable || !resolved.isValidSelection}
                onClick={() => setShowQuickBuy(true)}
                className="w-full h-12 bg-orange-600 hover:bg-orange-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all disabled:opacity-45"
              >
                <BoltIcon className="h-4 w-4" />
                Instant Quick Buy
              </button>
              <div className="flex gap-4">
                {currentVariantQuantity > 0 ? (
                  <div className="flex items-center justify-between flex-1 bg-stone-900 text-white rounded-[2rem] p-2 shadow-xl">
                    <button 
                      type="button"
                      onClick={handleSubtractVariant} 
                      className="w-16 h-16 flex items-center justify-center hover:bg-stone-800 rounded-full transition-colors"
                    >
                      <MinusIcon className="h-5 w-5" />
                    </button>
                    <div className="text-center">
                      <span className="font-black text-2xl block leading-none">{currentVariantQuantity}</span>
                      <span className="text-[8px] font-black uppercase text-orange-400 tracking-widest mt-1 block">Active Batch Tier Packs</span>
                    </div>
                    <button 
                      type="button"
                      onClick={handleAddVariant} 
                      className="w-16 h-16 flex items-center justify-center hover:bg-stone-800 rounded-full transition-colors"
                    >
                      <PlusIcon className="h-5 w-5" />
                    </button>
                  </div>
                ) : (
                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    type="button"
                    disabled={!resolved.isAvailable || !resolved.isValidSelection}
                    onClick={handleAddVariant}
                    className="flex-1 h-20 bg-stone-900 text-white rounded-[2rem] font-black text-xl shadow-2xl flex items-center justify-center gap-4 group disabled:opacity-45"
                  >
                    <ShoppingBagIcon className="h-6 w-6 text-orange-500 group-hover:rotate-12 transition-transform" />
                    {resolved.isAvailable ? 'Add Selected Variant To Batch' : 'Out of Stock'}
                  </motion.button>
                )}

                <button type="button" className="w-20 h-20 rounded-[2rem] border-2 border-stone-200 flex items-center justify-center text-stone-300 hover:text-orange-600 hover:border-orange-100 transition-all bg-white flex-shrink-0">
                  <HeartIcon className="h-8 w-8" />
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs font-bold text-stone-400 bg-stone-100/50 p-4 rounded-2xl border border-dashed border-stone-200">
                <ShieldCheckIcon className="h-5 w-5 text-stone-400" />
                <span>PACKED IN A PEANUT-ONLY FACILITY • NO ADDED PRESERVATIVES</span>
              </div>
            </div>
          </div>
        </div>

        {/* RELATED ROASTS */}
        <div className="mt-32">
          <div className="h-px bg-stone-200 w-full mb-16" />
          <h3 className="text-3xl font-black text-stone-900 mb-10">You might also crave...</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
            {related.slice(0, 4).map(r => (
              <ProductCard key={r.id} product={r as any} />
            ))}
          </div>
        </div>
      </div>
      
      <UniversalQuickBuyDrawer
        isOpen={showQuickBuy}
        product={product as any}
        storeId={product.companyId}
        initialOptions={resolved.selectedAttributes}
        source="PEANUT_PDP"
        onClose={() => setShowQuickBuy(false)}
      />

      <WhatsAppInquiry 
        productName={`${product.name} (${resolved.variantLabel || 'Standard'})`}
        productPrice={currentTotalPrice}
        productUrl={typeof window !== 'undefined' ? window.location.href : ''}
        phoneNumber="254712345678"
      />
    </div>
  );
}