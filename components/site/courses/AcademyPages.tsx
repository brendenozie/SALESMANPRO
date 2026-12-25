'use client';

/** Text pages of an academy's website. They show what the academy entered, and ask visitors to get in touch when it has not. */
import React from 'react';
import Link from 'next/link';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import { useAcademy } from './academy';

function Page({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-white px-4 pb-24 pt-32 text-slate-900 dark:bg-slate-950 dark:text-white sm:px-6">
      <div className="mx-auto max-w-3xl">
        <EditableElement targetId={`courses.${id}.title`} label="Page title" defaultValue={title}>{(v) => <h1 className="font-serif text-4xl font-bold sm:text-5xl">{v}</h1>}</EditableElement>
        <div className="mt-8 space-y-6 leading-relaxed text-slate-600 dark:text-slate-300">{children}</div>
      </div>
    </main>
  );
}
const useStoreData = () => ((useStoreContext() || {}) as any).storeFormData || {};
const LINK = 'font-semibold text-slate-900 underline dark:text-white';

function Ask() {
  const { buildUrl } = useEditableContent();
  return <p><Link href={buildUrl('/courses/contact')} className={LINK}>Contact us</Link> and we will help you.</p>;
}

export function AcademyAbout() {
  const store = useStoreData();
  const academy = useAcademy(store);
  const intro = store.description || `${store.name || 'We'} teaches practical courses online.`;
  return (
    <Page id="about" title={`About ${store.name || 'Us'}`}>
      <EditableElement targetId="courses.about.text" label="About text" type="textarea" defaultValue={intro}>{(v) => <p className="whitespace-pre-line text-lg">{v}</p>}</EditableElement>
      <EditableElement targetId="courses.about.how" label="How it works" type="textarea" defaultValue={'Open a course to see every lesson in it.\nEnrol, and start the same day on your phone or computer.\nAsk your instructor when you are stuck, and download a certificate when you finish.'}>
        {(v) => <ol className="list-decimal space-y-2 pl-5">{String(v).split('\n').filter(Boolean).map((line, i) => <li key={i}>{line}</li>)}</ol>}
      </EditableElement>
      <p className="pt-4"><Link href={academy?.catalogueUrl || '/courses/products'} className="inline-block rounded-xl px-6 py-3 text-sm font-bold text-white" style={{ backgroundColor: store.themeSettings?.primaryColor || '#1e3a8a' }}>See all courses</Link></p>
    </Page>
  );
}

export function AcademyHelp() {
  const store = useStoreData();
  const { buildUrl } = useEditableContent();
  const faqs: Array<{ question: string; answer: string }> = Array.isArray(store.faqs) ? store.faqs : [];
  return (
    <Page id="help" title="Help">
      <ul className="grid gap-3 sm:grid-cols-2">
        {[['My courses and certificates', '/courses/profile'], ['Payments', '/courses/profile?tab=payments'], ['Check a certificate', '/courses/verify'], ['Contact us', '/courses/contact']].map(([label, path]) => (
          <li key={path}><Link href={buildUrl(path)} className="block rounded-2xl border border-slate-200 p-5 font-bold text-slate-900 hover:border-slate-400 dark:border-slate-800 dark:text-white">{label}</Link></li>
        ))}
      </ul>
      {faqs.length > 0 && <div className="divide-y divide-slate-200 dark:divide-slate-800">{faqs.map((f) => <details key={f.question} className="py-4"><summary className="cursor-pointer font-bold text-slate-900 dark:text-white">{f.question}</summary><p className="mt-2 whitespace-pre-line">{f.answer}</p></details>)}</div>}
    </Page>
  );
}

const POLICY = { privacy: ['Privacy Policy', /priva/i], terms: ['Terms of Service', /term/i], returns: ['Refunds', /refund|return/i] } as const;
export function AcademyPolicy({ kind }: { kind: keyof typeof POLICY }) {
  const store = useStoreData();
  const [title, match] = POLICY[kind];
  const list: any[] = [store.policies, store.Policy].flat().filter(Boolean);
  const policy = list.find((p) => match.test(`${p.type || ''} ${p.title || ''}`) && p.content);
  return (
    <Page id={kind} title={title}>
      <EditableElement targetId={`courses.${kind}.text`} label={`${title} text`} type="textarea" defaultValue={policy?.content || ''}>
        {(v) => (String(v || '').trim() ? <div className="whitespace-pre-line">{v}</div> : <p>{store.name || 'This academy'} has not published this page yet.</p>)}
      </EditableElement>
      <Ask />
    </Page>
  );
}
