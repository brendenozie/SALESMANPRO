// app/[slug]/products/[productId]/page.tsx
"use client";

import React, { useState, useMemo, useEffect } from 'react';
import Image from 'next/image';
// import ProductCard from '@/components/shop/ProductCard'; // Assuming ProductCard is the correct component for individual products
import NewsletterSection from '@/components/site/NewsletterSection/NewsletterSection';
import { StarIcon, PlusIcon, MinusIcon, VideoCameraIcon, BoltIcon } from '@heroicons/react/24/solid';
import { motion, AnimatePresence } from 'framer-motion'; // Import motion and AnimatePresence
import { useStateContext } from '@/contexts/ContextProvider';
import { StoreForm, MarketListingForm } from '@/types/typings'; // Import relevant types
import { resolveProductMedia } from '@/lib/product-media-resolver';
import ProductCard from '@/components/site/layouts/EcommerceLayout/body/components/ProductCard';
import WhatsAppInquiry from '@/components/site/layouts/EcommerceLayout/body/components/WhatsAppInquiry';
import UniversalQuickBuyDrawer from '@/components/site/shared/UniversalQuickBuyDrawer';
import { useProductVariantEngine } from '@/hooks/useProductVariantEngine';
import { ProductVariantSelector } from '@/components/site/shared/ProductVariantSelector';


