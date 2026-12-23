/* eslint-disable react-hooks/rules-of-hooks */
'use client';

import React, { useState, useMemo } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ClockIcon, InformationCircleIcon, PlusIcon, MinusIcon, ShoppingBagIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import { useStateContext } from '@/contexts/ContextProvider';
import { useStoreContext } from '@/contexts/StoreContext';
import { getTenantProductPublicUrl } from '@/lib/ghuba-slug';
import { NO_IMAGE, choicesPrice, imageOf, isExtraGroup, lineOptions, splitExtras, toggleChoice } from '@/components/site/restaurant/useRestaurant';
import WhatsAppInquiry from '@/components/site/layouts/EcommerceLayout/body/components/WhatsAppInquiry';

const loader = ({ src }: { src: string }) => src;

export default function RestaurantDishDetail({ product, related = [] }: any) {
  const { storeFormData } = useStoreContext() as any;
  const phone = String(storeFormData?.contactPhone || '').replace(/\D/g, '').replace(/^0/, '254');
  // 1. Access multi-item ecosystem parameters from the global cart context
  const { addToCart, decreaseQuantity, cart } = useStateContext();

  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#e11d48';
  const currency = storeFormData?.currency || 'KSh';

  // 2. Parse variant structures safely from database json array options
  const structuredOptions = useMemo(() => {
    if (!product?.option) return [];
    if (typeof product.option === 'string') {
      try { return JSON.parse(product.option) as any[]; } catch { return []; }
    }
    return Array.isArray(product.option) ? product.option : [];
  }, [product?.option]);

  // 3. Choices are grouped: one size, any number of extras
  const groups = useMemo(() => {
    const g = new Map<string, any[]>();
    for (const o of structuredOptions as any[]) if (o?.name) g.set(o.category || 'Option', [...(g.get(o.category || 'Option') || []), o]);
    return [...g.entries()];
  }, [structuredOptions]);
  const [chosen, setChosen] = useState<Record<string, string>>(() =>
    Object.fromEntries(groups.filter(([category]) => !isExtraGroup(category)).map(([category, opts]) => [category, opts[0].name]))
  );
  // A price can start with a full price and an offer. The offer is what the customer pays.
  const isAvailable = product?.isAvailable !== false;
  const basePrice = product.finalPrice || product.sellingPrice || 0;
  const surcharge = choicesPrice(structuredOptions, chosen);
  const dynamicallyAdjustedPrice = basePrice + surcharge;
  const optionText = Object.values(chosen).join(', ');

  const currentVariantPayload = useMemo(() => ({
    ...product,
    finalPrice: dynamicallyAdjustedPrice,
    sellingPrice: (product.sellingPrice ?? basePrice) + surcharge,
    selectedOptions: chosen,
    cartItemId: [product.id, ...Object.entries(chosen).map(([c, n]) => `${c}:${n}`).sort()].join('-'),
  }), [product, chosen, dynamicallyAdjustedPrice, basePrice, surcharge]);

  const existingProductBuildsInCart = useMemo(() => cart?.filter((item: any) => item.id === product.id) || [], [cart, product.id]);
  const activeVariantQuantityInCart = existingProductBuildsInCart.find((i: any) => i.cartItemId === currentVariantPayload.cartItemId)?.quantity || 0;

  const dietary: string[] = useMemo(() => {
    return Array.isArray(product?.tags) ? product.tags.filter(Boolean) : [];
  }, [product?.tags]);

  const ingredients: string[] = useMemo(() => {
    if (Array.isArray(product?.ingredients)) return product.ingredients.filter(Boolean);
    if (typeof product?.ingredients === 'string' && product.ingredients.trim()) {
      return product.ingredients.split(',').map((s: string) => s.trim()).filter(Boolean);
    }
    return [];
  }, [product?.ingredients]);

  return (
    <div className="min-h-screen bg-[#fafaf9] dark:bg-[#080808] transition-colors duration-500 font-sans">
      <div className="max-w-[1600px] mx-auto flex flex-col lg:flex-row min-h-screen">

        {/* --- LEFT: THE CULINARY CANVAS --- */}
        <div className="w-full lg:w-1/2 lg:sticky lg:top-0 h-[60vh] lg:h-screen flex items-center justify-center p-8 lg:p-20 overflow-hidden">
          <div
            className="absolute w-[600px] h-[600px] blur-[150px] opacity-20 rounded-full"
            style={{ backgroundColor: primaryColor }}
          />

          <div className="relative w-full max-w-xl aspect-square">
            <motion.div
              initial={{ rotate: -20, opacity: 0, scale: 0.8 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
              className="w-full h-full relative"
            >
              <Image
                src={imageOf(product) || NO_IMAGE}
                alt={product.name}
                fill
                className="object-contain drop-shadow-[0_35px_35px_rgba(0,0,0,0.3)] dark:drop-shadow-[0_35px_35px_rgba(255,255,255,0.05)]"
                loader={loader}
                priority
              />
            </motion.div>

            {product.duration && (
              <motion.div
                initial={{ x: 50, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.8 }}
                className="absolute top-10 right-0 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-xl p-4 rounded-3xl border border-white/20 shadow-xl"
              >
                <div className="flex items-center gap-2 mb-1">
                  <ClockIcon className="w-4 h-4 text-orange-500" />
                  <span className="text-xs font-black dark:text-white">{product.duration}</span>
                </div>
                <p className="text-[10px] text-zinc-400 uppercase tracking-widest font-bold">Prep Time</p>
              </motion.div>
            )}
          </div>
        </div>

        {/* --- RIGHT: THE MENU EXPERIENCE --- */}
        <div className="w-full lg:w-1/2 bg-white dark:bg-[#0c0c0c] p-8 lg:p-24 flex flex-col justify-center border-l border-zinc-100 dark:border-zinc-900 relative z-10 shadow-2xl">
          <div className="max-w-lg mx-auto lg:mx-0 w-full space-y-12">

            {/* Header: Identity & Ethos */}
            <header>
              <div className="flex items-center gap-4 mb-6">
                <div className="flex gap-2">
                  {dietary.map(d => (
                    <span key={d} className="text-[10px] font-bold text-zinc-400 border border-zinc-200 dark:border-zinc-800 px-3 py-1 rounded-full">{d}</span>
                  ))}
                </div>
              </div>

              <h1 className="text-5xl lg:text-6xl font-serif font-bold text-zinc-900 dark:text-white mb-6 leading-[1.1] italic">
                {product.name}
              </h1>

              <div className="flex items-baseline gap-4">
                <span className="text-4xl font-medium dark:text-zinc-100 tracking-tight">
                  {currency} {dynamicallyAdjustedPrice.toLocaleString()}
                </span>
                <span className={`text-xs font-bold uppercase tracking-widest ${!isAvailable ? 'text-red-500' : 'text-emerald-500'}`}>
                  {!isAvailable ? 'Sold out' : 'Available'}
                </span>
              </div>
            </header>

            {/* Description & Chef's Note */}
            <section>
              <p className="text-lg text-zinc-500 dark:text-zinc-400 font-light leading-relaxed mb-8">
                {product.description}
              </p>

            </section>

            {groups.map(([category, opts]) => (
              <fieldset key={category} className="space-y-2">
                <legend className="mb-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">{category}{isExtraGroup(category) ? ' (optional)' : ''}</legend>
                {opts.map((opt: any) => {
                  const on = splitExtras(category, chosen[category]).includes(opt.name);
                  return (
                    <label key={opt.name} className={`flex cursor-pointer items-center justify-between rounded-xl border p-4 ${on ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-900' : 'border-zinc-200 dark:border-zinc-800'}`}>
                      <span className="flex items-center gap-3 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                        <input type={isExtraGroup(category) ? 'checkbox' : 'radio'} name={`option-${category}`} checked={on} onChange={() => setChosen((c) => toggleChoice(c, category, opt.name))} className="accent-zinc-900 dark:accent-zinc-100" />
                        {opt.name}
                      </span>
                      <span className="text-sm text-zinc-600 dark:text-zinc-300">{Number(opt.extraPrice) > 0 ? `+${currency} ${Number(opt.extraPrice).toLocaleString()}` : 'Included'}</span>
                    </label>
                  );
                })}
              </fieldset>
            ))}

            {existingProductBuildsInCart.length > 0 && (
              <section className="rounded-xl border border-zinc-200 p-4 text-sm dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                <p className="mb-2 font-semibold">In your order</p>
                {existingProductBuildsInCart.map((line: any) => (
                  <div key={line.cartItemId || line.id} className="flex items-center justify-between py-1">
                    <span>{lineOptions(line).map((o) => o.name).join(', ') || product.name}</span>
                    <span className="flex items-center gap-2">
                      <button type="button" aria-label="One less" className="p-2" onClick={() => decreaseQuantity(line.cartItemId || line.id)}><MinusIcon className="w-4 h-4" /></button>
                      {line.quantity}
                      <button type="button" aria-label="One more" className="p-2" onClick={() => addToCart({ ...line, quantity: 1 })}><PlusIcon className="w-4 h-4" /></button>
                    </span>
                  </div>
                ))}
              </section>
            )}

            {/* Ingredients Tags */}
            {ingredients.length > 0 && (
              <section>
                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400 mb-6 flex items-center gap-2">
                  <InformationCircleIcon className="w-4 h-4" /> Key Ingredients
                </h3>
                <div className="flex flex-wrap gap-3">
                  {ingredients.map(ing => (
                    <span key={ing} className="px-5 py-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900 text-xs font-medium dark:text-white border border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 transition-colors">
                      {ing}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* Sticky Action Footer */}
            <footer className="pt-8 border-t border-zinc-100 dark:border-zinc-900">
              <div className="flex items-center gap-6">

                {/* Add to Order Button */}
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={!isAvailable}
                  onClick={() => addToCart(currentVariantPayload)}
                  className="disabled:opacity-50 disabled:cursor-not-allowed flex-1 h-16 rounded-[2rem] text-white font-black uppercase text-[10px] tracking-[0.2em] flex items-center justify-center gap-3 shadow-2xl transition-all"
                  style={{ backgroundColor: primaryColor, boxShadow: `0 20px 40px ${primaryColor}33` }}
                >
                  <ShoppingBagIcon className="w-5 h-5" />
                  {!isAvailable ? 'Sold out' : activeVariantQuantityInCart > 0 ? 'Add another' : 'Add to my order'}
                </motion.button>

              </div>

            </footer>

          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="bg-zinc-50 px-8 py-16 dark:bg-[#050505] lg:px-24">
          <h2 className="mb-8 text-2xl font-bold text-zinc-900 dark:text-white">More from the menu</h2>
          <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
            {related.slice(0, 4).map((r: any) => (
              <Link key={r.id} href={getTenantProductPublicUrl('/restaurent/products', r)} className="block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <div className="aspect-square overflow-hidden rounded-2xl bg-zinc-200 dark:bg-zinc-900">{imageOf(r) && <img src={imageOf(r)!} alt="" loading="lazy" className="h-full w-full object-cover" />}</div>
                <p className="mt-3 font-semibold text-zinc-900 dark:text-white">{r.name}</p>
                <p className="text-sm text-zinc-500">{currency} {Number(r.finalPrice || r.sellingPrice || 0).toLocaleString()}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {phone &&       <WhatsAppInquiry
        productName={optionText ? `${product.name} (${optionText})` : product.name}
        productPrice={dynamicallyAdjustedPrice}
        productUrl={typeof window !== 'undefined' ? window.location.href : ''}
        phoneNumber={phone}
      />}
    </div>
  );
}