import React, { Suspense } from 'react';
import PaymentReturn from '@/components/site/services/PaymentReturn';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <PaymentReturn failed />
    </Suspense>
  );
}