export default function ProductDetail({ product, related, storeData }: {
  product: MarketListingForm;
  related: MarketListingForm[];
  storeData: StoreForm;
}) {
  const { addToCart, decreaseQuantity, cart } = useStateContext();
  const [mainIndex, setMainIndex] = useState(0);
  const [showQuickBuy, setShowQuickBuy] = useState(false);

  // Access theme settings from storeData passed from the server
  const primary = storeData.themeSettings?.primaryColor || '#10B981'; // Default: Emerald
  const secondary = storeData.themeSettings?.secondaryColor || '#3B82F6'; // Default: Blue

  const {
    resolved,
    selectAttribute,
    matchingCartItem,
    activeCartQuantity: quantity,
    buildCartPayload,
  } = useProductVariantEngine(product, { cart });

  useEffect(() => {
    if (resolved.media.imageIndex !== null && resolved.media.imageIndex >= 0) {
      setMainIndex(resolved.media.imageIndex);
    }
  }, [resolved.variantId, resolved.media.imageIndex]);

  const liveFinalPrice = resolved.pricing.finalUnitPrice;
  const liveRegularPrice = resolved.pricing.regularUnitPrice;

  const handleAddToCart = () => {
    if (!resolved.isValidSelection || !resolved.isAvailable) return;
    const payload = buildCartPayload(1);
    if (payload) addToCart(payload as any);
  };

  const handleDecreaseQuantity = () => {
    if (matchingCartItem) decreaseQuantity(matchingCartItem as any);
  };

  const resolvedMedia = useMemo(() => resolveProductMedia(product), [product]);
  const mediaItems = useMemo(() => {
    if (resolvedMedia.allMedia && resolvedMedia.allMedia.length > 0) return resolvedMedia.allMedia;
    return [{ type: 'image' as const, url: resolvedMedia.primaryImageUrl || 'https://via.placeholder.com/600x400?text=No+Image' }];
  }, [resolvedMedia]);

  const currentMediaItem = mediaItems[mainIndex] || mediaItems[0];

  // Variants for image animation
  const imageVariants = {
    initial: { opacity: 0, scale: 0.95 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.95 },
  };

  return (
    <div className="bg-gradient-to-br from-gray-100 to-white dark:from-gray-900 dark:to-black text-gray-800 dark:text-gray-200 min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
        {/* Image Gallery */}
        <div className="lg:sticky lg:top-8 flex flex-col items-center">
          <AnimatePresence mode="wait">
            <motion.div
              key={mainIndex} // Key changes to re-trigger animation on image change
              variants={imageVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.3 }}
              className="relative w-full aspect-video md:aspect-square lg:aspect-video rounded-2xl overflow-hidden shadow-xl border border-gray-200 dark:border-gray-700 flex items-center justify-center bg-white dark:bg-gray-800"
            >
              {currentMediaItem.type === 'video' ? (
                <video
                  src={currentMediaItem.url}
                  poster={currentMediaItem.posterUrl || resolvedMedia.primaryImageUrl}
                  controls
                  playsInline
                  autoPlay
                  muted
                  loop
                  className="w-full h-full object-contain"
                />
              ) : (
                <Image
                  src={currentMediaItem.url}
                  alt={product.name}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-contain"
                />
              )}
            </motion.div>
          </AnimatePresence>

          <div className="flex mt-6 space-x-3 overflow-x-auto pb-2 scrollbar-hide">
            {mediaItems.map((item, idx: number) => (
              <motion.button
                key={idx}
                onClick={() => setMainIndex(idx)}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className={`relative w-24 h-24 rounded-lg overflow-hidden flex-shrink-0 transition-all duration-300 ${
                  idx === mainIndex ? 'ring-4 ring-offset-2 ring-offset-white dark:ring-offset-gray-900' : 'ring-2 ring-gray-300 dark:ring-gray-700'
                }`}
                style={idx === mainIndex ? { borderColor: primary, boxShadow: `0 0 0 4px ${primary}` } : {}} // Dynamic ring color
              >
                <Image
                  src={item.type === 'video' ? (item.posterUrl || resolvedMedia.primaryImageUrl || 'https://via.placeholder.com/96x96?text=No+Image') : item.url}
                  alt={`${product.name}-${idx}`}
                  fill
                  sizes="96px"
                  className="object-cover"
                />
                {item.type === 'video' && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <VideoCameraIcon className="w-5 h-5 text-white drop-shadow-md" />
                  </div>
                )}
              </motion.button>
            ))}
          </div>
        </div>

        {/* Details Section */}
        <div className="space-y-8 p-6 bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700">
          <h1 className="text-4xl lg:text-5xl font-extrabold text-gray-900 dark:text-white leading-tight">
            {product.name}
          </h1>

          {/* Rating */}
          <div className="flex items-center gap-2">
            <div className="flex items-center">
              {Array.from({ length: 5 }).map((_, i) => (
                <StarIcon
                  key={i}
                  className={`h-6 w-6 transition-colors duration-200 ${
                    // product.rating && product.rating > i ? 'text-yellow-400' : 
                    'text-gray-300'
                  }`}
                />
              ))}
            </div>
            <span className="ml-2 text-lg font-medium text-gray-700 dark:text-gray-300">
              {/* {product.rating ? `(${product.rating.toFixed(1)})` :  */}
              {'(No reviews yet)'}
            </span>
            {/* {product.reviews && product.reviews > 0 && (
              <span className="text-gray-500 dark:text-gray-400">({product.reviews} reviews)</span>
            )} */}
          </div>

          {/* Price */}
          <div className="flex items-baseline gap-3">
            <span className="text-5xl font-extrabold tabular-nums" style={{ color: primary }}>
              KSh {liveFinalPrice.toLocaleString()}
            </span>
            {liveRegularPrice > liveFinalPrice && (
              <span className="text-2xl line-through text-gray-500 dark:text-gray-400 tabular-nums">
                KSh {liveRegularPrice.toLocaleString()}
              </span>
            )}
            {liveRegularPrice > liveFinalPrice && (
              <span className="ml-3 px-3 py-1 bg-red-500 text-white rounded-full text-lg font-bold">
                -{Math.round(((liveRegularPrice - liveFinalPrice) / liveRegularPrice) * 100)}%
              </span>
            )}
          </div>

          {/* Description */}
          <p className="text-lg leading-relaxed text-gray-700 dark:text-gray-300">
            {product.description || 'No description available for this product.'}
          </p>

          {/* AUTHORITATIVE SHARED VARIANT SELECTOR */}
          <ProductVariantSelector
            resolved={resolved}
            onSelect={selectAttribute}
            accentColor={primary}
            showMetaBar={true}
          />

          {/* Quantity & Add to Cart */}
          <div className="flex flex-col gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
            <button
              type="button"
              disabled={!resolved.isAvailable || !resolved.isValidSelection}
              onClick={() => setShowQuickBuy(true)}
              className="w-full py-3.5 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-45"
            >
              <BoltIcon className="h-4 w-4 text-amber-400" />
              Instant Quick Buy
            </button>
            <div className="flex flex-col sm:flex-row items-center gap-4">
              {quantity > 0 ? (
                <div className="flex items-center space-x-4">
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={handleDecreaseQuantity}
                    className="p-3 bg-gray-100 dark:bg-gray-700 rounded-full hover:bg-red-100 dark:hover:bg-red-700 transition-all duration-200 shadow-sm"
                  >
                    <MinusIcon className="h-6 w-6 text-gray-600 dark:text-gray-300" />
                  </motion.button>
                  <span className="text-xl font-bold text-gray-900 dark:text-white">{quantity}</span>
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={handleAddToCart}
                    className="p-3 bg-gray-100 dark:bg-gray-700 rounded-full hover:bg-green-100 dark:hover:bg-green-700 transition-all duration-200 shadow-sm"
                  >
                    <PlusIcon className="h-6 w-6 text-gray-600 dark:text-gray-300" />
                  </motion.button>
                </div>
              ) : (
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  disabled={!resolved.isAvailable || !resolved.isValidSelection}
                  onClick={handleAddToCart}
                  className="w-full sm:w-auto flex-grow px-8 py-4 rounded-xl text-white font-bold text-xl shadow-lg transition-all duration-300 hover:shadow-xl disabled:opacity-45"
                  style={{
                    background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                  }}
                >
                  {resolved.isAvailable ? 'Add to Cart' : 'Out of Stock'}
                </motion.button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <div title="You might also like" className="bg-gray-50 dark:bg-gray-900 py-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {/* Iterating directly over related products and rendering ProductCard */}
            {related.map((r) => (
              <ProductCard key={r.id} product={r} />
            ))}
          </div>
        </div>
      )}

      <NewsletterSection />
      
      <UniversalQuickBuyDrawer
        isOpen={showQuickBuy}
        product={product as any}
        storeId={product.companyId}
        initialOptions={resolved.selectedAttributes}
        source="MARKETPLACE_PDP"
        onClose={() => setShowQuickBuy(false)}
      />

      <WhatsAppInquiry 
        productName={`${product.name} (${resolved.variantLabel || 'Standard'})`}
        productPrice={liveFinalPrice}
        productUrl={typeof window !== 'undefined' ? window.location.href : ''}
        phoneNumber = "254712345678"
      />
    </div>
  );
}