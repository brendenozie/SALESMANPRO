'use client';

import React from 'react';
import Link from 'next/link';
import { HeartIcon, MapPinIcon, ScaleIcon } from '@heroicons/react/24/outline';
import { HeartIcon as HeartFilled } from '@heroicons/react/24/solid';
import { resolveProductMedia } from '@/lib/product-media-resolver';
import { getTenantProductPublicUrl } from '@/lib/ghuba-slug';
import { isVehicleRental, readMileage, vehiclePrice, vehicleTitle } from '@/lib/automotive/vehicleStatus';
import type { PublicVehicle } from '@/lib/automotive/publicVehicles';
import { CARD, formatPrice } from './ui';
import { useDealership, useSavedVehicles } from './hooks';

export const vehicleUrl = (v: { id: string; name?: string | null; make?: string | null; model?: string | null }) => getTenantProductPublicUrl('/automotive/listings', v as any);
/** The first real picture, or null: a stock photo would show a different vehicle. */
export const vehicleImage = (v: any): string | null => (v.images?.length || v.videos?.length ? resolveProductMedia(v).thumbnailUrl || resolveProductMedia(v).primaryImageUrl : null);
export const vehicleFacts = (v: PublicVehicle) => {
  const km = readMileage(v.mileage);
  return [km !== null ? `${km.toLocaleString('en-US')} km` : null, v.transmission, v.fuelType].filter(Boolean) as string[];
};

export function StageBadge({ stage }: { stage: string }) {
  if (stage === 'AVAILABLE') return null;
  return <span className={`rounded-full px-3 py-1 text-xs font-bold text-white ${stage === 'SOLD' ? 'bg-rose-700' : 'bg-amber-700'}`}>{stage === 'SOLD' ? 'Sold' : 'Reserved'}</span>;
}

export function SaveButton({ vehicle, className = '' }: { vehicle: { id: string; name: string }; className?: string }) {
  const { isSaved, toggle } = useSavedVehicles();
  const saved = isSaved(vehicle.id);
  return (
    <button type="button" aria-pressed={saved} aria-label={saved ? `Remove ${vehicle.name} from saved vehicles` : `Save ${vehicle.name}`} onClick={(e) => { e.preventDefault(); toggle(vehicle.id); }}
      className={`rounded-full bg-white/95 p-2.5 text-slate-800 shadow hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)] ${className}`}>
      {saved ? <HeartFilled className="h-5 w-5 text-rose-600" /> : <HeartIcon className="h-5 w-5" />}
    </button>
  );
}

/** One vehicle in a list. Both themes and the listings page use it. */
export default function VehicleCard({ vehicle: v, compared, onCompare }: { vehicle: PublicVehicle; compared?: boolean; onCompare?: () => void }) {
  const { currency } = useDealership();
  const image = vehicleImage(v);
  const title = vehicleTitle(v);
  const price = vehiclePrice(v);
  return (
    <article className={`${CARD} group relative flex h-full flex-col overflow-hidden transition hover:shadow-xl`}>
      <div className="relative aspect-[16/10] overflow-hidden bg-slate-200 dark:bg-slate-800">
        {image ? <img src={image} alt={title} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <span className="flex h-full items-center justify-center text-sm text-slate-600 dark:text-slate-400">No photo yet</span>}
        <div className="absolute left-3 top-3 flex flex-wrap gap-2">
          <StageBadge stage={v.stage} />
          {v.stage === 'AVAILABLE' && v.isOnOffer && <span className="rounded-full bg-rose-700 px-3 py-1 text-xs font-bold text-white">Special offer</span>}
          {v.stage === 'AVAILABLE' && v.isNewArrival && <span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">New arrival</span>}
        </div>
        <SaveButton vehicle={{ id: v.id, name: title }} className="absolute right-3 top-3 z-10" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold leading-snug text-slate-900 dark:text-white"><Link href={vehicleUrl(v)} className="after:absolute after:inset-0 focus:outline-none focus-visible:underline">{title}</Link></h3>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{[v.year, v.type, v.condition].filter(Boolean).join(' · ')}</p>
        <ul className="mt-3 flex flex-wrap gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
          {vehicleFacts(v).map((fact) => <li key={fact} className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">{fact}</li>)}
        </ul>
        {v.locationName && <p className="mt-3 flex items-center gap-1 text-sm text-slate-600 dark:text-slate-400"><MapPinIcon className="h-4 w-4 shrink-0" />{v.locationName}</p>}
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <p className="text-xl font-extrabold text-slate-900 dark:text-white">{formatPrice(price, currency)}{price && isVehicleRental(v) ? <span className="text-sm font-medium"> a day</span> : null}</p>
          {onCompare && (
            <button type="button" aria-pressed={compared} onClick={onCompare} className={`relative z-10 inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold ${compared ? 'border-[color:var(--accent)] text-[color:var(--accent-text)]' : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
              <ScaleIcon className="h-4 w-4" />{compared ? 'Comparing' : 'Compare'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
