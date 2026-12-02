"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CubeIcon, TicketIcon } from "@heroicons/react/24/outline";

/**
 * Universal, zero-clutter storefront discovery pill rendered across all 58 themes via app/site/[slug]/layout.tsx.
 * Only renders when the store has >= 1 published StorePackage and the user is not already on a package page.
 */
export default function StorePackagesDiscoveryPill({ slug }: { slug: string }) {
  const pathname = usePathname() || "";
  const [packageCount, setPackageCount] = useState<number>(0);

  const isAlreadyOnPackagesPage =
    pathname.includes(`/site/${slug}/packages`) ||
    pathname.includes(`/site/${slug}/my-packages`);

  useEffect(() => {
    if (typeof window === "undefined" || !slug) return;
    try {
      const promo = new URLSearchParams(window.location.search).get("promo")?.trim().toUpperCase();
      if (promo) {
        sessionStorage.setItem(`salesman_promo:${slug}`, promo);
      }
    } catch {}
  }, [slug, pathname]);

  useEffect(() => {
    if (!slug || isAlreadyOnPackagesPage) return;
    let cancelled = false;

    fetch(`/api/site/${encodeURIComponent(slug)}/packages`)
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json?.success && Array.isArray(json.data)) {
          setPackageCount(json.data.length);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [slug, isAlreadyOnPackagesPage]);

  if (isAlreadyOnPackagesPage || packageCount === 0) return null;

  return (
    <div className="fixed bottom-20 left-4 z-40 flex items-center gap-1.5 rounded-full bg-slate-900/90 dark:bg-white/95 text-white dark:text-slate-900 px-3 py-2 shadow-xl backdrop-blur-md border border-white/10 dark:border-slate-200 text-xs font-bold">
      <Link
        href={`/site/${slug}/packages`}
        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full hover:bg-white/10 dark:hover:bg-slate-900/10 transition"
      >
        <CubeIcon className="w-4 h-4 text-indigo-400 dark:text-indigo-600" />
        <span>Packages ({packageCount})</span>
      </Link>
      <span className="opacity-30">|</span>
      <Link
        href={`/site/${slug}/my-packages`}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-white/10 dark:hover:bg-slate-900/10 transition"
      >
        <TicketIcon className="w-4 h-4 text-emerald-400 dark:text-emerald-600" />
        <span>My Passes</span>
      </Link>
    </div>
  );
}
