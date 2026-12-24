'use client';

import React, { useState } from 'react';
import { useSession } from 'next-auth/react';
import type { PublicPlan } from '@/lib/fitness/publicFitness';
import { Dialog, ERROR, formatMoney, goToSignIn, MUTED, planLength, PRIMARY, SECONDARY, send, useStoreHref } from './ui';
import { firstMethod, PayFields, PaymentProgress, type Method, type StartedPayment } from './Pay';

/** Review, accept, pay. Used for a first membership and for renewing. */
export default function JoinDialog({ slug, plan, methods, onClose }: { slug: string; plan: PublicPlan; methods: { card: boolean; mpesa: boolean }; onClose: () => void }) {
  const { status } = useSession();
  const href = useStoreHref(slug);
  const [method, setMethod] = useState<Method | null>(firstMethod(methods));
  const [phone, setPhone] = useState('');
  const [terms, setTerms] = useState(false);
  const [autoRenew, setAutoRenew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [payment, setPayment] = useState<StartedPayment | null>(null);
  const [active, setActive] = useState(false);
  const free = plan.price <= 0;

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await send(`/api/site/${encodeURIComponent(slug)}/fitness/memberships`, { planId: plan.id, method: free ? undefined : method, phone, autoRenew, acceptTerms: terms });
      if (r.data.activated) setActive(true);
      else setPayment(r.data.payment);
    } catch (err: any) {
      if (err.status === 401) return goToSignIn();
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={plan.name} onClose={onClose}>
      {payment ? <PaymentProgress slug={slug} payment={payment} done={`Your ${plan.name} membership is active. Your entry code is in your account.`} onRetry={() => setPayment(null)} />
        : active ? <div role="status" className="space-y-4"><p>Your membership is active. Your entry code is in your account.</p><a href={href('/fitness/profile')} className={PRIMARY}>Open my account</a></div>
          : (
            <form onSubmit={join} className="space-y-5">
              <p><span className="text-3xl font-black">{free ? 'Free' : formatMoney(plan.currency, plan.price)}</span> <span className={MUTED}>{planLength(plan)}</span></p>
              {plan.description && <p className={MUTED}>{plan.description}</p>}
              {status !== 'authenticated' ? (
                <div className="space-y-3">
                  <p>Sign in or create an account first, so we know whose membership it is.</p>
                  <div className="flex flex-wrap gap-3">
                    <button type="button" onClick={() => goToSignIn()} className={PRIMARY}>Sign in</button>
                    <button type="button" onClick={() => goToSignIn('signup')} className={SECONDARY}>Create an account</button>
                  </div>
                </div>
              ) : (
                <>
                  {!free && <PayFields methods={methods} method={method} setMethod={setMethod} phone={phone} setPhone={setPhone} />}
                  {!free && methods.mpesa && (
                    <label className="flex items-start gap-3"><input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--gym)]" /><span className="text-sm">Ask me to renew by M-Pesa when it ends. Nothing is taken without your PIN.</span></label>
                  )}
                  <label className="flex items-start gap-3"><input required type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--gym)]" /><span className="text-sm">I accept the <a className="underline" target="_blank" rel="noreferrer" href={href('/fitness/termsofservice')}>membership terms</a>.</span></label>
                  {error && <p role="alert" className={ERROR}>{error}</p>}
                  <button type="submit" disabled={busy || (!free && !method)} className={`${PRIMARY} w-full`}>{busy ? 'One moment…' : free ? 'Start' : `Pay ${formatMoney(plan.currency, plan.price)}`}</button>
                </>
              )}
            </form>
          )}
    </Dialog>
  );
}
