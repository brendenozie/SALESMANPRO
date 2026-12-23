'use client';

import React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useStoreUrl } from './useServiceBooking';

/** Where a gateway sends the customer back. The address bar proves nothing, so this points to the booking's true state. */
export default function PaymentReturn({ failed = false }: { failed?: boolean }) {
  const params = useSearchParams();
  const storeUrl = useStoreUrl();
  const reference = params.get('orderId') || params.get('reference') || params.get('trackingNumber');
  return (
    <main className="mx-auto max-w-lg px-4 py-20 text-center text-gray-900 dark:text-gray-100">
      <h1 className="text-2xl font-bold sm:text-3xl">{failed ? 'The payment did not go through' : 'Thank you. We are checking your payment'}</h1>
      <p className="mt-3 text-gray-600 dark:text-gray-400">
        {failed
          ? 'Your booking is not confirmed. We hold the time for up to 30 minutes, so you can try again from your booking.'
          : 'Your booking confirms itself as soon as the payment reaches us, and we will send you a message.'}
      </p>
      {reference && <p className="mt-3 text-sm">Payment reference: {reference}</p>}
      <div className="mt-7 grid gap-3">
        <Link href={storeUrl('/service-provider/trackorder')} className="rounded-xl bg-gray-900 py-3 font-semibold text-white dark:bg-white dark:text-gray-900">Check my booking</Link>
        <Link href={storeUrl('/service-provider/products')} className="py-3 font-semibold">See services</Link>
      </div>
    </main>
  );
}
