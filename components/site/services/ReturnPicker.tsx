'use client';

import React, { useEffect, useMemo } from 'react';
import { useBookingSite } from './useBookingSite';
import { formatDay, localDate, useLiveSlots } from './useServiceBooking';

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/** When the clean clothes come back. It starts on the first open day they can be ready, so most people only read it. */
export default function ReturnPicker({ companyId, serviceId, from, days, deliver, value, onChange, field }: {
  companyId?: string;
  serviceId?: string;
  /** The collection or drop-off day. */
  from: string;
  days: number;
  deliver: boolean;
  value: { date: string; time: string };
  onChange: (next: { date: string; time: string }) => void;
  field: string;
}) {
  const { info } = useBookingSite();
  const earliest = useMemo(() => {
    let day = addDays(from || localDate(), days);
    for (let i = 0; i < 60; i++, day = addDays(day, 1)) {
      const [y, m, d] = day.split('-').map(Number);
      if (!info.closedDates.includes(day) && (!info.hours.length || info.hours[new Date(Date.UTC(y, m - 1, d)).getUTCDay()].open)) break;
    }
    return day;
  }, [from, days, info]);
  const date = value.date >= earliest ? value.date : earliest;
  const { loading, error, closedReason, slots, retry } = useLiveSlots({ companyId, serviceId, date });
  useEffect(() => {
    if (loading) return;
    const time = slots.some((s) => s.startTime === value.time) ? value.time : slots[0]?.startTime || '';
    if (date !== value.date || time !== value.time) onChange({ date, time });
  }, [loading, slots, date, value.date, value.time, onChange]);
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{deliver ? 'When should we bring them back?' : 'When will you pick them up?'}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Day<input type="date" value={date} min={earliest} max={addDays(earliest, 60)} onChange={(e) => e.target.value && onChange({ date: e.target.value, time: '' })} className={`mt-1 dark:[color-scheme:dark] ${field}`} /></label>
        <label className="text-sm">Time<select value={value.time} disabled={loading || !slots.length} onChange={(e) => onChange({ date, time: e.target.value })} className={`mt-1 ${field}`}>{loading ? <option value="">Loading…</option> : slots.map((s) => <option key={s.startTime}>{s.startTime}</option>)}</select></label>
      </div>
      <p aria-live="polite" className="mt-2 text-sm text-gray-600 dark:text-gray-400">
        {error ? <>{error} <button type="button" onClick={retry} className="font-semibold underline">Try again</button></> : !loading && !slots.length ? `${closedReason || 'No times are free on this day.'} Please choose another day.` : `Ready from ${formatDay(earliest)}.`}
      </p>
    </fieldset>
  );
}
