'use client';

import React, { useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import FindBooking from '@/components/site/travel/FindBooking';
import ManageBooking from '@/components/site/travel/ManageBooking';
import TravelPage from '@/components/site/travel/Page';

/** See, pay for, change or cancel a booking. The links in every message lead here. */
export default function TrackBookingPage() {
  const { slug } = useParams() as { slug: string };
  const [token, setToken] = useState(useSearchParams().get('token') || '');
  return (
    <TravelPage narrow title={token ? 'Your booking' : 'Find your booking'} intro={token ? undefined : 'Your reference is in the message we sent when you booked.'}>
      {token ? <ManageBooking slug={slug} token={token} /> : <FindBooking slug={slug} onFound={setToken} />}
    </TravelPage>
  );
}
