"use client";

import React, { useEffect, useState } from "react";
import { UserGroupIcon, PlusIcon, CheckIcon, EyeSlashIcon } from "@heroicons/react/24/outline";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function CommunityGroupsAdminPage() {
  const [groups, setGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", description: "", category: "INTEREST", region: "", leaderName: "", isPrivate: false });
  const [postText, setPostText] = useState<Record<string, string>>({});

  const loadGroups = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/nonprofit/groups`);
      if (res.ok) {
        const json = await res.json();
        setGroups(json?.data?.data || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadGroups(); }, []);

  const postAction = async (payload: any) => {
    const res = await fetch(`${apiBaseUrl}/admin/nonprofit/groups`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) await loadGroups();
  };

  if (loading) return <div className="p-8 text-gray-500">Loading community groups...</div>;

  return (
    <div className="p-6 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <UserGroupIcon className="w-8 h-8 text-emerald-600" />
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Community Groups & Engagement</h1>
            <p className="text-sm text-gray-500">Manage regional chapters, youth/women groups, membership requests, and moderated discussions.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await postAction({ action: "CREATE_GROUP", ...form });
              setForm({ name: "", description: "", category: "INTEREST", region: "", leaderName: "", isPrivate: false });
            }}
            className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-3 h-fit"
          >
            <h2 className="font-bold text-lg flex items-center gap-2"><PlusIcon className="w-5 h-5" /> Create Community Group</h2>
            <input
              required
              placeholder="Group Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            >
              <option value="GEOGRAPHICAL">Geographical / Chapter</option>
              <option value="YOUTH">Youth Group</option>
              <option value="WOMEN">Women&apos;s Group</option>
              <option value="PROJECT">Project Team</option>
              <option value="VOLUNTEER">Volunteer Network</option>
              <option value="INTEREST">Special Interest</option>
            </select>
            <input
              placeholder="Region / Location"
              value={form.region}
              onChange={(e) => setForm({ ...form, region: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
            <input
              placeholder="Group Leader Name"
              value={form.leaderName}
              onChange={(e) => setForm({ ...form, leaderName: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
            <textarea
              placeholder="Description & Guidelines"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={form.isPrivate}
                onChange={(e) => setForm({ ...form, isPrivate: e.target.checked })}
              />
              Private group (requires leader approval)
            </label>
            <button type="submit" className="w-full py-2.5 bg-emerald-600 text-white rounded-lg font-semibold text-sm">
              Create Group
            </button>
          </form>

          <div className="lg:col-span-2 space-y-6">
            {groups.length === 0 ? (
              <div className="bg-white p-10 rounded-2xl text-center text-gray-400 border">No community groups created yet.</div>
            ) : groups.map((g) => (
              <div key={g.id} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">{g.name}</h3>
                    <p className="text-xs text-gray-500">{g.category} {g.region ? `• ${g.region}` : ""} • Leader: {g.leaderName || "Unassigned"}</p>
                  </div>
                  <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700">
                    {g.members?.filter((m: any) => m.status === "APPROVED").length || 0} Members
                  </span>
                </div>
                {g.description && <p className="text-sm text-gray-600">{g.description}</p>}

                {/* Pending Member Requests */}
                {g.members?.some((m: any) => m.status === "PENDING") && (
                  <div className="bg-amber-50 p-3 rounded-xl space-y-2">
                    <p className="text-xs font-bold text-amber-800">Pending Join Requests</p>
                    {g.members.filter((m: any) => m.status === "PENDING").map((m: any) => (
                      <div key={m.id} className="flex justify-between items-center text-sm bg-white p-2 rounded-lg">
                        <span>{m.fullName} ({m.email})</span>
                        <div className="space-x-2">
                          <button
                            onClick={() => postAction({ action: "REVIEW_MEMBER", memberId: m.id, status: "APPROVED" })}
                            className="px-2.5 py-1 bg-emerald-600 text-white rounded text-xs font-semibold"
                          >
                            <CheckIcon className="w-3 h-3 inline mr-1" />Approve
                          </button>
                          <button
                            onClick={() => postAction({ action: "REVIEW_MEMBER", memberId: m.id, status: "REJECTED" })}
                            className="px-2.5 py-1 bg-red-100 text-red-700 rounded text-xs font-semibold"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Post Announcement */}
                <div className="flex gap-2">
                  <input
                    placeholder="Post an announcement to this group..."
                    value={postText[g.id] || ""}
                    onChange={(e) => setPostText({ ...postText, [g.id]: e.target.value })}
                    className="flex-1 px-3 py-2 border rounded-lg text-sm"
                  />
                  <button
                    onClick={async () => {
                      if (!postText[g.id]?.trim()) return;
                      await postAction({ action: "CREATE_POST", groupId: g.id, content: postText[g.id], postType: "ANNOUNCEMENT" });
                      setPostText({ ...postText, [g.id]: "" });
                    }}
                    className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-semibold"
                  >
                    Post
                  </button>
                </div>

                {/* Recent Posts & Moderation */}
                {g.posts?.length > 0 && (
                  <div className="space-y-2 pt-2 border-t">
                    {g.posts.slice(0, 5).map((p: any) => (
                      <div key={p.id} className="flex justify-between items-start text-sm bg-gray-50 p-3 rounded-lg">
                        <div>
                          <p className="font-semibold text-gray-800">{p.authorName} <span className="text-xs text-gray-400">({p.postType})</span></p>
                          <p className="text-gray-600">{p.content}</p>
                        </div>
                        {p.status !== "HIDDEN" && (
                          <button
                            onClick={() => postAction({ action: "MODERATE_POST", postId: p.id, status: "HIDDEN" })}
                            className="text-xs text-red-600 hover:underline flex items-center gap-1"
                          >
                            <EyeSlashIcon className="w-4 h-4" /> Hide
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
