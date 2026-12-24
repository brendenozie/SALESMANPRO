'use client';

import React, { useState } from 'react';
import { EditableElement } from '@/components/site/EditableElement';
import { SectionShell, mediaText, usePrimaryColor, type SectionTextProps } from '../../../shared';

/** Adds the visitor to the store's newsletter list. */
export default function NewsletterSignup({ slug, title, subtitle, buttonText }: SectionTextProps & { slug?: string; buttonText?: string }) {
  const primary = usePrimaryColor();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<{ status: 'idle' | 'sending' | 'done' | 'error'; message: string }>({ status: 'idle', message: '' });
  const heading = mediaText(title, 'Never miss a release');
  const intro = mediaText(subtitle, 'Get new videos, stories and episodes by email. Unsubscribe whenever you like.');
  const button = mediaText(buttonText, 'Subscribe');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug) return;
    setState({ status: 'sending', message: '' });
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/newsletter/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), consentSource: 'media_home' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || data.error || 'We could not subscribe you. Please try again.');
      setEmail('');
      setState({ status: 'done', message: 'You are subscribed.' });
    } catch (err: any) {
      setState({ status: 'error', message: err?.message || 'We could not subscribe you. Please try again.' });
    }
  };

  return (
    <SectionShell tinted>
      <div className="mx-auto max-w-2xl text-center">
        <EditableElement targetId="home.newsletter.title" componentKey="NewsletterSignup" elementKey="title" label="Newsletter title" defaultValue={heading}>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">{heading}</h2>
        </EditableElement>
        <EditableElement targetId="home.newsletter.description" componentKey="NewsletterSignup" elementKey="subtitle" label="Newsletter text" type="textarea" defaultValue={intro}>
          <p className="mt-2 text-slate-600 dark:text-slate-400">{intro}</p>
        </EditableElement>
        <form onSubmit={submit} className="mt-6 flex flex-col gap-3 sm:flex-row">
          <input
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label="Email address"
            placeholder="Email address"
            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder-slate-400"
          />
          <button type="submit" disabled={state.status === 'sending'} className="rounded-lg px-6 py-3 font-semibold text-white hover:brightness-110 disabled:opacity-60" style={{ backgroundColor: primary }}>
            {state.status === 'sending' ? (
              'Subscribing...'
            ) : (
              <EditableElement targetId="home.newsletter.buttonText" componentKey="NewsletterSignup" elementKey="buttonText" label="Newsletter button" defaultValue={button} inline>
                <span>{button}</span>
              </EditableElement>
            )}
          </button>
        </form>
        {state.message && (
          <p role={state.status === 'error' ? 'alert' : 'status'} className={`mt-3 text-sm ${state.status === 'error' ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
            {state.message}
          </p>
        )}
      </div>
    </SectionShell>
  );
}
