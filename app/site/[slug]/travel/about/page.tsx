'use client';

import React from 'react';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/contexts/EditableContentContext';
import MeetAgents from '@/components/site/layouts/TravelLayout/body/components/MeetAgentsSection';
import { useStoreHref } from '@/components/site/layouts/TravelLayout/shared';
import TravelPage from '@/components/site/travel/Page';
import { PRIMARY, SECONDARY } from '@/components/site/travel/ui';

/** The business in its own words. Nothing is claimed for it. */
export default function AboutPage() {
  const store = (useStoreContext().storeFormData || {}) as any;
  const href = useStoreHref();
  const values = ((store.CoreValues || []) as any[]).filter((v) => v?.title || v?.name);
  return (
    <>
      <TravelPage title={`About ${store.name || 'us'}`}>
        <EditableElement targetId="travel.about.story" label="Your story" type="textarea" defaultValue={store.description || `${store.name || 'We'} would love to plan your next trip.`}>
          {(val) => <p className="max-w-3xl whitespace-pre-line text-lg leading-relaxed text-slate-700 dark:text-slate-200">{val}</p>}
        </EditableElement>
        {values.length > 0 && <ul className="mt-12 grid gap-6 md:grid-cols-3">{values.map((v, i) => <li key={v.id || i} className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"><h2 className="font-serif text-xl font-bold">{v.title || v.name}</h2>{v.description && <p className="mt-2 text-slate-600 dark:text-slate-300">{v.description}</p>}</li>)}</ul>}
        <div className="mt-10 flex flex-wrap gap-4"><a href={href('/travel/listings')} className={PRIMARY}>See our trips</a><a href={href('/travel/contact')} className={SECONDARY}>Contact us</a></div>
      </TravelPage>
      <MeetAgents experts={store.Expert} />
    </>
  );
}
