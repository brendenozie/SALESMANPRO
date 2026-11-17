"use client";

import React, { useEffect, useState } from "react";
import { ClipboardDocumentListIcon, PlusIcon } from "@heroicons/react/24/outline";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function GovernanceAdminPage() {
  const [meetings, setMeetings] = useState<any[]>([]);
  const [form, setForm] = useState({ title: "", meetingType: "BOARD", meetingDate: "", location: "", agenda: "", minutes: "", resolutionsText: "" });

  const loadData = async () => {
    const res = await fetch(`${apiBaseUrl}/admin/nonprofit/governance`);
    if (res.ok) {
      const json = await res.json();
      setMeetings(json?.data?.data || []);
    }
  };

  useEffect(() => { loadData(); }, []);

  return (
    <div className="p-6 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <ClipboardDocumentListIcon className="w-8 h-8 text-emerald-600" />
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Board Governance & Resolutions</h1>
            <p className="text-sm text-gray-500">Maintain board/committee meetings, agendas, minutes, and formal resolutions.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch(`${apiBaseUrl}/admin/nonprofit/governance`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...form,
                  resolutions: form.resolutionsText.split("\n").map((s) => s.trim()).filter(Boolean),
                }),
              });
              if (res.ok) {
                setForm({ title: "", meetingType: "BOARD", meetingDate: "", location: "", agenda: "", minutes: "", resolutionsText: "" });
                await loadData();
              }
            }}
            className="bg-white p-6 rounded-2xl shadow-sm border space-y-3 h-fit"
          >
            <h2 className="font-bold text-lg flex items-center gap-2"><PlusIcon className="w-5 h-5" /> Record Meeting</h2>
            <input required placeholder="Meeting Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <select value={form.meetingType} onChange={(e) => setForm({ ...form, meetingType: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm">
              <option value="BOARD">Board Meeting</option>
              <option value="COMMITTEE">Committee</option>
              <option value="AGM">Annual General Meeting (AGM)</option>
              <option value="LEADERSHIP">Executive Leadership</option>
            </select>
            <input required type="datetime-local" value={form.meetingDate} onChange={(e) => setForm({ ...form, meetingDate: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <input placeholder="Location / Video Link" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <textarea placeholder="Agenda" value={form.agenda} onChange={(e) => setForm({ ...form, agenda: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <textarea placeholder="Minutes Summary" value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <textarea placeholder="Resolutions (one per line)" value={form.resolutionsText} onChange={(e) => setForm({ ...form, resolutionsText: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <button type="submit" className="w-full py-2.5 bg-emerald-600 text-white rounded-lg font-semibold text-sm">Save Meeting</button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {meetings.map((m) => (
              <div key={m.id} className="bg-white p-5 rounded-2xl shadow-sm border space-y-2">
                <div className="flex justify-between">
                  <h3 className="font-bold text-gray-900">{m.title}</h3>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 font-semibold">{m.meetingType}</span>
                </div>
                <p className="text-xs text-gray-500">{new Date(m.meetingDate).toLocaleString()} {m.location ? `• ${m.location}` : ""}</p>
                {m.minutes && <p className="text-sm text-gray-600">{m.minutes}</p>}
                {m.resolutions?.length > 0 && (
                  <div className="bg-emerald-50 p-3 rounded-xl text-xs text-emerald-900">
                    <p className="font-bold mb-1">Resolutions:</p>
                    {m.resolutions.map((r: string, i: number) => <p key={i}>• {r}</p>)}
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
