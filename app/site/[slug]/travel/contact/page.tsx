'use client';

import React from 'react';
import { useSearchParams } from 'next/navigation';
import { useStoreContext } from '@/contexts/StoreContext';
import EnquiryForm from '@/components/site/travel/EnquiryForm';
import TravelPage from '@/components/site/travel/Page';
import { CARD } from '@/components/site/travel/ui';

export default function ContactPage() {
  const store = (useStoreContext().storeFormData || {}) as any;
  const about = useSearchParams().get('about')?.slice(0, 200) || undefined;
  const link = 'font-semibold text-indigo-600 hover:underline dark:text-indigo-400';
  return (
    <TravelPage narrow title="Contact us" intro="Ask about a trip, a date or a journey made for you.">
      <div className={CARD}><EnquiryForm about={about} /></div>
      <ul className="mt-8 space-y-2">
        {store.contactPhone && <li><a className={link} href={`tel:${store.contactPhone}`}>{store.contactPhone}</a></li>}
        {store.contactEmail && <li><a className={link} href={`mailto:${store.contactEmail}`}>{store.contactEmail}</a></li>}
        {store.address && <li>{store.address}</li>}
      </ul>
    </TravelPage>
  );
}
