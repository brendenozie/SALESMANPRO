'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ERROR, FIELD, formatMoney, LABEL, MUTED, PRIMARY, SECONDARY, send, useStoreHref } from './ui';

export type Method = 'MPESA' | 'PAYSTACK';
export interface StartedPayment { method: Method; reference: string; amount: number; currency: string; authorizationUrl?: string; message?: string }

/** Which way to pay, and the M-Pesa number. Shows only what the gym has set up. */
export function PayFields({ methods, method, setMethod, phone, setPhone }: { methods: { card: boolean; mpesa: boolean }; method: Method | null; setMethod: (m: Method) => void; phone: string; setPhone: (v: string) => void }) {
  const options = [methods.mpesa && (['MPESA', 'M-Pesa'] as const), methods.card && (['PAYSTACK', 'Card'] as const)].filter(Boolean) as Array<readonly [Method, string]>;
  if (!options.length) return <p className={MUTED}>This gym does not take payments online yet. Please pay at the desk.</p>;
  return (
    <fieldset className="space-y-4">
      <legend className={LABEL}>How would you like to pay?</legend>
      <div className="flex flex-wrap gap-3">
        {options.map(([id, label]) => (
          <label key={id} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-3 font-semibold ${method === id ? 'border-[var(--gym)] ring-2 ring-[var(--gym)]' : 'border-neutral-300 dark:border-neutral-700'}`}>
            <input type="radio" name="gym-pay" checked={method === id} onChange={() => setMethod(id)} className="accent-[var(--gym)]" />{label}
          </label>
        ))}
      </div>
      {method === 'MPESA' && (
        <label className="block"><span className={LABEL}>M-Pesa number</span><input required type="tel" autoComplete="tel" placeholder="0712 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} className={FIELD} /></label>
      )}
    </fieldset>
  );
}

export const firstMethod = (methods?: { card: boolean; mpesa: boolean } | null): Method | null => (methods?.mpesa ? 'MPESA' : methods?.card ? 'PAYSTACK' : null);

/** Waits for the gateway's answer. Nothing is called paid until the server says so. */
export function PaymentProgress({ slug, payment, done, onRetry }: { slug: string; payment: StartedPayment; done: string; onRetry: () => void }) {
  const href = useStoreHref(slug);
  const [state, setState] = useState<{ status: 'PENDING' | 'PAID' | 'FAILED'; message: string }>({ status: 'PENDING', message: '' });
  const [slow, setSlow] = useState(false);
  const tries = useRef(0);
  useEffect(() => {
    if (payment.method === 'PAYSTACK' && payment.authorizationUrl) { window.location.href = payment.authorizationUrl; return; }
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      const r = await send(`/api/site/${encodeURIComponent(slug)}/fitness/payments/verify`, { reference: payment.reference }).catch(() => null);
      if (!live) return;
      if (r && r.data.status !== 'PENDING') return setState({ status: r.data.status, message: r.message });
      if (++tries.current >= 30) return setSlow(true);
      timer = setTimeout(ask, 4000);
    };
    timer = setTimeout(ask, 4000);
    return () => { live = false; clearTimeout(timer); };
  }, [payment, slug]);

  if (payment.method === 'PAYSTACK') return <p role="status">Taking you to the secure payment page…</p>;
  if (state.status === 'PAID') {
    return (
      <div role="status" className="space-y-4 text-center">
        <h3 className="text-xl font-black">Payment received</h3>
        <p className={MUTED}>{done}</p>
        <a href={href('/fitness/profile')} className={PRIMARY}>Open my account</a>
      </div>
    );
  }
  if (state.status === 'FAILED') return <div className="space-y-4"><p role="alert" className={ERROR}>{state.message}</p><button type="button" onClick={onRetry} className={PRIMARY}>Try again</button></div>;
  return (
    <div role="status" className="space-y-3 text-center">
      <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-neutral-200 border-t-[var(--gym)] motion-reduce:animate-none dark:border-neutral-700" />
      <h3 className="text-xl font-black">Check your phone</h3>
      <p className={MUTED}>Enter your M-Pesa PIN to pay {formatMoney(payment.currency, payment.amount)}.</p>
      {slow && (
        <div className="space-y-3 pt-2">
          <p className={MUTED}>We have not heard from M-Pesa yet. If you paid, your account will show it shortly. We will message you too.</p>
          <a href={href('/fitness/profile')} className={SECONDARY}>Open my account</a>
        </div>
      )}
    </div>
  );
}
