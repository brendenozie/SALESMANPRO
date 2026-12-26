'use client';

import React from 'react';
import { CheckCircleIcon, PaperAirplaneIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { useInquiry } from '@/components/site/services/useInquiry';
import { HUB_COPY } from '@/lib/website-builder/registry/booking-copy';
import { CARD, FIELD, Heading, LINE, MUTED, SOLID, WRAP } from '../../../parts';

/** For visitors who are not ready to book. The message arrives in the business's inbox. */
export default function ContactSection({ sectionContent }: { sectionContent?: any }) {
  const { store, services } = useBookingSite();
  const ask = useInquiry();
  const label = 'block text-sm font-bold';
  return (
    <section id="contact" className={`scroll-mt-24 border-t bg-white py-14 sm:py-14 text-neutral-950 dark:bg-neutral-900/40 dark:text-white lg:py-28 ${LINE}`}>
      <div className={`grid items-center gap-12 lg:grid-cols-2 lg:gap-16 ${WRAP}`}>
        <Heading name="cta" label="Contact" sectionContent={sectionContent} />
        <div className={`p-6 shadow-xl shadow-neutral-950/5 sm:p-9 ${CARD}`}>
          {ask.status === 'sent' ? <div role="status" className="py-12 text-center"><CheckCircleIcon className="mx-auto h-14 w-14 text-[color:var(--accent)]" aria-hidden /><h3 className="mt-4 text-2xl font-extrabold">Message sent</h3><p className={`mt-1 ${MUTED}`}>{store.name || 'We'} will reply to your email.</p><button type="button" onClick={ask.reset} className="mt-5 font-bold underline">Send another</button></div> : (
            <form onSubmit={ask.submit} className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2"><label className={label}>Your name<input {...ask.field('name')} required maxLength={120} autoComplete="name" className={`mt-2 font-normal ${FIELD}`} /></label><label className={label}>Email<input {...ask.field('email')} type="email" required autoComplete="email" className={`mt-2 font-normal ${FIELD}`} /></label></div>
              {services.length > 1 && <label className={label}>About (optional)<select value={ask.topic} onChange={(e) => ask.setTopic(e.target.value)} className={`mt-2 font-normal ${FIELD}`}><option value="">Something else</option>{services.map((s) => <option key={s.id}>{s.name}</option>)}</select></label>}
              <label className={label}>Message<textarea {...ask.field('message')} required rows={4} maxLength={3000} className={`mt-2 resize-none font-normal ${FIELD}`} /></label>
              {ask.status === 'failed' && <p role="alert" className="text-red-700 dark:text-red-400">That did not send. Please try again, or call us.</p>}
              <button type="submit" disabled={ask.status === 'sending'} className={`w-full ${SOLID}`}>{ask.status === 'sending' ? 'Sending…' : <EditableElement targetId="bookings.home.cta.buttonText" label="Message Button" inline defaultValue={sectionContent?.buttonText && sectionContent.buttonText !== 'Schedule Now' ? sectionContent.buttonText : HUB_COPY.cta.buttonText}>{(v) => <span>{v}</span>}</EditableElement>}<PaperAirplaneIcon className="h-5 w-5" aria-hidden /></button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
