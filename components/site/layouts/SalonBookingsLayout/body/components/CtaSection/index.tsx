'use client';

import React from 'react';
import Link from 'next/link';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { whatsAppUrl } from '@/components/site/services/siteParts';
import { SALON_COPY } from '@/lib/website-builder/registry/booking-copy';

export default function CtaSection({ sectionContent }: { sectionContent?: any }) {
  const { look, page, store } = useBookingSite();
  const chat = whatsAppUrl(store.contactPhone, `Hello ${store.name || ''}, I would like to book an appointment.`);
  const at = 'salon.home.ctaSection.CtaSection.main';
  return (
    <section id="cta" className="bg-stone-900 py-20 text-center text-white dark:bg-black lg:py-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <EditableElement targetId={`${at}.title`} label="CTA Title" defaultValue={sectionText(sectionContent, 'title', undefined, '', SALON_COPY.cta.title)}>
          {(v) => <h2 className="text-balance font-serif text-4xl font-medium leading-tight tracking-tight sm:text-6xl">{v}</h2>}
        </EditableElement>
        <EditableElement targetId={`${at}.subtitle`} label="CTA Description" type="textarea" defaultValue={sectionText(sectionContent, 'description', undefined, '', SALON_COPY.cta.description)}>
          {(v) => <p className="mx-auto mt-5 max-w-[46ch] text-lg leading-relaxed text-white/85">{v}</p>}
        </EditableElement>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href={page('services')} className="rounded-full px-9 py-4 text-lg font-semibold text-white" style={{ backgroundColor: look.primary }}>
            <EditableElement targetId={`${at}.buttonText`} label="CTA Button" inline defaultValue={sectionText(sectionContent, 'buttonText', undefined, '', SALON_COPY.cta.buttonText)}>{(v) => <span>{v}</span>}</EditableElement>
          </Link>
          {chat && <a href={chat} target="_blank" rel="noopener noreferrer" className="rounded-full border-2 border-white/70 px-9 py-3.5 text-lg font-semibold">Ask on WhatsApp</a>}
        </div>
      </div>
    </section>
  );
}
