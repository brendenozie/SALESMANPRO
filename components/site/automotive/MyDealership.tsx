'use client';

import React from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { signOut, useSession } from 'next-auth/react';
import { goToSignIn } from '@/components/site/healthcare/signIn';
import CustomerDownloadsPanel from '@/components/site/shared/CustomerDownloadsPanel';
import { CARD, formatPrice, listingsUrl, PAGE, PRIMARY, SECONDARY, WIDTH } from './ui';
import { useDealership, useSavedVehicles, useVehicles } from './hooks';
import VehicleCard from './VehicleCard';

const GOOD = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300';
const WAIT = 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300';
const OVER = 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
const DEAL: Record<string, [string, string]> = { Pending: ['Waiting for us to confirm', WAIT], Accepted: ['Confirmed. The vehicle is held for you', GOOD], Closed: ['Completed', GOOD], Rejected: ['Cancelled', OVER] };
const VISIT: Record<string, [string, string]> = { Requested: ['Waiting for us to confirm', WAIT], Scheduled: ['Confirmed', GOOD], Completed: ['Completed', OVER], Canceled: ['Cancelled', OVER], No_Show: ['Missed', OVER] };
const ASKED: Record<string, [string, string]> = { RECEIVED: ['We have it', WAIT], ANSWERED: ['Answered', GOOD], CLOSED: ['Closed', OVER] };
const VALUED: Record<string, [string, string]> = { PENDING: ['Being valued', WAIT], APPROVED: ['Approved', GOOD], APPLIED: ['Used in your purchase', GOOD], DECLINED: ['Declined', OVER] };
const LOAN: Record<string, [string, string]> = { SUBMITTED: ['We have it', WAIT], UNDER_REVIEW: ['With the lender', WAIT], APPROVED: ['Approved', GOOD], DECLINED: ['Not approved', OVER] };
const KIND: Record<string, string> = { ENQUIRY: 'Question', QUOTE: 'Quote request', TRADE_IN: 'Trade-in', FINANCING: 'Financing request' };

