'use client';

import React from 'react';
import Link from 'next/link';
import { useServiceLook } from '@/components/site/services/look';
import { useStoreContext } from '@/contexts/StoreContext';
import { useStoreUrl } from '@/components/site/services/useServiceBooking';

export default function ServiceCategoriesPage() {
  const { storeFormData } = useStoreContext();
  const storeUrl = useStoreUrl();
  const look = useServiceLook();
  const categories = ((storeFormData as any)?.StoreCategory || []) as any[];

  return (
    <main className={`min-h-[60vh] ${look.page}`}>
      <div className="mx-auto max-w-6xl px-4 py-10 text-gray-900 dark:text-gray-100 sm:px-6">
        <h1 className={`text-3xl ${look.heading}`}>Browse by category</h1>
        {categories.length === 0 ? (
          <p className="mt-6"><Link className="underline" href={storeUrl(`${look.base}/products`)}>See all services</Link></p>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => {
              const name = c.displayName || c.name;
              const image = c.image || (String(c.icon || '').startsWith('http') ? c.icon : null);
              return (
                <Link key={c.id} href={storeUrl(`${look.base}/products`, { category: name })} className={`overflow-hidden ${look.card}`}>
                  {image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={image} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />
                  )}
                  <div className="p-5">
                    <h2 className="text-lg font-semibold">{name}</h2>
                    {c.shortDescription && <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{c.shortDescription}</p>}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
