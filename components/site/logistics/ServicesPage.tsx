'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, MapPinIcon } from '@heroicons/react/24/outline';
import { useLogisticsInfo } from '@/components/site/layouts/DeliveryLayout/logisticsSite';
import { useStoreUrl } from '@/components/site/services/useServiceBooking';
import { card, LogisticsPage, Problem, quiet, solid, useBrand, Words } from './ui';
import { money } from '@/lib/logistics/shipmentView';

/** Services, what they cost and where they reach. Everything comes from Services and rates in the admin. */
export default function ServicesPage() {
  const info = useLogisticsInfo();
  const { primary } = useBrand();
  const storeUrl = useStoreUrl();
  return (
    <LogisticsPage id="services" title="Services and prices" intro="Choose a service, see the price for your own route, and book." wide>
      {info === null && <Problem>Our services could not be loaded. Please refresh the page.</Problem>}
      {info === undefined && <p className="text-sm">Loading…</p>}
      {info && (
        <div className="space-y-12">
          <ul className="grid gap-4 sm:grid-cols-2">
            {info.services.map((s) => (
              <li key={s.id} className={`${card} flex flex-col p-6`}>
                <h2 className="text-xl font-black">{s.name}</h2>
                {s.timing && <p className="mt-1 text-sm font-bold" style={{ color: primary }}>{s.timing}</p>}
                <p className="mt-2 flex-1 text-sm text-slate-600 dark:text-slate-300">{s.description}</p>
                <Link href={storeUrl('/logistics/book', { service: s.id })} className={`${quiet} mt-5 self-start`}>{s.moving ? 'Plan a move' : 'Get a price'} <ArrowRightIcon className="h-4 w-4" /></Link>
              </li>
            ))}
          </ul>
          {info.services.some((s) => !s.moving) && (
            <section>
              <h2 className="text-2xl font-black uppercase italic"><Words id="services.pricesTitle">How we price parcels</Words></h2>
              <dl className={`${card} mt-4 divide-y divide-slate-200 dark:divide-slate-800`}>
                {([['Base charge', `${money(info.rates.baseFee, info.currency)}, up to ${info.rates.includedKm} km and ${info.rates.includedKg} kg`], ['Each extra kilometre', money(info.rates.perKmRate, info.currency)], ['Each extra kilogram', money(info.rates.perKgRate, info.currency)], ...(info.rates.taxPercent > 0 ? [['Tax', `${info.rates.taxPercent}%`]] : [])] as Array<[string, string]>).map(([k, v]) => <div key={k} className="flex justify-between gap-4 p-4 text-sm"><dt className="text-slate-600 dark:text-slate-300">{k}</dt><dd className="text-right font-bold">{v}</dd></div>)}
              </dl>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Large items, faster services and special handling cost more. The booking page shows the full price for your shipment.</p>
            </section>
          )}
          {info.zones.length > 0 && (
            <section id="coverage">
              <h2 className="text-2xl font-black uppercase italic"><Words id="services.zonesTitle">Where we deliver</Words></h2>
              <ul className="mt-4 grid gap-4 sm:grid-cols-2">
                {info.zones.map((z) => <li key={z.id} className={`${card} p-5`}><div className="flex items-baseline justify-between gap-3"><h3 className="flex items-center gap-2 font-black"><MapPinIcon className="h-5 w-5" style={{ color: primary }} />{z.name}</h3>{z.fee !== null && <span className="font-bold tabular-nums">{money(z.fee, info.currency)}</span>}</div>{z.timing && <p className="mt-1 text-sm font-medium">{z.timing}</p>}<p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{z.areas.join(', ')}</p></li>)}
              </ul>
              {info.zones.some((z) => z.fee !== null) && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Zone prices are before tax and extra weight.</p>}
            </section>
          )}
          <div className={`${card} flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center`}><p className="font-bold"><Words id="services.ask">Need something else, or a regular run?</Words></p><div className="flex flex-wrap gap-3"><Link href={storeUrl('/logistics/contact')} className={quiet}>Ask us</Link><Link href={storeUrl('/logistics/book')} className={solid} style={{ backgroundColor: primary }}>Book a delivery</Link></div></div>
        </div>
      )}
    </LogisticsPage>
  );
}
