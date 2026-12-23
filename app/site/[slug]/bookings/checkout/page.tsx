import React, { Suspense } from 'react';
import { loadStore } from '@/lib/loadStore';
import { getEnabledPaymentMethods } from '@/utils/payment-utils';
import CheckoutClient from './CheckoutClient';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function CheckoutRoute({ params }: PageProps) {
  const { slug } = await params;
  const { raw } = await loadStore(slug);

  // Names only. Keys and account details stay on the server.
  const paymentMethods = getEnabledPaymentMethods(raw.PaymentSettings).map(({ id, label }) => ({ id, label }));

  return (
    <main className="min-h-screen w-full bg-gray-50 dark:bg-gray-950">
      <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse px-4 py-10" />}>
        <CheckoutClient paymentMethods={paymentMethods} />
      </Suspense>
    </main>
  );
}
