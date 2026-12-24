"use client";

import React, { useState } from "react";
import { Cog6ToothIcon } from "@heroicons/react/24/outline";
import { DAY_NAMES, DayKey } from "@/lib/healthcare/openingHours";

const DAYS: DayKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export interface HealthSettings {
  clinicName: string;
  clinicAddress: string;
  clinicEmail: string;
  contactPhone: string;
  hours: Record<DayKey, { isOpen: boolean; open: string; close: string }>;
  booking: {
    confirmationMode: "AUTO" | "MANUAL";
    slotIntervalMinutes: number;
    minNoticeMinutes: number;
    changeCutoffHours: number;
    allowCustomerCancel: boolean;
    allowCustomerReschedule: boolean;
    closedDates: string[];
  };
  mpesaShortcode: string;
}

interface Props {
  companyId: string;
  slug: string;
  initialSettings: HealthSettings;
}

const input =
  "w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-4 py-2.5 text-gray-900 dark:text-white focus:ring-2 focus:ring-teal-500 outline-none";
const label = "block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1";
const heading = "text-lg font-bold text-gray-900 dark:text-white";

export default function HealthSettingsClient({ companyId, slug, initialSettings }: Props) {
  const [form, setForm] = useState<HealthSettings>(initialSettings);
  const [closedDate, setClosedDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const set = <K extends keyof HealthSettings>(key: K, value: HealthSettings[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setDay = (day: DayKey, change: Partial<HealthSettings["hours"][DayKey]>) =>
    setForm((f) => ({ ...f, hours: { ...f.hours, [day]: { ...f.hours[day], ...change } } }));
  const setBooking = (change: Partial<HealthSettings["booking"]>) => setForm((f) => ({ ...f, booking: { ...f.booking, ...change } }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/admin/health-settings?companyId=${encodeURIComponent(companyId)}&adminSlug=${encodeURIComponent(slug)}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          clinicName: form.clinicName,
          clinicAddress: form.clinicAddress,
          clinicEmail: form.clinicEmail,
          contactPhone: form.contactPhone,
          // An empty value is how the website has always marked a closed day.
          openingHours: Object.fromEntries(
            DAYS.map((d) => [d, form.hours[d].isOpen ? { open: form.hours[d].open, close: form.hours[d].close } : ""]),
          ),
          booking: form.booking,
          paymentSettings: { mpesaShortcode: form.mpesaShortcode },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Your settings were not saved.");
      setStatus({ ok: true, text: "Settings saved. Your website and booking page now use them." });
    } catch (err: any) {
      setStatus({ ok: false, text: err.message || "Your settings were not saved." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 md:p-10">
      <div className="max-w-3xl mx-auto bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 md:p-8 border border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-gray-200 dark:border-gray-700">
          <Cog6ToothIcon className="w-8 h-8 text-teal-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Clinic settings</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">Contact details, opening hours and how patients book online.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          <section className="space-y-4">
            <div>
              <label htmlFor="clinicName" className={label}>Clinic name</label>
              <input id="clinicName" required value={form.clinicName} onChange={(e) => set("clinicName", e.target.value)} className={input} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="clinicEmail" className={label}>Email</label>
                <input id="clinicEmail" type="email" value={form.clinicEmail} onChange={(e) => set("clinicEmail", e.target.value)} className={input} />
              </div>
              <div>
                <label htmlFor="contactPhone" className={label}>Phone</label>
                <input id="contactPhone" type="tel" value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} className={input} />
              </div>
            </div>
            <div>
              <label htmlFor="clinicAddress" className={label}>Address</label>
              <input id="clinicAddress" value={form.clinicAddress} onChange={(e) => set("clinicAddress", e.target.value)} className={input} />
            </div>
          </section>

          <section>
            <h2 className={heading}>Opening hours</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">Shown on your website. Patients can only book inside these hours.</p>
            <ul className="divide-y divide-gray-100 dark:divide-gray-700">
              {DAYS.map((d) => (
                <li key={d} className="flex flex-wrap items-center gap-3 py-2">
                  <label className="flex w-36 items-center gap-2 text-sm font-medium text-gray-800 dark:text-gray-100">
                    <input type="checkbox" checked={form.hours[d].isOpen} onChange={(e) => setDay(d, { isOpen: e.target.checked })} className="h-4 w-4 rounded text-teal-600" />
                    {DAY_NAMES[d]}
                  </label>
                  {form.hours[d].isOpen ? (
                    <span className="flex items-center gap-2">
                      <input type="time" required aria-label={`${DAY_NAMES[d]} opens`} value={form.hours[d].open} onChange={(e) => setDay(d, { open: e.target.value })} className={`${input} !w-32 !px-3 !py-1.5`} />
                      <span className="text-sm text-gray-500 dark:text-gray-400">to</span>
                      <input type="time" required aria-label={`${DAY_NAMES[d]} closes`} value={form.hours[d].close} onChange={(e) => setDay(d, { close: e.target.value })} className={`${input} !w-32 !px-3 !py-1.5`} />
                    </span>
                  ) : (
                    <span className="text-sm text-gray-500 dark:text-gray-400">Closed</span>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-4">
              <label htmlFor="closedDate" className={label}>Holidays and other closed dates</label>
              <div className="flex gap-2">
                <input id="closedDate" type="date" value={closedDate} onChange={(e) => setClosedDate(e.target.value)} className={`${input} !w-48`} />
                <button
                  type="button"
                  disabled={!closedDate}
                  onClick={() => {
                    setBooking({ closedDates: [...new Set([...form.booking.closedDates, closedDate])].sort() });
                    setClosedDate("");
                  }}
                  className="rounded-xl border border-gray-300 dark:border-gray-600 px-4 text-sm font-semibold text-gray-800 dark:text-gray-100 disabled:opacity-50"
                >
                  Add
                </button>
              </div>
              {form.booking.closedDates.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {form.booking.closedDates.map((d) => (
                    <li key={d} className="flex items-center gap-2 rounded-full bg-gray-100 dark:bg-gray-700 px-3 py-1 text-sm text-gray-800 dark:text-gray-100">
                      {d}
                      <button type="button" aria-label={`Remove ${d}`} onClick={() => setBooking({ closedDates: form.booking.closedDates.filter((x) => x !== d) })}>×</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className={heading}>Online booking</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="mode" className={label}>New requests</label>
                <select id="mode" value={form.booking.confirmationMode} onChange={(e) => setBooking({ confirmationMode: e.target.value as "AUTO" | "MANUAL" })} className={input}>
                  <option value="MANUAL">Wait for the clinic to confirm</option>
                  <option value="AUTO">Confirm at once</option>
                </select>
              </div>
              <div>
                <label htmlFor="interval" className={label}>Offer a time every</label>
                <select id="interval" value={form.booking.slotIntervalMinutes} onChange={(e) => setBooking({ slotIntervalMinutes: Number(e.target.value) })} className={input}>
                  {[...new Set([10, 15, 20, 30, 45, 60, form.booking.slotIntervalMinutes])].sort((a, b) => a - b).map((n) => (
                    <option key={n} value={n}>{n} minutes</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="notice" className={label}>Notice needed to book (hours)</label>
                <input id="notice" type="number" min="0" step="0.5" value={form.booking.minNoticeMinutes / 60} onChange={(e) => setBooking({ minNoticeMinutes: Math.round(Number(e.target.value) * 60) })} className={input} />
              </div>
              <div>
                <label htmlFor="cutoff" className={label}>Patients can change until (hours before)</label>
                <input id="cutoff" type="number" min="0" value={form.booking.changeCutoffHours} onChange={(e) => setBooking({ changeCutoffHours: Number(e.target.value) })} className={input} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-100">
              <input type="checkbox" checked={form.booking.allowCustomerCancel} onChange={(e) => setBooking({ allowCustomerCancel: e.target.checked })} className="h-4 w-4 rounded text-teal-600" />
              Patients can cancel online
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-100">
              <input type="checkbox" checked={form.booking.allowCustomerReschedule} onChange={(e) => setBooking({ allowCustomerReschedule: e.target.checked })} className="h-4 w-4 rounded text-teal-600" />
              Patients can move their appointment online
            </label>
          </section>

          <section>
            <label htmlFor="shortcode" className={label}>M-Pesa paybill or till number</label>
            <input id="shortcode" value={form.mpesaShortcode} onChange={(e) => set("mpesaShortcode", e.target.value)} placeholder="e.g. 174379" className={input} />
          </section>

          {status && (
            <p
              role={status.ok ? "status" : "alert"}
              className={`rounded-xl p-4 text-sm font-medium ${status.ok ? "bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200" : "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200"}`}
            >
              {status.text}
            </p>
          )}
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-semibold rounded-xl shadow transition">
              {saving ? "Saving..." : "Save settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
