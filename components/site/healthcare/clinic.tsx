'use client';

/**
 * Shared pieces of the clinic website. Services, doctors, hours and contact details always come from the
 * clinic's records; only the wording around them is editable in the website builder.
 */
import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import { CalendarDaysIcon, ClockIcon } from '@heroicons/react/24/outline';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import { useStoreContext } from '@/contexts/StoreContext';
import { formatMoney } from '@/components/site/services/useServiceBooking';

export interface ClinicService {
  id: string;
  name: string;
  description?: string | null;
  price?: number | null;
  duration?: string | null;
}

export interface ClinicDoctor {
  id: string;
  name: string;
  subtitle?: string | null;
  bio?: string | null;
  imageUrl?: string | null;
}

/** Older sites saved links to pages a clinic does not have. */
const ALIASES: Record<string, string> = {
  '/products': '/healthcare/services',
  '/services': '/healthcare/services',
  '/all-services': '/healthcare/services',
  '/doctors': '/healthcare/doctors',
  '/specialists': '/healthcare/doctors',
  '/about': '/healthcare/about',
  '/contact': '/healthcare/contact',
  '/contact-form': '/healthcare/contact',
  '/book': '/healthcare/booking',
  '/booking': '/healthcare/booking',
  '/bookings': '/healthcare/booking',
  '/appointments': '/healthcare/booking',
};

