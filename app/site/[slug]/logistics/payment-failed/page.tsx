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
    <LogisticsPage id="paymentFailed" title="Payment not completed">
      <div className={`${card} p-7`}>
        <p>The payment did not go through. You can try again from your booking.</p>
        <Link href={storeUrl('/logistics/checkout', tracking ? { tracking } : undefined)} className={`${solid} mt-5`} style={{ backgroundColor: primary }}>Try again</Link>
      </div>
    </LogisticsPage>
  );
}

export default function Page() {
  return <Suspense fallback={null}><PaymentReturn /></Suspense>;
}
