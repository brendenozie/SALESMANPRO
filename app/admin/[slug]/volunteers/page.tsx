"use client";

import React, { useEffect, useState } from "react";
import { PlusIcon, CheckIcon, ClockIcon } from "@heroicons/react/24/outline";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function VolunteersAdminPage() {
  const [volunteers, setVolunteers] = useState<any[]>([]);
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"volunteers" | "opportunities" | "assignments">("volunteers");
  const [oppForm, setOppForm] = useState({ title: "", description: "", location: "", slots: "10" });
  const [assignForm, setAssignForm] = useState({ volunteerId: "", opportunityId: "" });

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/nonprofit/volunteers`);
      if (res.ok) {
        const json = await res.json();
        setVolunteers(json?.data?.volunteers || []);
        setOpportunities(json?.data?.opportunities || []);
        setAssignments(json?.data?.assignments || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const postAction = async (payload: any) => {
    const res = await fetch(`${apiBaseUrl}/admin/nonprofit/volunteers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) await loadData();
  };

  if (loading) return <div className="p-8 text-gray-500">Loading volunteer workspace...</div>;

  return (
    <div className="p-6 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Volunteer Management</h1>
        <p className="text-sm text-gray-500 mb-6">Approve volunteer applications, publish opportunities, assign shifts, and log verified hours.</p>

        <div className="flex gap-2 mb-6">
          {(["volunteers", "opportunities", "assignments"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold capitalize ${
                tab === t ? "bg-emerald-600 text-white" : "bg-white text-gray-700 border border-gray-200"
              }`}
            >
              {t} ({t === "volunteers" ? volunteers.length : t === "opportunities" ? opportunities.length : assignments.length})
            </button>
          ))}
        </div>

        {tab === "volunteers" && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600 border-b">
                <tr>
                  <th className="p-4">Volunteer</th>
                  <th className="p-4">Skills</th>
                  <th className="p-4">Availability</th>
                  <th className="p-4">Hours</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {volunteers.length === 0 ? (
                  <tr><td colSpan={6} className="p-8 text-center text-gray-400">No volunteer applications yet.</td></tr>
                ) : volunteers.map((v) => (
                  <tr key={v.id}>
                    <td className="p-4">
                      <p className="font-semibold text-gray-900">{v.fullName}</p>
                      <p className="text-xs text-gray-500">{v.email} {v.phone ? `• ${v.phone}` : ""}</p>
                    </td>
                    <td className="p-4">{(v.skills || []).join(", ") || "—"}</td>
                    <td className="p-4">{v.availability || "—"}</td>
                    <td className="p-4 font-bold">{v.totalHours || 0} hrs</td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        v.status === "APPROVED" ? "bg-emerald-100 text-emerald-700" :
                        v.status === "PENDING" ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-600"
                      }`}>{v.status}</span>
                    </td>
                    <td className="p-4 text-right space-x-2">
                      {v.status !== "APPROVED" && (
                        <button
                          onClick={() => postAction({ action: "REVIEW_VOLUNTEER", volunteerId: v.id, status: "APPROVED" })}
                          className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-semibold"
                        >
                          <CheckIcon className="w-4 h-4 inline mr-1" />Approve
                        </button>
                      )}
                      {v.status === "PENDING" && (
                        <button
                          onClick={() => postAction({ action: "REVIEW_VOLUNTEER", volunteerId: v.id, status: "REJECTED" })}
                          className="px-3 py-1 bg-red-50 text-red-700 rounded-lg text-xs font-semibold"
                        >
                          Reject
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "opportunities" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await postAction({
                  action: "CREATE_OPPORTUNITY",
                  title: oppForm.title,
                  description: oppForm.description,
                  location: oppForm.location,
                  slots: Number(oppForm.slots) || 10,
                });
                setOppForm({ title: "", description: "", location: "", slots: "10" });
              }}
              className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-3 h-fit"
            >
              <h2 className="font-bold text-lg flex items-center gap-2"><PlusIcon className="w-5 h-5" /> New Opportunity</h2>
              <input
                required
                placeholder="Opportunity Title"
                value={oppForm.title}
                onChange={(e) => setOppForm({ ...oppForm, title: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
              <textarea
                placeholder="Description"
                value={oppForm.description}
                onChange={(e) => setOppForm({ ...oppForm, description: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
              <input
                placeholder="Location"
                value={oppForm.location}
                onChange={(e) => setOppForm({ ...oppForm, location: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
              <input
                type="number"
                placeholder="Slots"
                value={oppForm.slots}
                onChange={(e) => setOppForm({ ...oppForm, slots: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
              <button type="submit" className="w-full py-2 bg-emerald-600 text-white rounded-lg font-semibold text-sm">
                Publish Opportunity
              </button>
            </form>

            <div className="lg:col-span-2 space-y-4">
              {opportunities.map((o) => (
                <div key={o.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
                  <div className="flex justify-between">
                    <h3 className="font-bold text-gray-900">{o.title}</h3>
                    <span className="text-xs px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-full font-semibold">{o.status}</span>
                  </div>
                  <p className="text-sm text-gray-600 mt-1">{o.description}</p>
                  <p className="text-xs text-gray-400 mt-2">Location: {o.location || "Flexible"} • Slots: {o.slots}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "assignments" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!assignForm.volunteerId || !assignForm.opportunityId) return;
                await postAction({ action: "ASSIGN_VOLUNTEER", ...assignForm });
                setAssignForm({ volunteerId: "", opportunityId: "" });
              }}
              className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-3 h-fit"
            >
              <h2 className="font-bold text-lg">Assign Volunteer</h2>
              <select
                required
                value={assignForm.volunteerId}
                onChange={(e) => setAssignForm({ ...assignForm, volunteerId: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              >
                <option value="">Select Approved Volunteer</option>
                {volunteers.filter((v) => v.status === "APPROVED").map((v) => (
                  <option key={v.id} value={v.id}>{v.fullName}</option>
                ))}
              </select>
              <select
                required
                value={assignForm.opportunityId}
                onChange={(e) => setAssignForm({ ...assignForm, opportunityId: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              >
                <option value="">Select Opportunity</option>
                {opportunities.map((o) => (
                  <option key={o.id} value={o.id}>{o.title}</option>
                ))}
              </select>
              <button type="submit" className="w-full py-2 bg-emerald-600 text-white rounded-lg font-semibold text-sm">
                Assign
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3">
              {assignments.map((a) => (
                <div key={a.id} className="bg-white p-4 rounded-xl border border-gray-100 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-gray-900">{a.volunteer?.fullName} → {a.opportunity?.title}</p>
                    <p className="text-xs text-gray-500">Status: {a.status} • Logged: {a.hoursLogged} hrs</p>
                  </div>
                  <button
                    onClick={() => {
                      const hrs = prompt("Enter total hours completed:", String(a.hoursLogged || 4));
                      if (hrs !== null && !isNaN(Number(hrs)) && Number(hrs) > 0) {
                        postAction({ action: "LOG_HOURS", assignmentId: a.id, hoursLogged: Number(hrs), status: "COMPLETED" });
                      }
                    }}
                    className="px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-semibold flex items-center gap-1"
                  >
                    <ClockIcon className="w-4 h-4" /> Log Hours
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
