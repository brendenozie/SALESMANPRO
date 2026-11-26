'use client';

import { EditableElement } from '@/components/site/EditableElement';
import React, { useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { StarIcon } from '@heroicons/react/24/solid';
import { useStoreContext } from '@/contexts/StoreContext';
import { getTenantProductPublicUrl } from '@/lib/ghuba-slug';

export default function ProductShowcaseGrid() {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#0D9488';
  const slug = storeFormData?.slug || '';
  const currency = storeFormData?.currency || 'KES';
  const listings = Array.isArray(storeFormData?.marketplaceListings) ? storeFormData.marketplaceListings : [];

  const columns = useMemo(() => {
    const featured = listings.filter((p: any) => p.isFeatured);
    const onOffer = listings.filter((p: any) => p.isOnOffer || p.isDiscounted);
    const trending = listings.filter((p: any) => p.isTrending || p.isFlashDeal);
    const newest = listings.filter((p: any) => p.isNewArrival);

    const pick = (arr: any[], offset: number) => {
      const source = arr.length > 0 ? arr : listings.slice(offset, offset + 3);
      return source.slice(0, 3);
    };

    return [
      { flag: 'top-sells', title: 'Bestsellers', label: 'Reader Favorites', products: pick(featured, 0) },
      { flag: 'top-rated', title: 'Top Rated', label: 'Editor Picks', products: pick(onOffer, 3) },
      { flag: 'trending', title: 'Trending', label: 'Popular Now', products: pick(trending, 6) },
      { flag: 'new-arrivals', title: 'New Releases', label: 'Just Arrived', products: pick(newest, 9) },
    ].filter((col) => col.products.length > 0);
  }, [listings]);

  if (columns.length === 0) return null;

  return (
    <section className="relative max-w-[1800px] mx-auto px-6 md:px-12 py-24 bg-white dark:bg-zinc-950 transition-colors">
      <div className="absolute top-0 right-0 w-1/3 h-full bg-gradient-to-l from-zinc-50/50 dark:from-zinc-900/20 to-transparent pointer-events-none" />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-12 gap-y-16 relative z-10">
        {columns.map((column, idx) => (
          <motion.div
            key={column.flag}
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: idx * 0.1 }}
            viewport={{ once: true }}
            className="group/column"
          >
            <div className="mb-10 space-y-2">
              <span className="text-[10px] font-black uppercase tracking-[0.4em] text-zinc-400 dark:text-zinc-500 block">
                <EditableElement targetId={`home.showcase.${column.flag}.label`} label="Showcase Column Label" inline>
                  <span>{column.label}</span>
                </EditableElement>
              </span>
              <div className="flex items-center gap-4">
                <h3 className="text-2xl font-black text-zinc-900 dark:text-white tracking-tighter">
                  <EditableElement targetId={`home.showcase.${column.flag}.title`} label="Showcase Column Title" inline>
                    <span>{column.title}</span>
                  </EditableElement>
                </h3>
                <div className="h-px flex-1 bg-zinc-100 dark:bg-zinc-800 transition-all group-hover/column:flex-[2]" />
              </div>
            </div>

            <div className="relative space-y-8">
              <div className="absolute left-6 top-8 bottom-8 w-px bg-zinc-100 dark:bg-zinc-800 -z-10" />

              {column.products.map((product: any) => {
                const imgSrc = Array.isArray(product.images)
                  ? (typeof product.images[0] === 'string' ? product.images[0] : product.images[0]?.url)
                  : product.imageUrl || '/placeholder.png';
                const price = Number(product.finalPrice ?? product.sellingPrice ?? 0);
                const oldPrice = Number(product.sellingPrice ?? 0);
                const href = getTenantProductPublicUrl('/bookecommerce/products', product, slug);

                return (
                  <div key={product.id} className="group relative">
                    <Link href={href} className="flex items-center gap-5">
                      <div className="relative w-24 h-24 flex-shrink-0">
                        <div className="absolute inset-0 bg-zinc-50 dark:bg-zinc-900 rounded-tr-[2rem] rounded-bl-[2rem] rounded-tl-lg rounded-br-lg transition-transform duration-500 group-hover:scale-105 shadow-sm" />
                        <div className="relative h-full w-full p-2">
                          <Image
                            decoding="async"
                            src={imgSrc || '/placeholder.png'}
                            alt={product.name || 'Book'}
                            fill
                            sizes="96px"
                            className="object-contain p-1.5 transition-transform duration-500 group-hover:scale-105"
                          />
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        <h4 className="text-sm font-black text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-900 dark:group-hover:text-white transition-colors leading-tight line-clamp-2">
                          {product.name}
                        </h4>
                        <div className="flex items-center gap-0.5">
                          {[...Array(5)].map((_, i) => (
                            <StarIcon
                              key={i}
                              className={`w-3 h-3 ${i < (product.rating || 5) ? 'text-amber-400' : 'text-zinc-200 dark:text-zinc-800'}`}
                            />
                          ))}
                        </div>
                        <div className="flex items-baseline gap-2 pt-0.5">
                          <span className="text-sm font-black" style={{ color: primaryColor }}>
                            {currency} {price.toLocaleString()}
                          </span>
                          {oldPrice > price && (
                            <span className="text-xs text-zinc-400 line-through">
                              {currency} {oldPrice.toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  </div>
                );
              })}
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
