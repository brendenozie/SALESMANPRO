'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import { IdentificationIcon, CheckCircleIcon } from '@heroicons/react/24/outline';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function MembershipApplicationPage() {
  const { slug } = useParams() as { slug: string };
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    category: 'REGULAR',
    region: '',
    interestsText: '',
    agreedToPolicies: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/membership`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          interests: form.interestsText.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Submission failed');
      setResult(json);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F6F4] py-12 px-4">
      <div className="max-w-2xl mx-auto bg-white rounded-3xl shadow-sm p-6 md:p-10">
        <div className="flex items-center gap-3 mb-6">
          <IdentificationIcon className="w-8 h-8 text-emerald-600" />
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Become a Member</h1>
            <p className="text-sm text-slate-500">Join our community, participate in groups, and support local initiatives.</p>
          </div>
        </div>

        {result ? (
          <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-2">
            <p className="font-bold text-emerald-800 flex items-center gap-2"><CheckCircleIcon className="w-5 h-5" /> {result.message}</p>
            <p className="text-sm text-emerald-700">Status: <span className="font-semibold">{result.membership?.status}</span></p>
            {result.membership?.membershipNumber && (
              <p className="text-sm text-emerald-700">Membership #: <span className="font-mono font-bold">{result.membership.membershipNumber}</span></p>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <div className="p-3 bg-red-50 text-red-700 rounded-xl text-sm">{error}</div>}
            <input required placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-4 py-2.5 border rounded-xl" />
            <input required type="email" placeholder="Email Address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-4 py-2.5 border rounded-xl" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input placeholder="Phone Number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-4 py-2.5 border rounded-xl" />
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="px-4 py-2.5 border rounded-xl">
                <option value="REGULAR">Regular Member</option>
                <option value="YOUTH">Youth Member</option>
                <option value="CORPORATE">Corporate / Partner</option>
              </select>
            </div>
            <input placeholder="Region / County / Chapter" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} className="w-full px-4 py-2.5 border rounded-xl" />
            <input placeholder="Interests (comma-separated, e.g., Education, Environment)" value={form.interestsText} onChange={(e) => setForm({ ...form, interestsText: e.target.value })} className="w-full px-4 py-2.5 border rounded-xl" />
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" required checked={form.agreedToPolicies} onChange={(e) => setForm({ ...form, agreedToPolicies: e.target.checked })} />
              I agree to the organization&apos;s constitution, code of conduct, and privacy policy.
            </label>
            <button type="submit" disabled={submitting} className="w-full py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700">
              {submitting ? 'Submitting...' : 'Submit Membership Application'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