const Badge = ({ is }: { is?: [string, string] }) => (is ? <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${is[1]}`}>{is[0]}</span> : null);
const when = (d: string) => new Date(d).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Everything between a signed-in customer and the dealership, with what the dealership wrote back. */
export default function MyDealership() {
  const { slug, name } = useDealership();
  const { data: session, status } = useSession();
  const { ids } = useSavedVehicles();
  const saved = useVehicles(ids.length ? { ids: ids.join(',') } : null);
  const { data, error } = useSWR(status === 'authenticated' && slug ? `/api/site/${slug}/me/automotive` : null, async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Your account could not be loaded. Please try again.');
    return res.json();
  }, { refreshInterval: 60_000 });
  const nothing = data && !data.deals.length && !data.showings.length && !data.inquiries.length && !data.quotations.length && !data.serviceBookings.length;

  return (
    <div className={PAGE}>
      <div className={`${WIDTH} space-y-10 py-10`}>
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div><h1 className="text-3xl font-extrabold">My account</h1><p className="mt-1 text-slate-600 dark:text-slate-400">{session?.user ? session.user.email : `Follow your requests to ${name}.`}</p></div>
          {session?.user && <button type="button" className={SECONDARY} onClick={() => signOut({ callbackUrl: '/' })}>Sign out</button>}
        </header>
        {status === 'unauthenticated' && (
          <div className={`${CARD} p-6`}>
            <p className="max-w-xl text-sm">Sign in with the email address you gave us to see your test drives, reservations and our replies. We also send every update to you by message.</p>
            <div className="mt-4 flex flex-wrap gap-3"><button type="button" className={PRIMARY} onClick={() => goToSignIn('signin', '/automotive/profile')}>Sign in</button><button type="button" className={SECONDARY} onClick={() => goToSignIn('signup', '/automotive/profile')}>Create an account</button></div>
          </div>
        )}
        {error && <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error.message}</p>}
        {status === 'authenticated' && !data && !error && <p role="status">Loading…</p>}
        {nothing && <div className={`${CARD} p-6`}><p>You have not contacted us from this account yet.</p><Link href={listingsUrl()} className={`${PRIMARY} mt-4`}>See our vehicles</Link></div>}

        {data?.deals.length > 0 && <Group title="Reservations and purchases">{data.deals.map((d: any) => (
          <Item key={d.id} title={d.vehicleName} badge={DEAL[d.status]} messages={d.messages} meta={`${d.kind === 'RESERVATION' ? 'Reservation' : 'Offer'}${d.reference ? ` ${d.reference}` : ''}`}>
            <p>{formatPrice(d.amount, data.currency)}{d.paid > 0 && ` · paid ${formatPrice(d.paid, data.currency)}`}{['Accepted', 'Closed'].includes(d.status) && d.balance > 0 && ` · balance ${formatPrice(d.balance, data.currency)}`}</p>
          </Item>
        ))}</Group>}
        {data?.showings.length > 0 && <Group title="Test drives">{data.showings.map((s: any) => (
          <Item key={s.id} title={s.vehicleName} badge={VISIT[s.status]} messages={s.messages} meta={when(s.dateTime)}>{s.agentName && <p>You will meet {s.agentName}</p>}</Item>
        ))}</Group>}
        {data?.inquiries.length > 0 && <Group title="Questions and requests">{data.inquiries.map((i: any) => (
          <Item key={i.id} title={i.vehicleName || KIND[i.kind] || 'Question'} badge={i.tradeIn ? VALUED[i.tradeIn.status] : i.financing ? LOAN[i.financing.status] : ASKED[i.status]} messages={i.messages} meta={`${KIND[i.kind] || 'Question'}, ${new Date(i.receivedAt).toLocaleDateString()}`}>
            <p className="whitespace-pre-line">{i.message}</p>
            {i.tradeIn?.appraisedValue > 0 && i.tradeIn.status !== 'DECLINED' && <p className="font-semibold">Our estimate: {formatPrice(i.tradeIn.appraisedValue, data.currency)}</p>}
          </Item>
        ))}</Group>}
        {data?.serviceBookings.length > 0 && <Group title="Workshop and rentals">{data.serviceBookings.map((b: any) => <Item key={b.id} title={b.notes || b.bookingReference} meta={`${new Date(b.bookingDate).toLocaleDateString()} ${b.startTime} · ${b.bookingReference}`} badge={[String(b.status).charAt(0) + String(b.status).slice(1).toLowerCase().replace(/_/g, ' '), ['CONFIRMED', 'COMPLETED'].includes(b.status) ? GOOD : WAIT]} />)}</Group>}
        {data?.quotations.length > 0 && <Group title="Quotations">{data.quotations.map((q: any) => <Item key={q.id} title={q.quotationNumber} meta={new Date(q.issueDate).toLocaleDateString()} badge={[String(q.status).charAt(0) + String(q.status).slice(1).toLowerCase(), WAIT]}><p>{formatPrice(q.totalAmount, q.currency || data.currency)}</p></Item>)}</Group>}

        <section><h2 className="mb-4 text-xl font-bold">Saved vehicles</h2>
          {saved.vehicles.length && ids.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{saved.vehicles.filter((v) => ids.includes(v.id)).map((v) => <VehicleCard key={v.id} vehicle={v} />)}</div> : <p className="text-sm text-slate-600 dark:text-slate-400">Choose the heart on a vehicle to keep it here.</p>}
        </section>
        {session?.user && slug && <CustomerDownloadsPanel slug={slug} hideWhenEmpty className="rounded-2xl bg-slate-50 p-6" />}
      </div>
    </div>
  );
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <section><h2 className="mb-4 text-xl font-bold">{title}</h2><ul className="grid gap-4 lg:grid-cols-2">{children}</ul></section>;
function Item({ title, meta, badge, messages = [], children }: { title: string; meta: string; badge?: [string, string]; messages?: { text: string; at: string }[]; children?: React.ReactNode }) {
  return (
    <li className={`${CARD} space-y-2 p-5 text-sm`}>
      <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-base font-bold">{title}</h3><Badge is={badge} /></div>
      <p className="text-slate-600 dark:text-slate-400">{meta}</p>
      {children}
      {messages.length > 0 && <details className="pt-1"><summary className="cursor-pointer font-semibold">Messages from us ({messages.length})</summary><ol className="mt-2 space-y-2">{messages.map((m, i) => <li key={i} className="rounded-xl bg-slate-100 p-3 dark:bg-slate-950"><p className="text-xs text-slate-600 dark:text-slate-400">{new Date(m.at).toLocaleString()}</p><p className="whitespace-pre-line">{m.text}</p></li>)}</ol></details>}
    </li>
  );
}
