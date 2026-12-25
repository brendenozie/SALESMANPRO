'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import { useStoreContext } from '@/contexts/StoreContext';
import CustomerDownloadsPanel from '@/components/site/shared/CustomerDownloadsPanel';
import SignInFirst from './SignInFirst';
import { count, money } from './academy';

const TABS = [['courses', 'My Courses'], ['sessions', 'Live Sessions'], ['marks', 'Marks'], ['certificates', 'Certificates'], ['payments', 'Payments'], ['downloads', 'Downloads'], ['profile', 'My Details']] as const;
type Tab = (typeof TABS)[number][0];
const CARD = 'rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900';
const FIELD = 'mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950';
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : '');
const PAYMENT: Record<string, string> = { COMPLETED: 'Paid', INITIATED: 'Waiting for payment', PENDING: 'Waiting for payment', FAILED: 'Not paid', CANCELLED: 'Cancelled', REFUNDED: 'Refunded' };

const Nothing = ({ children }: { children: React.ReactNode }) => <p className={`${CARD} text-center text-sm text-slate-500 dark:text-slate-400`}>{children}</p>;

/** A learner's account on the academy's website. */
export default function LearnerAccount() {
  const { status } = useSession();
  const { buildUrl } = useEditableContent();
  const { storeFormData: store } = (useStoreContext() || {}) as any;
  const asked = useSearchParams()?.get('tab') as Tab | null;
  const [tab, setTab] = useState<Tab>(TABS.some(([t]) => t === asked) ? asked! : 'courses');
  const [data, setData] = useState<any>(null);
  const [failed, setFailed] = useState('');
  const slug = store?.slug || '';
  const primary = store?.themeSettings?.primaryColor || '#1e3a8a';

  const load = React.useCallback(() => {
    setFailed('');
    fetch(`/api/site/${encodeURIComponent(slug)}/me/courses`).then(async (r) => {
      const json = await r.json();
      if (!r.ok || !json.success) throw new Error(json.message);
      setData(json.data);
    }).catch((e) => setFailed(e?.message || 'Your courses could not be loaded.'));
  }, [slug]);
  useEffect(() => { if (status === 'authenticated' && slug) load(); }, [status, slug, load]);

  if (status === 'unauthenticated') return <SignInFirst message="Sign in to see your courses, marks and certificates." />;
  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-24 pt-32 text-slate-900 dark:bg-slate-950 dark:text-white sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <EditableElement targetId="courses.account.title" label="Account title" defaultValue="My Learning">{(v) => <h1 className="font-serif text-4xl font-bold sm:text-5xl">{v}</h1>}</EditableElement>
            {data?.person?.name && <p className="mt-2 text-slate-600 dark:text-slate-300">{data.person.name}</p>}
          </div>
          <button type="button" onClick={() => signOut({ callbackUrl: buildUrl('/') })} className="text-sm font-semibold text-slate-500 underline dark:text-slate-400">Sign out</button>
        </div>
        <div role="tablist" aria-label="Account" className="mt-8 flex gap-2 overflow-x-auto pb-2">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} style={tab === id ? { backgroundColor: primary } : undefined}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${tab === id ? 'text-white' : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'}`}>{label}</button>
          ))}
        </div>

        <div className="mt-6 space-y-4">
          {failed ? <div className={`${CARD} text-center`} role="alert"><p className="text-sm">{failed}</p><button type="button" onClick={load} className="mt-3 text-sm font-bold underline">Try again</button></div>
            : !data ? <div className={`${CARD} h-40 animate-pulse`} aria-label="Loading" />
            : <Panel tab={tab} data={data} url={buildUrl} currency={store?.currency} slug={slug} primary={primary} reload={load} />}
        </div>
      </div>
    </main>
  );
}

