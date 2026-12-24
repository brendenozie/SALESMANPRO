'use client';

import React from 'react';
import Link from 'next/link';
import { EditableElement } from '@/contexts/EditableContentContext';
import { useDealership } from '@/components/site/automotive/hooks';
import { CARD, listingsUrl, PAGE, PRIMARY, SECONDARY, WIDTH } from '@/components/site/automotive/ui';

/** The dealership in its own words. Nothing is claimed for it. */
export default function AboutPage() {
  const { name, store } = useDealership();
  const values = ((store.CoreValues || []) as any[]).filter((v) => v?.title || v?.name);
  const branches = ((store.addresses || []) as any[]).filter((a) => a?.address);
  return (
    <div className={PAGE}>
      <div className={`${WIDTH} py-10`}>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">About {name}</h1>
        <EditableElement targetId="automotive.about.story" label="Your story" type="textarea" defaultValue={store.description || `Visit ${name} or send us a message. We are happy to help you find a vehicle.`}>
          {(val) => <p className="mt-6 max-w-3xl whitespace-pre-line text-lg leading-relaxed text-slate-700 dark:text-slate-300">{val}</p>}
        </EditableElement>
        {values.length > 0 && <ul className="mt-12 grid gap-6 md:grid-cols-3">{values.map((v, i) => <li key={v.id || i} className={`${CARD} p-6`}><h2 className="text-lg font-bold">{v.title || v.name}</h2>{v.description && <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{v.description}</p>}</li>)}</ul>}
        {branches.length > 0 && <><h2 className="mt-12 text-2xl font-bold">Where to find us</h2><ul className="mt-6 grid gap-6 md:grid-cols-3">{branches.map((b, i) => <li key={b.id || i} className={`${CARD} p-6 text-sm`}>{b.label && <p className="font-bold">{b.label}</p>}<p className="mt-1">{b.address}</p>{b.contactPhone && <a className="mt-2 block font-semibold underline" href={`tel:${b.contactPhone}`}>{b.contactPhone}</a>}</li>)}</ul></>}
        <div className="mt-10 flex flex-wrap gap-3"><Link href={listingsUrl()} className={PRIMARY}>See our vehicles</Link><Link href="/automotive/contact" className={SECONDARY}>Contact us</Link></div>
      </div>
    </div>
  );
}
