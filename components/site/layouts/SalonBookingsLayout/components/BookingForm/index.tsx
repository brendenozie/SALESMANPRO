'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import SlotPicker from '@/components/site/services/SlotPicker';
import { formatDay, localDate, useStoreUrl } from '@/components/site/services/useServiceBooking';

interface Props {
  service: { id: string; name: string; open: boolean };
  companyId?: string;
  color: string;
  buttonText?: string;
  staffId?: string;
}

/** Day, therapist and time for one treatment. Times come live from /api/services/availability through SlotPicker. */
export default function BookingForm({ service, companyId, color, buttonText = 'Reserve', staffId = '' }: Props) {
  const router = useRouter();
  const url = useStoreUrl();
  const [slot, setSlot] = useState({ date: localDate(), time: '', staffId });

  if (!service.open) return <p className="rounded-2xl bg-stone-100 p-4 text-stone-700 dark:bg-stone-800 dark:text-stone-300">{service.name} is not taking bookings right now.</p>;
  const go = () =>
    router.push(url('/bookings/checkout', { listingId: service.id, date: slot.date, timeSlot: slot.time, ...(slot.staffId ? { staffId: slot.staffId } : {}) }));

  return (
    <div>
      <SlotPicker companyId={companyId} serviceId={service.id} date={slot.date} time={slot.time} staffId={slot.staffId} allowStaff primaryColor={color} onChange={(next) => setSlot((s) => ({ ...s, ...next }))} />
      <button type="button" onClick={go} disabled={!slot.time} className="mt-6 w-full rounded-full px-6 py-4 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50" style={{ backgroundColor: color }}>
        {slot.time ? `${buttonText}: ${formatDay(slot.date)}, ${slot.time}` : 'Choose a time'}
      </button>
    </div>
  );
}
