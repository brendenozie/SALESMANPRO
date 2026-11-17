'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { UserGroupIcon } from '@heroicons/react/24/outline';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function CommunityGroupsPublicPage() {
  const { slug } = useParams() as { slug: string };
  const [groups, setGroups] = useState<any[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<any>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/public`);
      if (res.ok) {
        const json = await res.json();
        setGroups(json.groups || []);
      }
    })();
  }, [slug]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup) return;
    const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/groups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groupId: selectedGroup.id, fullName, email }),
    });
    const json = await res.json();
    setMessage(json.message || 'Submitted');
    setSelectedGroup(null);
  };

  return (
    <div className="min-h-screen bg-[#F3F6F4] py-12 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <UserGroupIcon className="w-8 h-8 text-emerald-600" />
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Community Groups & Chapters</h1>
            <p className="text-sm text-slate-500">Connect with local chapters, youth/women networks, and project teams.</p>
          </div>
        </div>

        {message && <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl">{message}</div>}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {groups.map((g) => (
            <div key={g.id} className="bg-white p-6 rounded-2xl shadow-sm flex flex-col justify-between">
              <div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">{g.category}</span>
                <h3 className="text-xl font-bold text-slate-900 mt-3">{g.name}</h3>
                <p className="text-sm text-slate-600 mt-2">{g.description || 'Active community group.'}</p>
                <p className="text-xs text-slate-400 mt-3">{g.region ? `Region: ${g.region} • ` : ''}{g.memberCount || 0} members</p>
              </div>
              <button
                onClick={() => setSelectedGroup(g)}
                className="mt-4 w-full py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-emerald-600 transition"
              >
                {g.isPrivate ? 'Request to Join' : 'Join Group'}
              </button>
            </div>
          ))}
        </div>

        {selectedGroup && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <form onSubmit={handleJoin} className="bg-white rounded-2xl p-6 max-w-md w-full space-y-4">
              <h2 className="text-xl font-bold">Join {selectedGroup.name}</h2>
              <input required placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 border rounded-lg" />
              <input required type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 border rounded-lg" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setSelectedGroup(null)} className="px-4 py-2 text-slate-600">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-emerald-600 text-white rounded-lg font-semibold">Confirm</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
