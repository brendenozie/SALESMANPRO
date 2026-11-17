'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { HandThumbUpIcon, CheckCircleIcon } from '@heroicons/react/24/outline';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function VolunteerPage() {
  const { slug } = useParams() as { slug: string };
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    skillsText: '',
    availability: 'Weekends',
    preferredRegion: '',
    agreedToPolicies: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/public`);
      if (res.ok) {
        const json = await res.json();
        setOpportunities(json.opportunities || []);
      }
    })();
  }, [slug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/volunteer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          skills: form.skillsText.split(',').map((s) => s.trim()).filter(Boolean),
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
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <HandThumbUpIcon className="w-8 h-8 text-emerald-600" />
            <h1 className="text-3xl font-bold text-slate-900">Volunteer Opportunities</h1>
          </div>
          {opportunities.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl text-slate-500 text-sm">General volunteer applications are open! Submit your profile on the right.</div>
          ) : opportunities.map((o) => (
            <div key={o.id} className="bg-white p-5 rounded-2xl shadow-sm">
              <h3 className="font-bold text-lg text-slate-900">{o.title}</h3>
              <p className="text-sm text-slate-600 mt-1">{o.description}</p>
              <p className="text-xs text-slate-400 mt-2">Location: {o.location || 'Flexible'} • Open Slots: {o.slots}</p>
            </div>
          ))}
        </div>

        <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm h-fit">
          <h2 className="text-2xl font-bold text-slate-900 mb-4">Apply to Volunteer</h2>
          {result ? (
            <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 flex items-center gap-2">
              <CheckCircleIcon className="w-6 h-6" /> {result.message}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && <div className="p-3 bg-red-50 text-red-700 rounded-xl text-sm">{error}</div>}
              <input required placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-4 py-2.5 border rounded-xl" />
              <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-4 py-2.5 border rounded-xl" />
              <input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-4 py-2.5 border rounded-xl" />
              <input placeholder="Skills (comma-separated, e.g., First Aid, Teaching)" value={form.skillsText} onChange={(e) => setForm({ ...form, skillsText: e.target.value })} className="w-full px-4 py-2.5 border rounded-xl" />
              <div className="grid grid-cols-2 gap-3">
                <select value={form.availability} onChange={(e) => setForm({ ...form, availability: e.target.value })} className="px-4 py-2.5 border rounded-xl">
                  <option value="Weekends">Weekends</option>
                  <option value="Weekdays">Weekdays</option>
                  <option value="Flexible">Flexible</option>
                  <option value="Remote">Remote</option>
                </select>
                <input placeholder="Preferred Region" value={form.preferredRegion} onChange={(e) => setForm({ ...form, preferredRegion: e.target.value })} className="px-4 py-2.5 border rounded-xl" />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" required checked={form.agreedToPolicies} onChange={(e) => setForm({ ...form, agreedToPolicies: e.target.checked })} />
                I agree to the volunteer safeguarding & code of conduct policy.
              </label>
              <button type="submit" disabled={submitting} className="w-full py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700">
                {submitting ? 'Submitting...' : 'Submit Application'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
