'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useParams, useSearchParams } from 'next/navigation';
import CustomerDownloadsPanel from '@/components/site/shared/CustomerDownloadsPanel';
import GymPage from '@/components/site/fitness/Page';
import FeedbackForm from '@/components/site/fitness/FeedbackForm';
import { ERROR, goToSignIn, PRIMARY, send, useStoreHref } from '@/components/site/fitness/ui';
import Sidebar, { type View } from './components/dashboard/sideBar';
import DashboardView from './components/dashboard/Views/DashboardView';
import MessagesView from './components/dashboard/Views/MessagesView';
import PaymentsView from './components/dashboard/Views/PaymentsView';
import ProgramsView from './components/dashboard/Views/ProgramsView';
import SettingsView from './components/dashboard/Views/SettingsView';
import WorkoutsView from './components/dashboard/Views/WorkoutsView';

function Account() {
  const { data: session, status } = useSession();
  const slug = String((useParams() as any)?.slug || '');
  const search = useSearchParams();
  const href = useStoreHref(slug);
  const [view, setView] = useState<View>('dashboard');
  const [data, setData] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const base = `/api/site/${encodeURIComponent(slug)}/me`;
      const [fitness, person] = await Promise.all([fetch(`${base}/fitness`), fetch(`${base}/profile`)]);
      if (!fitness.ok) throw new Error();
      setData(await fitness.json());
      if (person.ok) setProfile(await person.json());
      setError('');
    } catch { setError('Your account could not be loaded. Please refresh the page.'); }
  }, [slug]);
  useEffect(() => { if (status === 'authenticated') void load(); }, [status, load]);

  // Back from the card page: ask the gateway, not the address bar, whether it was paid.
  const reference = search?.get('reference') || search?.get('trxref') || '';
  useEffect(() => {
    if (status !== 'authenticated' || !reference) return;
    send(`/api/site/${encodeURIComponent(slug)}/fitness/payments/verify`, { reference }).then((r) => { setNote(r.message); void load(); }, () => {});
  }, [status, reference, slug, load]);

  if (status === 'unauthenticated') return <div className="space-y-4"><p className="text-lg">Sign in to see your membership, bookings and payments.</p><button type="button" onClick={() => goToSignIn()} className={PRIMARY}>Sign in</button></div>;
  if (error) return <p role="alert" className={ERROR}>{error}</p>;
  if (!data) return <p role="status">Loading your account…</p>;
  const user = { name: profile?.name || session?.user?.name || 'Member', email: profile?.email || session?.user?.email || '', phone: profile?.phone || null };
  const been = (data.checkIns || []).length > 0 || (data.bookings || []).some((b: any) => ['ATTENDED', 'COMPLETED'].includes(b.status));

  return (
    <div className="grid gap-10 lg:grid-cols-[14rem_1fr]">
      <div className="print:hidden"><Sidebar activeView={view} setActiveView={setView} home={href('/')} /></div>
      <div className="min-w-0 space-y-10">
        {note && <p role="status" className="rounded-xl bg-neutral-100 px-4 py-3 font-semibold dark:bg-neutral-900">{note}</p>}
        {view === 'dashboard' && <><DashboardView data={data} slug={slug} onRefresh={load} openMessages={() => setView('messages')} />{been && <FeedbackForm slug={slug} />}</>}
        {view === 'payments' && <PaymentsView payments={data.payments || []} member={user.name} />}
        {view === 'workouts' && <WorkoutsView trainingPlans={data.trainingPlans || []} slug={slug} />}
        {view === 'programs' && <><ProgramsView programs={data.items || []} slug={slug} /><CustomerDownloadsPanel slug={slug} /></>}
        {view === 'messages' && <MessagesView slug={slug} user={user} messages={data.messages || []} onSent={load} />}
        {view === 'settings' && <SettingsView user={profile} slug={slug} memberships={data.memberships || []} onSaved={load} />}
      </div>
    </div>
  );
}

export default function FitnessAccountPage() {
  return <GymPage id="account" title="My account"><Suspense fallback={<p role="status">Loading your account…</p>}><Account /></Suspense></GymPage>;
}
