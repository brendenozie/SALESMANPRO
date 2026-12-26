'use client';

import React from 'react';
import { CheckCircleIcon, EnvelopeIcon, PaperAirplaneIcon, PhoneIcon } from '@heroicons/react/24/solid';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { whatsAppUrl } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { useInquiry } from '@/components/site/services/useInquiry';
import { BARBER_COPY } from '@/lib/website-builder/registry/booking-copy';
import { Heading, LINE, MUTED, PAGE, SOLID, WRAP } from '../../../parts';

/** A word with the shop. The message arrives in its inbox. */
export default function ContactSection({ sectionContent }: { sectionContent?: any }) {
  const { store } = useBookingSite();
  const ask = useInquiry();
  const chat = whatsAppUrl(store.contactPhone);
  const ways = [
    ...(store.contactPhone ? [{ label: chat ? 'WhatsApp or call' : 'Call', value: store.contactPhone, href: chat || `tel:${store.contactPhone}`, icon: PhoneIcon }] : []),
    ...(store.contactEmail ? [{ label: 'Email', value: store.contactEmail, href: `mailto:${store.contactEmail}`, icon: EnvelopeIcon }] : []),
  ];
  const field = `w-full border-b bg-transparent py-3 text-lg outline-none focus:border-[color:var(--brand)] border-zinc-400 dark:border-white/30`;
  const label = `block text-sm font-bold ${MUTED}`;
  return (
    <section id="contact" className={`relative scroll-mt-20 overflow-hidden py-14 sm:py-20 lg:py-28 ${PAGE}`}>
      <div aria-hidden className="pointer-events-none absolute right-0 top-0 h-[36rem] w-[36rem] rounded-full bg-[color:var(--brand)] opacity-10 blur-[150px]" />
      <div className={`relative grid items-center gap-14 lg:grid-cols-12 ${WRAP}`}>
        <div className="lg:col-span-5">
          <Heading name="cta" label="Talk to us" sectionContent={sectionContent} />
          <div className="mt-10 space-y-4">
            {ways.map((w) => (
              <a key={w.label} href={w.href} {...(w.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className={`flex items-center gap-5 rounded-[1.75rem] border bg-zinc-50 p-6 transition hover:border-[color:var(--brand)] dark:bg-white/[0.04] ${LINE}`}>
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[color:var(--btn)] text-[color:var(--ink)]"><w.icon className="h-6 w-6" aria-hidden /></span>
                <span className="min-w-0"><span className={`block text-sm ${MUTED}`}>{w.label}</span><span className="block truncate text-lg font-bold">{w.value}</span></span>
              </a>
            ))}
          </div>
        </div>
        <div className={`rounded-[2.5rem] border bg-white p-7 shadow-2xl dark:bg-[#0a0a0a] sm:p-12 lg:col-span-7 ${LINE}`}>
          {ask.status === 'sent' ? (
            <div role="status" className="py-16 text-center">
              <CheckCircleIcon className="mx-auto h-16 w-16 text-[color:var(--accent-lg)]" aria-hidden />
              <h3 className="mt-5 text-3xl font-black uppercase tracking-tighter">Message sent</h3>
              <p className={`mt-2 ${MUTED}`}>{store.name || 'The shop'} will reply to your email.</p>
              <button type="button" onClick={ask.reset} className="mt-6 font-bold underline">Send another</button>
            </div>
          ) : (
            <form onSubmit={ask.submit} className="space-y-8">
              <div className="grid gap-8 md:grid-cols-2">
                <label className={label}>Your name<input {...ask.field('name')} required maxLength={120} autoComplete="name" className={field} /></label>
                <label className={label}>Email<input {...ask.field('email')} type="email" required autoComplete="email" className={field} /></label>
              </div>
              <label className={label}>Message<textarea {...ask.field('message')} required rows={4} maxLength={3000} placeholder="A style you have in mind, a group booking, a question" className={`${field} resize-none placeholder:text-zinc-500`} /></label>
              {ask.status === 'failed' && <p role="alert" className="text-red-700 dark:text-red-400">That did not send. Please try again, or call us.</p>}
              <button type="submit" disabled={ask.status === 'sending'} className={`${SOLID} w-full !rounded-2xl`}>
                {ask.status === 'sending' ? 'Sending…' : <EditableElement targetId="barbershop.home.cta.submitButton" label="Message Button" inline defaultValue={sectionContent?.buttonText && sectionContent.buttonText !== 'Book Appointment' ? sectionContent.buttonText : BARBER_COPY.cta.buttonText}>{(v) => <span>{v}</span>}</EditableElement>}
                <PaperAirplaneIcon className="h-5 w-5 -rotate-45" aria-hidden />
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
