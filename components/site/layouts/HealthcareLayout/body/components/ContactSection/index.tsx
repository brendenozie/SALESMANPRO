'use client';

import React from 'react';
import { ClockIcon, EnvelopeIcon, MapPinIcon, PhoneIcon } from '@heroicons/react/24/outline';
import { BookLink, SectionIntro, useClinic } from '@/components/site/healthcare/clinic';
import { DAY_NAMES, DayKey, hasOpeningHours, readOpeningHours } from '@/lib/healthcare/openingHours';

const DAYS: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** The clinic's saved contact details. A detail that is not saved is left out rather than invented. */
export function ContactDetails() {
  const { store } = useClinic();
  const address: string = store.address || '';
  const hours = readOpeningHours(store.openingHours);
  const plainHours = typeof store.openingHours === 'string' && !hasOpeningHours(hours) ? store.openingHours : '';
  const row = 'flex gap-4';
  const icon = 'mt-0.5 h-6 w-6 shrink-0 text-slate-500 dark:text-slate-400';
  const link = 'font-semibold text-slate-900 underline-offset-4 hover:underline dark:text-white';
  return (
    <div className="grid gap-10 md:grid-cols-2">
      <ul className="space-y-6">
        {store.contactPhone && (
          <li className={row}><PhoneIcon className={icon} aria-hidden /><div><p className="text-sm text-slate-500 dark:text-slate-400">Call us</p><a className={link} href={`tel:${store.contactPhone}`}>{store.contactPhone}</a></div></li>
        )}
        {store.contactEmail && (
          <li className={row}><EnvelopeIcon className={icon} aria-hidden /><div className="min-w-0"><p className="text-sm text-slate-500 dark:text-slate-400">Email</p><a className={`${link} break-words`} href={`mailto:${store.contactEmail}`}>{store.contactEmail}</a></div></li>
        )}
        {address && (
          <li className={row}><MapPinIcon className={icon} aria-hidden /><div><p className="text-sm text-slate-500 dark:text-slate-400">Visit us</p><p className="font-semibold text-slate-900 dark:text-white">{address}</p>
            <a className="mt-1 inline-block text-sm underline underline-offset-4" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}>Get directions</a></div></li>
        )}
      </ul>
      {(hasOpeningHours(hours) || plainHours) && (
        <div className={row}>
          <ClockIcon className={icon} aria-hidden />
          <div className="flex-1">
            <p className="mb-2 text-sm text-slate-500 dark:text-slate-400">Opening hours</p>
            {plainHours ? <p className="whitespace-pre-line text-slate-900 dark:text-white">{plainHours}</p> : (
              <dl className="max-w-sm">
                {DAYS.map((d) => {
                  const day = hours[d];
                  return (
                    <div key={d} className="flex justify-between gap-6 py-1.5 text-slate-900 dark:text-white">
                      <dt>{DAY_NAMES[d]}</dt>
                      <dd className="tabular-nums">{day && day !== 'closed' ? `${day.open} to ${day.close}` : 'Closed'}</dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ContactSection({ title }: { title?: string }) {
  return (
    <section id="contact" className="bg-white py-16 dark:bg-slate-950 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionIntro
          target="healthcare.home.contact"
          component="ContactSection"
          badge="Find us"
          title={title || 'Visit or call the clinic'}
          description="Come in during opening hours, or book ahead so we are ready for you."
        />
        <ContactDetails />
        <BookLink className="mt-10" />
      </div>
    </section>
  );
}
