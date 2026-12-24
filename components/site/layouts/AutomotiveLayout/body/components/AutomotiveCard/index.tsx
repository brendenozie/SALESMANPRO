'use client';

import React from 'react';
import Link from 'next/link';
import { MapPinIcon } from '@heroicons/react/24/outline';
import { isVehicleRental, vehiclePrice, vehicleTitle } from '@/lib/automotive/vehicleStatus';
import type { PublicVehicle } from '@/lib/automotive/publicVehicles';
import { useDealership } from '@/components/site/automotive/hooks';
import { formatPrice, whatsappUrl } from '@/components/site/automotive/ui';
import { SaveButton, StageBadge, vehicleFacts, vehicleImage, vehicleUrl } from '@/components/site/automotive/VehicleCard';

/** A vehicle on this theme's landing page. */
export default function AutomotiveCard({ item }: { item: PublicVehicle }) {
  const { currency, phone } = useDealership();
  const title = vehicleTitle(item);
  const price = vehiclePrice(item);
  const image = vehicleImage(item);
  const chat = item.stage === 'AVAILABLE' ? whatsappUrl(item.contact || phone, `Hello, is the ${title} still available?`) : null;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[2rem] border border-zinc-200 bg-white shadow-lg transition hover:-translate-y-1 hover:shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
      <div className="relative aspect-[16/10] overflow-hidden bg-slate-200 dark:bg-slate-800">
        {image ? <img src={image} alt={title} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" /> : <span className="flex h-full items-center justify-center text-sm text-slate-600 dark:text-slate-400">No photo yet</span>}
        <div className="absolute left-4 top-4 flex gap-2"><StageBadge stage={item.stage} />{item.stage === 'AVAILABLE' && item.isOnOffer && <span className="rounded-full bg-rose-700 px-3 py-1 text-xs font-bold text-white">Special offer</span>}</div>
        <SaveButton vehicle={{ id: item.id, name: title }} className="absolute right-4 top-4 z-10" />
      </div>
      <div className="flex flex-1 flex-col p-6 text-left text-slate-900 dark:text-white">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-xl font-black tracking-tight"><Link href={vehicleUrl(item)} className="after:absolute after:inset-0 focus:outline-none focus-visible:underline">{title}</Link></h3>
          {item.year && <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-sm font-bold text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">{item.year}</span>}
        </div>
        {item.locationName && <p className="mt-2 flex items-center gap-1 text-sm text-zinc-600 dark:text-zinc-400"><MapPinIcon className="h-4 w-4 shrink-0" />{item.locationName}</p>}
        <ul className="mt-4 flex flex-wrap gap-2 text-sm font-medium text-zinc-600 dark:text-zinc-400">{vehicleFacts(item).map((f) => <li key={f} className="rounded-full bg-zinc-100 px-3 py-1 dark:bg-zinc-800">{f}</li>)}</ul>
        <div className="mt-auto flex items-end justify-between gap-3 pt-6">
          <p className="text-2xl font-black text-blue-700 dark:text-blue-300">{formatPrice(price, currency)}{price && isVehicleRental(item) ? <span className="text-sm font-medium"> a day</span> : null}</p>
          {chat && <a href={chat} target="_blank" rel="noopener noreferrer" aria-label={`Ask about ${title} on WhatsApp`} className="relative z-10 shrink-0 rounded-lg bg-[#0b7a3b] px-3 py-2 text-xs font-bold text-white hover:brightness-110">WhatsApp</a>}
        </div>
      </div>
    </article>
  );
}
