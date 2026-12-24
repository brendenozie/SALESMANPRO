'use client';

import React, { useEffect, useState } from 'react';
import { ClockIcon, MapPinIcon, StarIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import BookingForm from '@/components/site/travel/BookingForm';
import EnquiryForm from '@/components/site/travel/EnquiryForm';
import { CARD, SECONDARY } from '@/components/site/travel/ui';
import { formatDay, formatMoney, useStoreHref, type TravelPackage } from '@/components/site/layouts/TravelLayout/shared';

export interface TripDetails {
  id: string; name: string; description: string; images: string[]; price: number; currency: string;
}
const H2 = 'font-serif text-2xl font-bold text-slate-900 dark:text-white';
const BODY = 'whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-200';

/** One trip, with its booking form. Without `pkg` it is something the store sells without dates, so visitors ask about it. */
export default function TripView({ slug, trip, pkg, contactPhone }: { slug: string; trip: TripDetails; pkg?: TravelPackage; contactPhone?: string | null }) {
  const href = useStoreHref(slug);
  const [shown, setShown] = useState(0);
  const [reviews, setReviews] = useState<any[]>([]);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!pkg) return;
    const api = `/api/site/${encodeURIComponent(slug)}/travel`;
    fetch(`${api}/reviews?tourPackageId=${pkg.id}`).then((r) => r.json()).then((r) => setReviews(r?.data?.reviews || [])).catch(() => {});
    fetch(`${api}/packages?trackViewId=${pkg.id}`).catch(() => {});
  }, [pkg, slug]);

  const share = async () => {
    const url = window.location.href;
    if (navigator.share) return void navigator.share({ title: trip.name, url }).catch(() => {});
    await navigator.clipboard?.writeText(url);
    setCopied(true);
  };
  const whatsapp = (contactPhone || '').replace(/\D/g, '').replace(/^0(\d{9})$/, '254$1');
  const itinerary: any[] = Array.isArray(pkg?.itinerary) ? (pkg!.itinerary as any[]) : [];
  const facts = pkg ? [
    { Icon: ClockIcon, label: 'Length', value: pkg.duration },
    pkg.destinations?.length ? { Icon: MapPinIcon, label: 'Where', value: pkg.destinations.map((d: any) => d.name).join(', ') } : null,
    { Icon: UserGroupIcon, label: 'Group size', value: pkg.minParticipants && pkg.minParticipants > 1 ? `${pkg.minParticipants} to ${pkg.maxParticipants}` : pkg.maxParticipants ? `Up to ${pkg.maxParticipants}` : 'Any' },
    pkg.difficulty ? { Icon: MapPinIcon, label: 'Difficulty', value: pkg.difficulty } : null,
    pkg.departureLocation ? { Icon: MapPinIcon, label: 'Leaves from', value: pkg.departureLocation } : null,
  ].filter(Boolean) as Array<{ Icon: any; label: string; value: string }> : [];

  return (
    <main className="min-h-screen bg-slate-50 pb-20 dark:bg-slate-950">
      <header className="relative h-[60vh] min-h-[420px] w-full overflow-hidden bg-slate-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {trip.images[shown] && <img src={trip.images[shown]} alt="" className="h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-black/40" />
        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-7xl px-4 pb-10 text-white sm:px-6">
          {pkg?.category && <p className="font-bold">{pkg.category}</p>}
          <h1 className="max-w-4xl font-serif text-4xl font-bold leading-tight sm:text-6xl">{trip.name}</h1>
          {pkg?.rating ? <p className="mt-3 flex items-center gap-1.5"><StarIcon className="h-5 w-5 fill-amber-400 text-amber-400" aria-hidden="true" />{pkg.rating} from {pkg.reviewCount} {pkg.reviewCount === 1 ? 'traveller' : 'travellers'}</p> : null}
        </div>
      </header>
      {trip.images.length > 1 && (
        <div className="mx-auto flex max-w-7xl gap-3 overflow-x-auto px-4 pt-4 sm:px-6">
          {trip.images.map((src, i) => (
            <button key={src + i} type="button" onClick={() => setShown(i)} aria-label={`Show picture ${i + 1}`} aria-pressed={i === shown} className={`h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 ${i === shown ? 'border-indigo-600' : 'border-transparent opacity-70 hover:opacity-100'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      <div className="mx-auto grid max-w-7xl gap-10 px-4 pt-10 sm:px-6 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-7">
          {facts.length > 0 && <dl className={`${CARD} grid grid-cols-2 gap-6 sm:grid-cols-3`}>{facts.map(({ Icon, label, value }) => <div key={label}><dt className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400"><Icon className="h-4 w-4" aria-hidden="true" />{label}</dt><dd className="mt-1 font-semibold text-slate-900 dark:text-white">{value}</dd></div>)}</dl>}
          <section className={CARD}>
            <h2 className={H2}>About this trip</h2>
            <p className={`${BODY} mt-4`}>{pkg?.longDescription || trip.description}</p>
            {pkg && pkg.highlights.length > 0 && <ul className="mt-4 list-disc space-y-1 pl-5 text-slate-700 dark:text-slate-200">{pkg.highlights.map((h: string) => <li key={h}>{h}</li>)}</ul>}
          </section>
          {itinerary.length > 0 && (
            <section className={CARD}>
              <h2 className={H2}>Itinerary</h2>
              <ol className="mt-6 space-y-6 border-l-2 border-slate-200 pl-6 dark:border-slate-700">
                {itinerary.map((d, i) => (
                  <li key={i}>
                    <p className="text-sm font-bold text-indigo-600 dark:text-indigo-400">Day {d.day || i + 1}</p>
                    <h3 className="font-semibold text-slate-900 dark:text-white">{d.title}</h3>
                    {d.description && <p className={BODY}>{d.description}</p>}
                    {(d.accommodation || d.meals) && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{[d.accommodation, d.meals].flat().filter(Boolean).join(' · ')}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}
          {pkg && (pkg.inclusions.length > 0 || pkg.exclusions.length > 0) && (
            <section className={`${CARD} grid gap-8 sm:grid-cols-2`}>
              {([['Included', pkg.inclusions], ['Not included', pkg.exclusions]] as Array<[string, string[]]>).filter(([, list]) => list.length).map(([title, list]) => <div key={title}><h2 className={H2}>{title}</h2><ul className="mt-3 list-disc space-y-1 pl-5 text-slate-700 dark:text-slate-200">{list.map((x) => <li key={x}>{x}</li>)}</ul></div>)}
            </section>
          )}
          {pkg?.cancellationPolicy && <section className={CARD}><h2 className={H2}>Cancellations</h2><p className={`${BODY} mt-4`}>{pkg.cancellationPolicy}</p></section>}
          {reviews.length > 0 && (
            <section className={CARD}>
              <h2 className={H2}>Reviews from people who travelled</h2>
              <ul className="mt-6 space-y-6">{reviews.slice(0, 20).map((r) => <li key={r.id}><p className="font-semibold text-slate-900 dark:text-white">{r.authorName}, {r.rating} out of 5</p>{r.title && <p className="font-medium text-slate-800 dark:text-slate-100">{r.title}</p>}<p className={BODY}>{r.body}</p><p className="text-sm text-slate-500 dark:text-slate-400">{formatDay(r.createdAt)}</p></li>)}</ul>
            </section>
          )}
        </div>

        <aside className="space-y-8 lg:col-span-5">
          <section id="book" className={`${CARD} scroll-mt-24`}>
            {trip.price > 0 && <p className="mb-6 text-3xl font-black text-slate-900 dark:text-white">{formatMoney(trip.currency, trip.price)}{pkg && <span className="ml-2 text-base font-medium text-slate-500 dark:text-slate-400">per adult{pkg.childPrice !== null && pkg.childPrice !== undefined ? `, ${formatMoney(trip.currency, pkg.childPrice)} per child` : ''}</span>}</p>}
            {pkg ? <BookingForm pkg={pkg} slug={slug} /> : <EnquiryForm about={trip.name} aboutId={trip.id} buttonLabel="Ask about this" />}
          </section>
          {pkg && <details className={CARD}><summary className="cursor-pointer font-serif text-xl font-bold text-slate-900 dark:text-white">Ask a question</summary><div className="mt-6"><EnquiryForm about={trip.name} aboutId={trip.id} /></div></details>}
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={share} className={SECONDARY}>{copied ? 'Link copied' : 'Share'}</button>
            {whatsapp.length >= 9 && <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hello, I am interested in ${trip.name}.`)}`} target="_blank" rel="noopener noreferrer" className={SECONDARY}>WhatsApp</a>}
            <a href={href('/travel/listings')} className={SECONDARY}>All trips</a>
          </div>
        </aside>
      </div>
    </main>
  );
}
