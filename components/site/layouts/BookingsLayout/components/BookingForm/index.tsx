'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import SlotPicker from '@/components/site/services/SlotPicker';
import { formatDay, localDate, useStoreUrl } from '@/components/site/services/useServiceBooking';

interface Props {
  service: { id: string; name: string; open: boolean };
  companyId?: string;
  color: string;
  buttonText?: string;
  staffId?: string;
}

/** Date, person and time for one service. Times come live from /api/services/availability through SlotPicker. */
export default function BookingForm({ service, companyId, color, buttonText = 'Continue to booking', staffId = '' }: Props) {
  const router = useRouter();
  const url = useStoreUrl();
  const [slot, setSlot] = useState({ date: localDate(), time: '', staffId });

  if (!service.open) {
    return <p className="rounded-xl bg-neutral-100 p-4 text-sm text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">{service.name} is not taking bookings right now.</p>;
  }
  const go = () =>
    router.push(url('/bookings/checkout', { listingId: service.id, date: slot.date, timeSlot: slot.time, ...(slot.staffId ? { staffId: slot.staffId } : {}) }));

  return (
    <div>
      <SlotPicker companyId={companyId} serviceId={service.id} date={slot.date} time={slot.time} staffId={slot.staffId} allowStaff primaryColor={color} onChange={(next) => setSlot((s) => ({ ...s, ...next }))} />
      <button type="button" onClick={go} disabled={!slot.time} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50" style={{ backgroundColor: color }}>
        {slot.time ? buttonText : 'Choose a time'} <ArrowRightIcon className="h-4 w-4" aria-hidden />
      </button>
      <p className="mt-2 text-center text-xs text-neutral-600 dark:text-neutral-400" aria-live="polite">{slot.time ? `${formatDay(slot.date)}, ${slot.time}` : 'Nothing is booked until you confirm on the next page.'}</p>
    </div>
  );
}