function Panel({ tab, data, url, currency, slug, primary, reload }: { tab: Tab; data: any; url: (p: string) => string; currency?: string; slug: string; primary: string; reload: () => void }) {
  if (tab === 'courses') return (
    <>
      {data.resumeTarget && (
        <Link href={url(`/courses/learn/${data.resumeTarget.courseId}${data.resumeTarget.lessonId ? `?lessonId=${data.resumeTarget.lessonId}` : ''}`)} className="block rounded-3xl p-6 text-white" style={{ backgroundColor: primary }}>
          <span className="text-xs font-bold uppercase tracking-widest opacity-80">Continue</span>
          <span className="mt-1 block text-xl font-bold">{data.resumeTarget.courseTitle}</span>
          <span className="mt-1 block text-sm opacity-90">{data.resumeTarget.lessonTitle}</span>
        </Link>
      )}
      {data.enrolledCourses.length === 0 && <Nothing>You have not enrolled in a course yet. <Link href={url('/courses/products')} className="font-bold underline">See all courses</Link></Nothing>}
      <div className="grid gap-4 md:grid-cols-2">
        {data.enrolledCourses.map((c: any) => (
          <Link key={c.enrollmentId} href={url(`/courses/learn/${c.courseId}`)} className={`${CARD} block transition-shadow hover:shadow-lg`}>
            <span className="block text-lg font-bold">{c.title}</span>
            <span className="mt-1 block text-sm text-slate-500 dark:text-slate-400">{c.instructor}</span>
            <span className="mt-5 block h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="block h-full rounded-full" style={{ width: `${c.progress}%`, backgroundColor: primary }} /></span>
            <span className="mt-2 flex justify-between text-xs font-semibold text-slate-500 dark:text-slate-400"><span>{c.lessonsCompleted} of {count(c.totalLessons, 'lesson')}</span><span>{c.status === 'COMPLETED' ? 'Completed' : `${c.progress}%`}</span></span>
          </Link>
        ))}
      </div>
      {data.paths.length > 0 && (
        <section className="pt-6">
          <h2 className="font-serif text-2xl font-bold">Learning paths</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {data.paths.map((p: any) => {
              const known = [...data.enrolledCourses.map((c: any) => ({ id: c.courseId, title: c.title, mine: true })), ...data.catalogCourses.map((c: any) => ({ id: c.id, title: c.title, mine: false }))];
              const steps = p.courseIds.map((id: string) => known.find((k) => k.id === id)).filter(Boolean);
              return steps.length ? (
                <div key={p.id} className={CARD}>
                  <h3 className="font-bold">{p.title}</h3>
                  {p.description && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{p.description}</p>}
                  <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm">{steps.map((s: any) => <li key={s.id}><Link className="underline" href={url(s.mine ? `/courses/learn/${s.id}` : `/courses/products/${s.id}`)}>{s.title}</Link>{s.mine && ' (enrolled)'}</li>)}</ol>
                </div>
              ) : null;
            })}
          </div>
        </section>
      )}
    </>
  );
  if (tab === 'sessions') return data.sessions.length === 0 ? <Nothing>No live session is planned for your courses.</Nothing> : data.sessions.map((s: any) => (
    <div key={s.id} className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
      <div><p className="font-bold">{s.title}</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{when(s.scheduledAt)} with {s.hostName}{s.courseTitle && ` · ${s.courseTitle}`}</p></div>
      {s.meetingUrl ? <a href={s.meetingUrl} target="_blank" rel="noreferrer" className="rounded-xl px-5 py-2.5 text-sm font-bold text-white" style={{ backgroundColor: primary }}>Join</a> : <span className="text-sm text-slate-500 dark:text-slate-400">The link will be added here</span>}
    </div>
  ));
  if (tab === 'marks') return data.marks.length === 0 ? <Nothing>Your quizzes and assignments appear here after you hand them in.</Nothing> : data.marks.map((m: any) => (
    <div key={m.id} className={CARD}>
      <div className="flex flex-wrap justify-between gap-2"><p className="font-bold">{m.title}</p><p className="font-bold">{m.graded ? `${m.grade} of ${m.maxGrade}` : 'Waiting for your instructor'}</p></div>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Handed in {when(m.submittedAt)}</p>
      {m.feedback && <p className="mt-3 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">{m.feedback}</p>}
    </div>
  ));
  if (tab === 'certificates') return data.certificates.length === 0 ? <Nothing>Finish a course to earn its certificate.</Nothing> : data.certificates.map((c: any) => (
    <div key={c.id} className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
      <div><p className="font-bold">{c.courseTitle}</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{c.certificateNo} · {day(c.issuedAt)}</p></div>
      <div className="flex gap-4 text-sm font-bold"><a className="underline" href={`/api/documents/CERTIFICATE/${c.id}/pdf?download=true`}>Download PDF</a><Link className="underline" href={url(`/courses/verify?number=${encodeURIComponent(c.certificateNo)}`)}>Public link</Link></div>
    </div>
  ));
  if (tab === 'payments') return data.purchases.length === 0 ? <Nothing>You have no course payments.</Nothing> : data.purchases.map((p: any) => (
    <div key={p.id} className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
      <div><p className="font-bold">{p.course}</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{p.reference} · {day(p.createdAt)}</p></div>
      <div className="text-right"><p className="font-bold">{money(currency, p.amount)}</p><p className="text-sm text-slate-500 dark:text-slate-400">{PAYMENT[p.status] || p.status}{['FAILED', 'CANCELLED'].includes(p.status) && p.courseId && <> · <Link className="font-bold underline" href={url(`/courses/checkout?courseId=${p.courseId}`)}>Pay again</Link></>}</p></div>
    </div>
  ));
  if (tab === 'downloads') return <CustomerDownloadsPanel slug={slug} />;
  return <Details person={data.person} slug={slug} primary={primary} reload={reload} />;
}

function Details({ person, slug, primary, reload }: { person: any; slug: string; primary: string; reload: () => void }) {
  const [form, setForm] = useState({ name: person.name, phone: person.phone });
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setNote(null);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/courses`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const json = await res.json();
      setNote({ text: json.message || (res.ok ? 'Saved' : 'Your details could not be saved.'), bad: !res.ok });
      if (res.ok) reload();
    } catch { setNote({ text: 'Your details could not be saved. Check your connection.', bad: true }); }
    setSaving(false);
  };
  return (
    <form onSubmit={save} className={`${CARD} max-w-lg space-y-4`}>
      <label className="block text-sm font-semibold">Name<span className="block text-xs font-normal text-slate-500 dark:text-slate-400">Printed on certificates you earn from now on</span><input required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={FIELD} /></label>
      <label className="block text-sm font-semibold">Phone<input type="tel" maxLength={30} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={FIELD} /></label>
      <p className="text-sm text-slate-500 dark:text-slate-400">Email: {person.email}</p>
      {note && <p role={note.bad ? 'alert' : 'status'} className={`text-sm font-semibold ${note.bad ? 'text-rose-600' : 'text-emerald-600'}`}>{note.text}</p>}
      <button type="submit" disabled={saving} className="rounded-xl px-6 py-2.5 text-sm font-bold text-white disabled:opacity-50" style={{ backgroundColor: primary }}>{saving ? 'Saving...' : 'Save'}</button>
    </form>
  );
}
