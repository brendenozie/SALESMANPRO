'use client';

import React from 'react';
import { ChatBubbleLeftRightIcon, CheckCircleIcon, ClockIcon, EnvelopeIcon, PaperAirplaneIcon, PhoneIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { whatsAppUrl } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { useInquiry } from '@/components/site/services/useInquiry';
import { DRY_COPY } from '@/lib/website-builder/registry/booking-copy';
import { CARD, FIELD, Heading, LINE, MUTED, PLAIN, SOLID, WRAP } from '../../../parts';

const TOPICS = ['A delicate garment', 'A stain', 'Collection', 'Business or bulk order'];

export default function ContactSection({ sectionContent }: { sectionContent?: any }) {
  const { store, info } = useBookingSite();
  const ask = useInquiry();
  const chat = whatsAppUrl(store.contactPhone, 'Hello, I have a question about cleaning a garment.');
  const today = info.hours[info.today];
  const ways = [
    ...(today ? [{ icon: ClockIcon, label: info.openNow ? 'Open now' : 'Today', value: today.open ? `${today.open} to ${today.close}` : 'Closed' }] : []),
    ...(store.contactPhone ? [{ icon: chat ? ChatBubbleLeftRightIcon : PhoneIcon, label: chat ? 'WhatsApp' : 'Call', value: store.contactPhone, href: chat || `tel:${store.contactPhone}` }] : []),
    ...(store.contactEmail ? [{ icon: EnvelopeIcon, label: 'Email', value: store.contactEmail, href: `mailto:${store.contactEmail}` }] : []),
  ] as { icon: any; label: string; value: string; href?: string }[];
  const label = 'block text-sm font-bold';
  return (
    <section id="contact" className={`scroll-mt-24 py-14 sm:py-20 lg:py-28 ${PLAIN}`}>
      <div className={`grid items-start gap-12 lg:grid-cols-12 lg:gap-14 ${WRAP}`}>
        <div className="lg:col-span-5">
          <Heading name="cta" label="Talk to us" words={2} sectionContent={sectionContent} />
          <div className="mt-9 space-y-4">
            {ways.map((w) => { const Tag: any = w.href ? 'a' : 'div'; return <Tag key={w.label} {...(w.href ? { href: w.href, ...(w.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {}) } : {})} className={`flex items-center gap-4 rounded-2xl border bg-slate-50 p-5 dark:bg-[#0e1420] ${LINE} ${w.href ? 'transition hover:border-[color:var(--accent)]' : ''}`}><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-[color:var(--accent)] dark:bg-slate-800"><w.icon className="h-6 w-6" aria-hidden /></span><span className="min-w-0"><span className={`block text-sm ${MUTED}`}>{w.label}</span><b className="block truncate text-lg">{w.value}</b></span></Tag>; })}
          </div>
        </div>
        <div className={`p-6 shadow-xl sm:p-10 lg:col-span-7 ${CARD}`}>
          {ask.status === 'sent' ? (
            <div role="status" className="py-14 text-center"><CheckCircleIcon className="mx-auto h-16 w-16 text-[color:var(--accent-lg)]" aria-hidden /><h3 className="mt-4 text-3xl font-extrabold">Message sent</h3><p className={`mt-2 ${MUTED}`}>{store.name || 'We'} will reply to your email.</p><button type="button" onClick={ask.reset} className="mt-6 font-bold underline">Send another</button></div>
          ) : (
            <form onSubmit={ask.submit} className="space-y-5">
              <fieldset><legend className={`mb-3 ${label}`}>What is it about?</legend><div className="flex flex-wrap gap-2">{TOPICS.map((t) => <button key={t} type="button" aria-pressed={ask.topic === t} onClick={() => ask.setTopic(ask.topic === t ? '' : t)} className={`rounded-xl border px-4 py-2.5 font-semibold ${ask.topic === t ? 'border-transparent bg-[color:var(--btn)] text-[color:var(--ink)]' : LINE}`}>{t}</button>)}</div></fieldset>
              <div className="grid gap-5 sm:grid-cols-2"><label className={label}>Your name<input {...ask.field('name')} required maxLength={120} autoComplete="name" className={`mt-2 font-normal ${FIELD}`} /></label><label className={label}>Email<input {...ask.field('email')} type="email" required autoComplete="email" className={`mt-2 font-normal ${FIELD}`} /></label></div>
              <label className={label}>Phone (optional)<input {...ask.field('phone')} type="tel" autoComplete="tel" className={`mt-2 font-normal ${FIELD}`} /></label>
              <label className={label}>Tell us about the garment<textarea {...ask.field('message')} required rows={4} maxLength={3000} placeholder="The fabric, the stain, how many pieces, when you need them" className={`mt-2 resize-none font-normal placeholder:text-slate-500 ${FIELD}`} /></label>
              {ask.status === 'failed' && <p role="alert" className="text-red-700 dark:text-red-400">That did not send. Please try again, or call us.</p>}
              <button type="submit" disabled={ask.status === 'sending'} className={`w-full ${SOLID}`}>{ask.status === 'sending' ? 'Sending…' : <EditableElement targetId="drycleaning.home.cta.buttonText" label="Message Button" inline defaultValue={sectionContent?.buttonText && sectionContent.buttonText !== 'Schedule a visit' ? sectionContent.buttonText : DRY_COPY.cta.buttonText}>{(v) => <span>{v}</span>}</EditableElement>}<PaperAirplaneIcon className="h-5 w-5 -rotate-45" aria-hidden /></button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
