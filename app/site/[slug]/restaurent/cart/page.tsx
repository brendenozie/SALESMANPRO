"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import CartLines from "@/components/site/restaurant/CartLines";
import { money, useRestaurantInfo } from "@/components/site/restaurant/useRestaurant";
import { useStateContext } from "@/contexts/ContextProvider";

export default function RestaurantCartPage() {
  const { cart } = useStateContext() as any;
  const info = useRestaurantInfo();
  // The cart lives in this browser, so it is only known after the page loads.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const subtotal = cart.reduce((s: number, i: any) => s + (i.finalPrice || 0) * i.quantity, 0);

  return (
    <main className="min-h-screen bg-zinc-50 px-4 pb-20 pt-32 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold">Your order</h1>
        {!ready ? null : cart.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-zinc-600 dark:text-zinc-300">Nothing here yet.</p>
            <Link href="/restaurent/products" className="mt-4 inline-block rounded-xl bg-zinc-900 px-6 py-3 font-semibold text-white dark:bg-white dark:text-zinc-900">See the menu</Link>
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <CartLines currency={info?.currency || "KES"} />
            <div className="flex justify-between border-t border-zinc-200 pt-4 text-lg font-bold dark:border-zinc-800">
              <span>Food total</span>
              <span className="tabular-nums">{money(subtotal, info?.currency)}</span>
            </div>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Delivery and discounts are added at checkout.</p>
            {info && !info.open && <p role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">{info.reason}</p>}
            <div className="mt-5 flex flex-col gap-3 sm:flex-row-reverse">
              <Link href="/restaurent/checkout" className="flex-1 rounded-xl bg-orange-600 px-6 py-3 text-center font-semibold text-white hover:bg-orange-700">Checkout</Link>
              <Link href="/restaurent/products" className="flex-1 rounded-xl border border-zinc-300 px-6 py-3 text-center font-semibold dark:border-zinc-700">Add more dishes</Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
