'use client';

import React from 'react';
import { BookLink, ClinicPage, useClinic, useClinicUrl } from '@/components/site/healthcare/clinic';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import Link from 'next/link';

/** A product or service from the clinic's catalogue. Shows only what the clinic has saved about it. */
export default function HealthcareServiceView({ service }: any) {
  const { currency } = useClinic();
  const url = useClinicUrl();
  const first = Array.isArray(service?.images) ? service.images[0] : null;
  const image = service?.imageUrl || (typeof first === 'string' ? first : first?.url);
  const price = Number(service?.finalPrice || service?.sellingPrice || service?.price || 0);
  const isService = String(service?.itemType || '').toUpperCase() === 'SERVICE';
  return (
    <ClinicPage title={service?.name || 'Details'}>
      <div className="grid gap-10 md:grid-cols-2">
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={service.name} className="aspect-square w-full rounded-2xl object-cover" />
        )}
        <div>
          {price > 0 && <p className="text-2xl font-black">{formatMoney(price, service?.currency || currency)}</p>}
          {service?.duration && <p className="mt-1 text-slate-600 dark:text-slate-300">{service.duration}</p>}
          {service?.description && <p className="mt-5 whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-200">{service.description}</p>}
          <div className="mt-8 flex flex-wrap items-center gap-5">
            {isService && <BookLink />}
            <Link href={url('/healthcare/contact')} className="font-semibold underline">Ask the clinic about this</Link>
          </div>
        </div>
      </div>
    </ClinicPage>
  );
}
