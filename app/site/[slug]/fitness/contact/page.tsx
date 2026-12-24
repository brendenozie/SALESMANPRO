'use client';

import React from 'react';
import { useSearchParams } from 'next/navigation';
import { useStoreContext } from '@/contexts/StoreContext';
import EnquiryForm from '@/components/site/fitness/EnquiryForm';
import GymPage from '@/components/site/fitness/Page';
import { CARD, useGym } from '@/components/site/fitness/ui';

export default function ContactPage() {
  const store = (useStoreContext().storeFormData || {}) as any;
  const about = useSearchParams()?.get('about')?.slice(0, 100) || undefined;
  const { gym } = useGym(store.slug);
  const link = 'font-bold underline underline-offset-4';
  return (
    <GymPage id="contact" title="Contact us" intro="Ask about a first visit, a class or a membership.">
      <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
        <div className={CARD}><EnquiryForm interest={about} /></div>
        <div className="space-y-6 text-lg">
          <ul className="space-y-2">
            {store.contactPhone && <li><a className={link} href={`tel:${store.contactPhone}`}>{store.contactPhone}</a></li>}
            {store.contactEmail && <li><a className={link} href={`mailto:${store.contactEmail}`}>{store.contactEmail}</a></li>}
            {store.address && <li>{store.address}</li>}
          </ul>
          {(gym?.branches || []).map((b) => <div key={b.id}><h2 className="font-black uppercase italic">{b.name}</h2>{b.address && <p>{b.address}</p>}{b.openHours && <p>Open {b.openHours}</p>}</div>)}
        </div>
      </div>
    </GymPage>
  );
}
