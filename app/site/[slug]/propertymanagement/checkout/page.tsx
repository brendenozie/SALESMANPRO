import React, { Suspense } from 'react';
import PropertyCheckoutClient from '@/components/site/PropertyCheckoutClient';

  export default function PropertyManagementCheckoutPage() {
    return (
    <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center">Loading checkout...</div>}>
      <PropertyCheckoutClient basePath="propertymanagement" />
    </Suspense>
    );
  }
