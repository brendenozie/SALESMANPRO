'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import FindBooking from '@/components/site/travel/FindBooking';
import ManageBooking from '@/components/site/travel/ManageBooking';
import TravelPage from '@/components/site/travel/Page';
import { send } from '@/components/site/travel/ui';

/** Where a customer lands after booking, and after paying by card. */
export default function TravelCheckoutPage() {
  const { slug } = useParams() as { slug: string };
  const query = useSearchParams();
  const reference = query.get('reference') || query.get('trxref');
  const [token, setToken] = useState(query.get('token') || '');
  const [checking, setChecking] = useState(Boolean(token && reference));
  const [problem, setProblem] = useState(query.get('unpaid') ? 'Your places are kept, but the payment could not be started. You can try again below.' : '');

  useEffect(() => {
    if (!token || !reference) return;
    send(`/api/site/${encodeURIComponent(slug)}/travel/bookings/verify`, { token, reference })
      .catch((err) => setProblem(err.message))
      .finally(() => setChecking(false));
  }, [slug, token, reference]);

  return (
    <TravelPage narrow title={token ? 'Your booking' : 'Find your booking'}>
      {checking ? <p role="status" className="text-lg">Checking your payment…</p> : token ? <ManageBooking slug={slug} token={token} watch problem={problem} /> : <FindBooking slug={slug} onFound={setToken} />}
    </TravelPage>
  );
}
