'use client';

import React from 'react';
import Link from 'next/link';
import { ClockIcon } from '@heroicons/react/24/outline';
import { useServiceLook } from './look';
import { formatMoney, useStoreUrl } from './useServiceBooking';

export const listingImage = (service: any): string | null =>
  (service?.images || []).map((i: any) => (typeof i === 'string' ? i : i?.url)).find(Boolean) || null;

export default function ServiceCard({ service, currency = 'KES', primaryColor }: { service: any; currency?: string; primaryColor?: string }) {
  const storeUrl = useStoreUrl();
  const look = useServiceLook();
  const image = listingImage(service);
  const open = service.isAvailable !== false;
  return (
    <article className={`flex flex-col overflow-hidden ${look.card}`}>
      <Link href={storeUrl(`${look.base}/products/${service.id}`)} className="block">
        {image && (
          <div className="aspect-[4/3] bg-gray-100 dark:bg-gray-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" />
          </div>
        )}
        <div className="p-4 pb-0">
          <h3 className="font-semibold text-gray-900 dark:text-gray-100">{service.name}</h3>
          {service.description && <p className="mt-1 line-clamp-2 text-sm text-gray-600 dark:text-gray-400">{service.description}</p>}
        </div>
      </Link>
      <div className="mt-auto p-4">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-bold text-gray-900 dark:text-gray-100">{formatMoney(service.finalPrice || service.sellingPrice || 0, currency)}</span>
          {service.duration && (
            <span className="inline-flex items-center gap-1 text-gray-600 dark:text-gray-400">
              <ClockIcon className="h-4 w-4" aria-hidden /> {service.duration}
            </span>
          )}
        </div>
        {open ? (
          <Link href={storeUrl(`${look.base}/checkout`, { listingId: service.id })} className={`mt-3 block py-2.5 text-center text-sm font-semibold text-white ${look.button}`} style={{ backgroundColor: primaryColor || look.primary, color: look.ink }}>
            Book
          </Link>
        ) : (
          <p className="mt-3 rounded-lg bg-gray-100 py-2.5 text-center text-sm text-gray-600 dark:bg-gray-800 dark:text-gray-400">Not taking bookings</p>
        )}
      </div>
    </article>
  );
}
