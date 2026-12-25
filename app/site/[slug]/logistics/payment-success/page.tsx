'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useStoreUrl } from '@/components/site/services/useServiceBooking';
import { card, LogisticsPage, solid, useBrand } from '@/components/site/logistics/ui';

/** Where a gateway may send the customer back. The address proves nothing, so this points to the booking's true state. */
function PaymentReturn() {
  const query = useSearchParams();
  const storeUrl = useStoreUrl();
  const { primary } = useBrand();
  const tracking = query.get('tracking') || query.get('trackingNumber') || '';
  return (
    <LogisticsPage id="paymentReturn" title="Checking your payment">
      <div className={`${card} p-7`}>
        <p>Your booking confirms itself as soon as the payment reaches us, and we send you a message.</p>
        <Link href={storeUrl('/logistics/trackorder', tracking ? { tracking } : undefined)} className={`${solid} mt-5`} style={{ backgroundColor: primary }}>See my booking</Link>
      </div>
    </LogisticsPage>
  );
}

export default function Page() {
  return <Suspense fallback={null}><PaymentReturn /></Suspense>;
}
