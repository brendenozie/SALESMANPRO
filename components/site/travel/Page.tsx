import React from 'react';

/** The frame of a travel page: room for the header, and the site's light and dark colours. */
export default function TravelPage({ title, intro, narrow, children }: { title: string; intro?: string; narrow?: boolean; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-20 pt-32 text-slate-900 dark:bg-slate-950 dark:text-white sm:px-6">
      <div className={`mx-auto ${narrow ? 'max-w-3xl' : 'max-w-7xl'}`}>
        <h1 className="font-serif text-4xl font-bold sm:text-5xl">{title}</h1>
        {intro && <p className="mt-3 max-w-2xl text-lg text-slate-600 dark:text-slate-300">{intro}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}
