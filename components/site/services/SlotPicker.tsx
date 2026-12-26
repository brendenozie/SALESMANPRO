'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDaysIcon } from '@heroicons/react/24/outline';
import { inkOn } from './accent';
import { formatDay, localDate, useLiveSlots } from './useServiceBooking';

interface SlotPickerProps {
  companyId?: string;
  serviceId?: string;
  durationMinutes?: number;
  date: string;
  time: string;
  staffId?: string;
  onChange: (next: { date?: string; time?: string; staffId?: string }) => void;
  /** Offer a choice of person when the business has staff. */
  allowStaff?: boolean;
  primaryColor?: string;
  refreshKey?: number;
  /** What the day is for, such as "Collection day". */
  dateLabel?: string;
}

/**
 * Date, person and time, from the business's real diary. Used everywhere a customer picks a time.
 * Drawn in the browser only: "today" and the way dates are written depend on where the customer is,
 * which the server cannot know.
 */
export default function SlotPicker(props: SlotPickerProps) {
  const [here, setHere] = useState(false);
  useEffect(() => setHere(true), []);
  return here ? <Picker {...props} /> : <div className="min-h-[18rem]" aria-busy="true" />;
}

function Picker({
  companyId, serviceId, durationMinutes, date, time, staffId, onChange, allowStaff = false, primaryColor = '#4F46E5', refreshKey, dateLabel = 'Date',
}: SlotPickerProps) {
  const days = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const iso = localDate(i);
        const d = new Date(`${iso}T00:00:00`);
        return {
          iso,
          name: i === 0 ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short' }),
          num: d.getDate(),
          month: d.toLocaleDateString(undefined, { month: 'short' }),
        };
      }),
    []
  );
  const { loading, error, closedReason, slots, staff, retry } = useLiveSlots({ companyId, serviceId, staffId, date, durationMinutes, refreshKey });
  const selected = { backgroundColor: primaryColor, borderColor: primaryColor, color: inkOn(primaryColor) };
  const box = 'border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100';
  const groups = [
    { label: 'Morning', slots: slots.filter((s) => s.startTime < '12:00') },
    { label: 'Afternoon', slots: slots.filter((s) => s.startTime >= '12:00' && s.startTime < '17:00') },
    { label: 'Evening', slots: slots.filter((s) => s.startTime >= '17:00') },
  ].filter((g) => g.slots.length > 0);

  return (
    <div className="space-y-5 text-left">
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">{dateLabel}</span>
          <label className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm ${box}`}>
            <CalendarDaysIcon className="h-4 w-4 text-gray-400" aria-hidden />
            <span className="sr-only">Pick another date</span>
            <input
              type="date"
              value={date}
              min={localDate()}
              onChange={(e) => e.target.value && onChange({ date: e.target.value, time: '' })}
              className="bg-transparent outline-none dark:[color-scheme:dark]"
            />
          </label>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2" role="group" aria-label="Next two weeks">
          {days.map((d) => (
            <button
              key={d.iso}
              type="button"
              aria-pressed={date === d.iso}
              aria-label={formatDay(d.iso)}
              onClick={() => onChange({ date: d.iso, time: '' })}
              style={date === d.iso ? selected : undefined}
              className={`flex w-14 shrink-0 flex-col items-center rounded-xl py-2 text-xs transition-colors ${box}`}
            >
              <span className="opacity-80">{d.name}</span>
              <span className="text-base font-bold leading-tight">{d.num}</span>
              <span className="opacity-80">{d.month}</span>
            </button>
          ))}
        </div>
      </div>

      {allowStaff && staff.length > 1 && (
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-gray-800 dark:text-gray-200">Who would you like?</span>
          <select
            value={staffId || ''}
            onChange={(e) => onChange({ staffId: e.target.value, time: '' })}
            className={`w-full rounded-lg px-3 py-2.5 text-sm ${box}`}
          >
            <option value="">Anyone available</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.jobTitle && s.jobTitle !== s.name ? ` (${s.jobTitle})` : ''}
              </option>
            ))}
          </select>
        </label>
      )}

      <div aria-live="polite">
        <span className="mb-2 block text-sm font-semibold text-gray-800 dark:text-gray-200">Time</span>
        {loading ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Loading available times">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
            ))}
          </div>
        ) : error ? (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
            {error}{' '}
            <button type="button" onClick={retry} className="font-semibold underline">
              Try again
            </button>
          </p>
        ) : slots.length === 0 ? (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            {closedReason || 'No times are free on this day.'} Please choose another date.
          </p>
        ) : (
          <div className="space-y-3">
            {groups.map((g) => (
              <div key={g.label}>
                <div className="mb-1.5 text-xs text-gray-500 dark:text-gray-400">{g.label}</div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {g.slots.map((s) => (
                    <button
                      key={s.startTime}
                      type="button"
                      aria-pressed={time === s.startTime}
                      onClick={() => onChange({ time: s.startTime })}
                      style={time === s.startTime ? selected : undefined}
                      className={`h-10 rounded-lg text-sm font-semibold transition-colors ${box}`}
                    >
                      {s.startTime}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
