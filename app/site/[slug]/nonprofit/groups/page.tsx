'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { UserGroupIcon, ChatBubbleLeftEllipsisIcon, FlagIcon } from '@heroicons/react/24/outline';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function CommunityGroupsPublicPage() {
  const { slug } = useParams() as { slug: string };
  const [groups, setGroups] = useState<any[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<any>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [postDraft, setPostDraft] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const loadGroups = async () => {
    const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/groups`);
    if (res.ok) {
      const json = await res.json();
      setGroups(json.groups || []);
    }
  };

  useEffect(() => {
    loadGroups();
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
    await loadGroups();
  };

  const handlePost = async (groupId: string) => {
    const content = (postDraft[groupId] || '').trim();
    if (!content) return;
    const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/groups`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'CREATE_POST', groupId, content }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMessage(json.error || 'Could not publish post');
      return;
    }
    setPostDraft({ ...postDraft, [groupId]: '' });
    await loadGroups();
  };

  const handleReport = async (postId: string) => {
    const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/groups`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'REPORT_POST', postId }),
    });
    const json = await res.json();
    setMessage(json.message || json.error || 'Reported');
    await loadGroups();
  };

  return (
    <div className="min-h-screen bg-[#F3F6F4] py-12 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <UserGroupIcon className="w-8 h-8 text-emerald-600" />
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Community Engagement & Groups</h1>
            <p className="text-sm text-slate-500">Join local chapters, participate in discussions, and stay updated on group activities.</p>
          </div>
        </div>

        {message && <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm">{message}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {groups.map((g) => (
            <div key={g.id} className="bg-white p-6 rounded-2xl shadow-sm flex flex-col justify-between space-y-4">
              <div>
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">{g.category}</span>
                  <span className="text-xs text-slate-400">{g.region ? `${g.region} • ` : ''}{g.memberCount || 0} members</span>
                </div>
                <h3 className="text-xl font-bold text-slate-900 mt-3">{g.name}</h3>
                <p className="text-sm text-slate-600 mt-1">{g.description || 'Active community group.'}</p>
              </div>

              {g.posts?.length > 0 && (
                <div className="border-t pt-3 space-y-2">
                  <p className="text-xs font-bold uppercase text-slate-400 flex items-center gap-1">
                    <ChatBubbleLeftEllipsisIcon className="w-4 h-4" /> Recent Announcements & Discussions
                  </p>
                  {g.posts.slice(0, 4).map((p: any) => (
                    <div key={p.id} className="bg-slate-50 p-3 rounded-xl text-sm flex justify-between items-start gap-2">
                      <div>
                        <p className="font-semibold text-slate-800 text-xs">{p.authorName} • {p.postType}</p>
                        <p className="text-slate-700 mt-0.5">{p.content}</p>
                      </div>
                      <button
                        onClick={() => handleReport(p.id)}
                        title="Report post"
                        className="text-slate-400 hover:text-red-600 shrink-0"
                      >
                        <FlagIcon className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {g.myStatus === 'APPROVED' ? (
                <div className="flex gap-2 pt-2 border-t">
                  <input
                    placeholder="Share an update or question with the group..."
                    value={postDraft[g.id] || ''}
                    onChange={(e) => setPostDraft({ ...postDraft, [g.id]: e.target.value })}
                    className="flex-1 px-3 py-2 border rounded-xl text-sm"
                  />
                  <button
                    onClick={() => handlePost(g.id)}
                    className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-semibold"
                  >
                    Post
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setSelectedGroup(g)}
                  className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-emerald-600 transition"
                >
                  {g.myStatus === 'PENDING' ? 'Join Request Pending' : g.isPrivate ? 'Request to Join' : 'Join Group'}
                </button>
              )}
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
