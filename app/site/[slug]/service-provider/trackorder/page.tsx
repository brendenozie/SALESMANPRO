'use client';

import React, { Suspense } from 'react';
import Section from '@/components/site/Section/Section';
import ServiceBookingTracker from '@/components/site/ServiceBookingTracker';

export default function TrackOrderPage() {
  return (
    <Section title="Booking & Service Tracker" background="none">
      <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Loading tracker...</div>}>
        <ServiceBookingTracker />
      </Suspense>
    </Section>
  );
}
