'use client';

import React, { useState } from 'react';
import { EditableElement } from '@/components/site/EditableElement';

const field =
  'w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2.5 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100';
const EMPTY = { childFirstName: '', childLastName: '', dateOfBirth: '', level: '', previousSchool: '', name: '', email: '', phone: '', message: '', website: '' };

/** A family applies for a place. It reaches the school's Enquiries page, where the office enrols the child from it. */
export default function SchoolAdmissionForm({ companyId, primaryColor }: { companyId: string; primaryColor: string }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch('/api/admin/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          kind: 'ADMISSION',
          clientName: form.name.trim(),
          clientEmail: form.email.trim(),
          clientPhone: form.phone.trim(),
          message: form.message.trim() || 'Application for a place.',
          website: form.website,
          application: {
            childFirstName: form.childFirstName.trim(),
            childLastName: form.childLastName.trim(),
            dateOfBirth: form.dateOfBirth || undefined,
            level: form.level.trim(),
            previousSchool: form.previousSchool.trim() || undefined,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) throw new Error(data?.message);
      setResult({ ok: true, text: 'Your application has been received. The admissions office will contact you.' });
      setForm(EMPTY);
    } catch (error: any) {
      setResult({ ok: false, text: error?.message || 'The application was not sent. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const input = (key: keyof typeof EMPTY, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block text-sm font-medium">
      <span className="block mb-1">{label}</span>
      <input name={key} value={form[key]} onChange={set(key)} className={field} {...props} />
    </label>
  );

  return (
    <div>
      <h3 className="text-xl font-bold text-gray-900 dark:text-gray-100">
        <EditableElement targetId="school.contact.apply.title" label="Application form title" defaultValue="Apply for a place" inline>Apply for a place</EditableElement>
      </h3>
      <p className="mt-1 mb-5 text-sm text-gray-600 dark:text-gray-400">
        <EditableElement targetId="school.contact.apply.intro" label="Application form introduction" defaultValue="Tell us about your child. No payment is taken here." inline>
          Tell us about your child. No payment is taken here.
        </EditableElement>
      </p>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          {input('childFirstName', "Child's first name", { required: true, maxLength: 100 })}
          {input('childLastName', "Child's last name", { required: true, maxLength: 100 })}
          {input('dateOfBirth', 'Date of birth', { type: 'date', max: new Date().toISOString().slice(0, 10) })}
          {input('level', 'Class applied for', { required: true, maxLength: 100, placeholder: 'e.g. Grade 4' })}
        </div>
        {input('previousSchool', 'Previous school (optional)', { maxLength: 200 })}
        {input('name', 'Parent or guardian name', { required: true, maxLength: 150, autoComplete: 'name' })}
        <div className="grid sm:grid-cols-2 gap-4">
          {input('email', 'Email address', { type: 'email', required: true, autoComplete: 'email' })}
          {input('phone', 'Phone number', { type: 'tel', required: true, maxLength: 40, autoComplete: 'tel' })}
        </div>
        <label className="block text-sm font-medium">
          <span className="block mb-1">Anything we should know (optional)</span>
          <textarea name="message" rows={3} maxLength={5000} value={form.message} onChange={set('message')} className={field} />
        </label>
        <input type="text" name="website" value={form.website} onChange={set('website')} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        {result && (
          <p role={result.ok ? 'status' : 'alert'} className={`p-3 rounded-lg text-sm ${result.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300'}`}>
            {result.text}
          </p>
        )}
        <button type="submit" disabled={busy} className="w-full py-3 rounded-lg font-semibold text-white transition-opacity disabled:opacity-60" style={{ backgroundColor: primaryColor }}>
          {busy ? 'Sending...' : 'Send application'}
        </button>
      </form>
    </div>
  );
}
