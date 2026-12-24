'use client';

import React from 'react';
import Link from 'next/link';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { whatsAppUrl } from '@/components/site/services/siteParts';
import { HUB_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

export default function CtaSection({ name, sectionContent }: { name?: string | null; themeSettings?: any; sectionContent?: any }) {
  const { look, page, store } = useBookingSite();
  const chat = whatsAppUrl(store.contactPhone, `Hello ${name || store.name || ''}, I would like to book an appointment.`);
  return (
    <section id="cta" style={{ backgroundColor: look.primary }}>
      <div className="bg-black/25">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-14 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8 lg:py-20">
          <SectionHead light target="bookings.home.cta" label="CTA" title={sectionText(sectionContent, 'title', undefined, '', HUB_COPY.cta.title)} description={sectionText(sectionContent, 'description', undefined, '', HUB_COPY.cta.description)} />
          <div className="flex flex-wrap gap-3">
            <Link href={page('services')} className="rounded-xl bg-white px-7 py-3.5 font-bold text-neutral-950">
              <EditableElement targetId="bookings.home.cta.buttonText" label="CTA Button" inline defaultValue={sectionText(sectionContent, 'buttonText', undefined, '', HUB_COPY.cta.buttonText)}>{(v) => <span>{v}</span>}</EditableElement>
            </Link>
            {chat && <a href={chat} target="_blank" rel="noopener noreferrer" className="rounded-xl border-2 border-white px-7 py-3 font-bold text-white">Ask on WhatsApp</a>}
          </div>
        </div>
      </div>
    </section>
  );
}
