'use client';

import React from 'react';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/contexts/EditableContentContext';

export const card = 'rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900';
export const field = 'w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-slate-300';
export const label = 'mb-1.5 block text-sm font-bold text-slate-700 dark:text-slate-200';
export const quiet = 'inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800';
export const solid = 'inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-black text-slate-950 transition hover:brightness-105 disabled:opacity-50';

export function useBrand() {
  const { storeFormData } = useStoreContext();
  const store = (storeFormData || {}) as any;
  return { store, slug: (store.slug || '') as string, primary: (store.themeSettings?.primaryColor || '#f7941d') as string };
}

/** Text the business can change in the website builder. `id` is the page and place, such as "book.title". */
export function Words({ id, children, long }: { id: string; children: string; long?: boolean }) {
  return (
    <EditableElement targetId={`delivery.logistics.${id}`} componentKey="LogisticsPages" elementKey={id} label={id.replace(/[.]/g, ' ')} defaultValue={children} type={long ? 'textarea' : 'text'} inline>
      {(value: any) => <span className="whitespace-pre-line">{value || children}</span>}
    </EditableElement>
  );
}

export function LogisticsPage({ id, title, intro, wide, children }: { id: string; title: string; intro?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 sm:py-16">
      <div className={`mx-auto ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}>
        <header className="mb-8">
          <h1 className="text-3xl font-black uppercase italic tracking-tight sm:text-5xl"><Words id={`${id}.title`}>{title}</Words></h1>
          {intro && <p className="mt-3 max-w-2xl text-base text-slate-600 dark:text-slate-300"><Words id={`${id}.intro`} long>{intro}</Words></p>}
        </header>
        {children}
      </div>
    </main>
  );
}

export const Problem = ({ children }: { children: React.ReactNode }) => (children ? <p role="alert" className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{children}</p> : null);
export const Good = ({ children }: { children: React.ReactNode }) => (children ? <p role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">{children}</p> : null);
