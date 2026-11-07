"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ClockIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useStateContext } from "@/contexts/ContextProvider";
import GhubaProductCard from "../GhubaProductCard";

export default function RecentlyViewedRail() {
  const [items, setItems] = useState<any[]>([]);
  const [likedItems, setLikedItems] = useState<Record<string, boolean>>({});
  const { addToCart } = useStateContext();

  const toggleLike = useCallback((id: string | number) => {
    setLikedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  useEffect(() => {
    // 1. Instant local read (0ms, zero UI layout delay)
    let localList: any[] = [];
    try {
      const stored = localStorage.getItem("ghuba:recently_viewed");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          localList = parsed;
          setItems(parsed);
        }
      }
    } catch {
      // Ignore localStorage errors
    }

    // 2. Asynchronous background cloud sync across user's devices
    let isCancelled = false;
    fetch("/api/user/recently-viewed")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isCancelled || !data?.items || !Array.isArray(data.items) || data.items.length === 0) return;

        // Merge server items with local items (deduplicating by ID, latest first)
        setItems((prev) => {
          const seen = new Set<string>();
          const merged: any[] = [];

          // Server items from other devices
          for (const item of data.items) {
            if (item && item.id && !seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }

          // Local items
          for (const item of prev) {
            if (item && item.id && !seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }

          const finalItems = merged.slice(0, 15);
          try {
            localStorage.setItem("ghuba:recently_viewed", JSON.stringify(finalItems));
          } catch {}

          return finalItems;
        });
      })
      .catch(() => {});

    return () => {
      isCancelled = true;
    };
  }, []);

  const clearHistory = () => {
    try {
      localStorage.removeItem("ghuba:recently_viewed");
      setItems([]);
      fetch("/api/user/recently-viewed", { method: "DELETE" }).catch(() => {});
    } catch {
      // Ignore
    }
  };

  if (!items.length) return null;

  return (
    <section className="py-8 md:py-12 bg-zinc-50/70 dark:bg-[#0a0a0a] border-b border-zinc-200/60 dark:border-zinc-800">
      <div className="max-w-[1600px] mx-auto px-4 md:px-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <ClockIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black uppercase text-zinc-900 dark:text-white tracking-tight">
                Recently <span className="text-amber-500 italic">Viewed</span>
              </h2>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                Pick up where you left off
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={clearHistory}
            className="text-xs font-bold text-zinc-400 hover:text-rose-500 transition-colors flex items-center gap-1"
          >
            <XMarkIcon className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>

        {/* Horizontal Standard Product Cards Rail */}
        <div className="flex overflow-x-auto gap-4 pb-4 pt-1 -mx-4 px-4 scrollbar-none snap-x snap-mandatory touch-pan-x touch-pan-y">
          {items.map((item, index) => (
            <div
              key={item.id || index}
              className="snap-start w-[240px] sm:w-[260px] md:w-[280px] shrink-0"
            >
              <GhubaProductCard
                product={item}
                toggleLike={toggleLike}
                likedItems={likedItems}
                addToCart={addToCart}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
