'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ChartBarIcon, CheckBadgeIcon, HeartIcon } from '@heroicons/react/24/outline';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function PublicImpactPage() {
  const { slug } = useParams() as { slug: string };
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/public`);
        if (res.ok) setData(await res.json());
      } finally {
        setLoading(false);
      }
    })();
  }, [slug]);

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-[#F3F6F4] text-slate-600">Loading verified impact...</div>;

  const org = data?.organization;
  const indicators = data?.impactIndicators || [];
  const campaigns = data?.campaigns || [];
  const projects = data?.projects || [];

  return (
    <div className="min-h-screen bg-[#F3F6F4] py-12 px-4">
      <div className="max-w-6xl mx-auto space-y-10">
        <div className="bg-white rounded-3xl p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Public Accountability & Transparency</p>
            <h1 className="text-3xl md:text-4xl font-bold text-slate-900 mt-1">{org?.name || 'Our'} Verified Impact</h1>
            <p className="text-sm text-slate-600 mt-2 max-w-2xl">
              {org?.nonprofitOrgProfile?.missionStatement || org?.description || 'Verified outcomes, active campaigns, and community initiatives.'}
            </p>
          </div>
          <Link href={`/site/${slug}/nonprofit/donate`} className="px-6 py-3 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 inline-flex items-center gap-2 w-fit">
            <HeartIcon className="w-5 h-5" /> Support a Cause
          </Link>
        </div>

        <section>
          <h2 className="text-2xl font-bold text-slate-900 mb-4 flex items-center gap-2">
            <ChartBarIcon className="w-6 h-6 text-emerald-600" /> Verified Impact Indicators
          </h2>
          {indicators.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl text-slate-500 text-sm">No public verified indicators published yet.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {indicators.map((ind: any) => {
                const pct = ind.targetValue > 0 ? Math.min(100, Math.round((ind.actualValue / ind.targetValue) * 100)) : 0;
                return (
                  <div key={ind.id} className="bg-white p-6 rounded-2xl shadow-sm space-y-2">
                    <div className="flex justify-between items-start">
                      <h3 className="font-bold text-slate-900">{ind.name}</h3>
                      <CheckBadgeIcon className="w-5 h-5 text-emerald-600 shrink-0" />
                    </div>
                    <p className="text-3xl font-extrabold text-emerald-700">
                      {ind.actualValue.toLocaleString()} <span className="text-sm font-normal text-slate-500">{ind.unit}</span>
                    </p>
                    <p className="text-xs text-slate-500">Target: {ind.targetValue.toLocaleString()} {ind.unit} ({pct}%)</p>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div className="bg-emerald-600 h-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-slate-900">Active Fundraising Campaigns</h2>
            {campaigns.length === 0 ? (
              <div className="bg-white p-6 rounded-2xl text-slate-500 text-sm">No active public campaigns.</div>
            ) : campaigns.map((c: any) => {
              const pct = c.goalAmount > 0 ? Math.min(100, Math.round(((c.currentAmount || 0) / c.goalAmount) * 100)) : 0;
              return (
                <div key={c.id} className="bg-white p-6 rounded-2xl shadow-sm space-y-2">
                  <h3 className="font-bold text-lg text-slate-900">{c.name}</h3>
                  <p className="text-sm text-slate-600">{c.description}</p>
                  <p className="text-sm font-semibold text-emerald-700">
                    {c.currency} {(c.currentAmount || 0).toLocaleString()} raised of {c.currency} {(c.goalAmount || 0).toLocaleString()} ({pct}%)
                  </p>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div className="bg-emerald-600 h-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-slate-900">Programs & Projects</h2>
            {projects.length === 0 ? (
              <div className="bg-white p-6 rounded-2xl text-slate-500 text-sm">No public projects listed yet.</div>
            ) : projects.map((p: any) => (
              <div key={p.id} className="bg-white p-6 rounded-2xl shadow-sm space-y-1">
                <div className="flex justify-between">
                  <h3 className="font-bold text-lg text-slate-900">{p.name}</h3>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">{p.status}</span>
                </div>
                <p className="text-sm text-slate-600">{p.description}</p>
                {p.location && <p className="text-xs text-slate-400">Location: {p.location}</p>}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
