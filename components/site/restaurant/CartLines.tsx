"use client";

import React from "react";
import { MinusIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useStateContext } from "@/contexts/ContextProvider";
import { imageOf, lineOptions, money } from "./useRestaurant";

/** The dishes in the cart. Each combination of choices is its own line. */
export default function CartLines({ currency }: { currency: string }) {
  const { cart, updateCartQuantity, removeFromCart } = useStateContext() as any;
  const button = "flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800";
  return (
    <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
      {cart.map((item: any) => {
        const key = item.cartItemId || item.id;
        const image = imageOf(item);
        const options = lineOptions(item);
        return (
          <li key={key} className="flex gap-4 py-4">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {image && <img src={image} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">{item.name || item.title}</p>
                <p className="shrink-0 font-semibold tabular-nums">{money((item.finalPrice || 0) * item.quantity, currency)}</p>
              </div>
              {options.length > 0 && <p className="text-sm text-zinc-500 dark:text-zinc-400">{options.map((o) => o.name).join(", ")}</p>}
              <div className="mt-2 flex items-center gap-2">
                <button type="button" aria-label={`One less ${item.name}`} className={button} onClick={() => (item.quantity > 1 ? updateCartQuantity(key, item.quantity - 1) : removeFromCart(key))}>
                  <MinusIcon className="h-4 w-4" />
                </button>
                <span className="w-7 text-center text-sm font-semibold tabular-nums">{item.quantity}</span>
                <button type="button" aria-label={`One more ${item.name}`} className={button} onClick={() => updateCartQuantity(key, item.quantity + 1)}>
                  <PlusIcon className="h-4 w-4" />
                </button>
                <button type="button" aria-label={`Remove ${item.name}`} className="ml-auto p-2 text-zinc-400 hover:text-rose-600" onClick={() => removeFromCart(key)}>
                  <TrashIcon className="h-5 w-5" />
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