/** Links that work on the clinic's own domain, its subdomain, /site/[slug] and in the builder. */
export function useClinicUrl() {
  const { buildUrl } = useEditableContent();
  return useCallback(
    (path: string, query?: Record<string, any>) => {
      if (/^(https?:|tel:|mailto:|#)/i.test(path)) return path;
      return buildUrl(ALIASES[path.replace(/\/+$/, '')] || path, query);
    },
    [buildUrl],
  );
}

export function useClinic() {
  const { storeFormData } = useStoreContext();
  const store = (storeFormData || {}) as any;
  return { store, primary: (store.themeSettings?.primaryColor as string) || '#0d9488', currency: (store.currency as string) || 'KES' };
}

/** Space for the fixed site header, and the page heading every inner page shares. */
export function ClinicPage({ title, intro, children, action }: { title: string; intro?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <main className="min-h-[70vh] bg-slate-50 px-4 pb-20 pt-32 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 md:pt-40 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
            {intro && <p className="mt-3 text-slate-600 dark:text-slate-300">{intro}</p>}
          </div>
          {action}
        </header>
        {children}
      </div>
    </main>
  );
}

export function BookLink({ query, children, className = '' }: { query?: Record<string, any>; children?: React.ReactNode; className?: string }) {
  const url = useClinicUrl();
  const { primary } = useClinic();
  return (
    <Link
      href={url('/healthcare/booking', query)}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:brightness-110 ${className}`}
      style={{ backgroundColor: primary }}
    >
      <CalendarDaysIcon className="h-5 w-5" aria-hidden />
      {children || 'Book an appointment'}
    </Link>
  );
}

/** Says, in the builder only, where to add what a section is waiting for. Visitors never see an empty section. */
export function EditorHint({ children }: { children: React.ReactNode }) {
  const { isEditorMode, isPreviewMode } = useEditableContent();
  if (!isEditorMode || isPreviewMode) return null;
  return (
    <div className="mx-auto my-8 max-w-3xl rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
      {children}
    </div>
  );
}

/** Section heading with a builder-editable badge, title and description. */
export function SectionIntro({ target, component, badge, title, description }: { target: string; component: string; badge: string; title: string; description: string }) {
  const { primary } = useClinic();
  return (
    <div className="mb-10 max-w-2xl sm:mb-14">
      <EditableElement targetId={`${target}.badge`} componentKey={component} elementKey="badge" label="Badge" defaultValue={badge} inline>
        {(val) => (val ? <span className="mb-3 inline-block text-sm font-bold" style={{ color: primary }}>{val}</span> : null)}
      </EditableElement>
      <EditableElement targetId={`${target}.title`} componentKey={component} elementKey="title" label="Title" defaultValue={title}>
        {(val) => <h2 className="text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl">{val || title}</h2>}
      </EditableElement>
      <EditableElement targetId={`${target}.description`} componentKey={component} elementKey="description" label="Description" type="textarea" defaultValue={description}>
        {(val) => (val ? <p className="mt-4 leading-relaxed text-slate-600 dark:text-slate-300">{val}</p> : null)}
      </EditableElement>
    </div>
  );
}

export function ServiceCard({ service, image }: { service: ClinicService; image?: React.ReactNode }) {
  const { currency } = useClinic();
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {image}
      <div className="flex flex-1 flex-col p-6">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">{service.name}</h3>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
          {Number(service.price) > 0 && <span className="font-semibold text-slate-900 dark:text-white">{formatMoney(Number(service.price), currency)}</span>}
          {service.duration && <span className="inline-flex items-center gap-1"><ClockIcon className="h-4 w-4" aria-hidden />{service.duration}</span>}
        </p>
        {service.description && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{service.description}</p>}
        <div className="mt-auto pt-5">
          <BookLink query={{ serviceId: service.id }} className="w-full">Book this service</BookLink>
        </div>
      </div>
    </article>
  );
}

const initials = (name: string) =>
  name.replace(/^dr\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'D';

export function DoctorCard({ doctor }: { doctor: ClinicDoctor }) {
  const { primary } = useClinic();
  const [broken, setBroken] = useState(/^https:\/\/placehold\.co\//.test(doctor.imageUrl || ''));
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800">
        {doctor.imageUrl && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={doctor.imageUrl} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover object-top" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-5xl font-black text-white" style={{ backgroundColor: primary }} aria-hidden>
            {initials(doctor.name)}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-6">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">{doctor.name}</h3>
        {doctor.subtitle && <p className="mt-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{doctor.subtitle}</p>}
        {doctor.bio && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{doctor.bio}</p>}
        <div className="mt-auto pt-5">
          <BookLink query={{ doctorId: doctor.id }} className="w-full">Book a visit</BookLink>
        </div>
      </div>
    </article>
  );
}

const field =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:ring-2 focus:ring-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white';
export const clinicField = field;

/** A question for the clinic. It arrives in the dashboard's Messages. */
export function EnquiryForm({ submitLabel = 'Send message' }: { submitLabel?: React.ReactNode }) {
  const { store, primary } = useClinic();
  const { isEditorMode } = useEditableContent();
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEditorMode) return;
    setState('sending');
    setError('');
    try {
      const res = await fetch('/api/conversations/send-to-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: store.id,
          name: form.name,
          email: form.email,
          content: [form.message, `Name: ${form.name}`, `Email: ${form.email}`, form.phone && `Phone: ${form.phone}`].filter(Boolean).join('\n'),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message || 'Your message was not sent. Please try again or call us.');
      setState('sent');
    } catch (err: any) {
      setError(err.message);
      setState('idle');
    }
  };

  if (state === 'sent') {
    return (
      <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-xl font-bold text-slate-900 dark:text-white">Message sent</h3>
        <p className="mt-2 text-slate-600 dark:text-slate-300">The clinic will reply to {form.email}.</p>
        <button type="button" className="mt-4 text-sm font-semibold underline" onClick={() => { setForm({ name: '', email: '', phone: '', message: '' }); setState('idle'); }}>
          Send another message
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white sm:p-8">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">Name<input required minLength={2} autoComplete="name" value={form.name} onChange={set('name')} className={`mt-1 font-normal ${field}`} /></label>
        <label className="block text-sm font-semibold">Email<input required type="email" autoComplete="email" value={form.email} onChange={set('email')} className={`mt-1 font-normal ${field}`} /></label>
      </div>
      <label className="block text-sm font-semibold">Phone (optional)<input type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} className={`mt-1 font-normal ${field}`} /></label>
      <label className="block text-sm font-semibold">
        How can we help?
        <textarea required rows={4} value={form.message} onChange={set('message')} className={`mt-1 font-normal ${field}`} />
      </label>
      <p className="text-xs text-slate-500 dark:text-slate-400">Please leave out private medical details. In an emergency, call your local emergency number.</p>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
      <button type="submit" disabled={state === 'sending'} className="w-full rounded-xl px-5 py-3 font-bold text-white transition hover:brightness-110 disabled:opacity-60 sm:w-auto" style={{ backgroundColor: primary }}>
        {state === 'sending' ? 'Sending...' : submitLabel}
      </button>
    </form>
  );
}
