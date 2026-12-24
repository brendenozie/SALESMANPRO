"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ClipboardDocumentCheckIcon,
  HeartIcon,
  UserGroupIcon,
  CheckCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

interface QueueItem {
  id: string;
  patientId: string | null;
  patientUserId: string;
  patientName: string;
  patientPhone: string;
  doctorId: string | null;
  doctorName: string;
  service: string;
  date: string;
  time: string;
  status: string;
  hasTriage: boolean;
  triageLevel: string | null;
  vitalsSummary: {
    bloodPressure?: string | null;
    pulseRate?: number | null;
    temperature?: number | null;
    oxygenSaturation?: number | null;
  } | null;
}

interface EncounterRecord {
  id: string;
  triageLevel: string;
  bloodPressure?: string;
  pulseRate?: number;
  temperature?: number;
  oxygenSaturation?: number;
  allergies?: string[];
  chiefComplaint?: string;
  clinicalNotes?: string;
  assessment?: string;
  treatmentPlan?: string;
  createdAt: string;
  amendments?: any[];
}

export default function HealthQueueClient({
  companyId,
}: {
  companyId: string;
  slug: string;
}) {
  const [date, setDate] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Vitals / EMR Modal
  const [activeItem, setActiveItem] = useState<QueueItem | null>(null);
  const [emrHistory, setEmrHistory] = useState<EncounterRecord[]>([]);
  const [vitalsForm, setVitalsForm] = useState({
    triageLevel: "NORMAL",
    bloodPressure: "",
    pulseRate: "",
    temperature: "",
    respiratoryRate: "",
    oxygenSaturation: "",
    weightKg: "",
    heightCm: "",
    allergies: "",
    chiefComplaint: "",
    clinicalNotes: "",
    assessment: "",
    treatmentPlan: "",
  });
  const [savingEmr, setSavingEmr] = useState(false);

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ companyId, date, status: statusFilter });
      const res = await fetch(`/api/admin/health-queue?${params.toString()}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to load reception queue");
      }
      setQueue(Array.isArray(json.data) ? json.data : []);
    } catch (e: any) {
      setError(e.message || "Error loading queue");
    } finally {
      setLoading(false);
    }
  }, [companyId, date, statusFilter]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const updateQueueStatus = async (appointmentId: string, nextStatus: string) => {
    try {
      const res = await fetch("/api/admin/health-queue", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, appointmentId, status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to update status");
      }
      fetchQueue();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const openVitalsEmrModal = async (item: QueueItem) => {
    setActiveItem(item);
    setEmrHistory([]);
    setVitalsForm({
      triageLevel: "NORMAL",
      bloodPressure: "",
      pulseRate: "",
      temperature: "",
      respiratoryRate: "",
      oxygenSaturation: "",
      weightKg: "",
      heightCm: "",
      allergies: "",
      chiefComplaint: "",
      clinicalNotes: "",
      assessment: "",
      treatmentPlan: "",
    });

    try {
      const params = new URLSearchParams({ companyId });
      if (item.patientId) params.set("patientId", item.patientId);
      else params.set("patientUserId", item.patientUserId);

      const res = await fetch(`/api/admin/health-emr?${params.toString()}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success && Array.isArray(json.data?.encounters)) {
        setEmrHistory(json.data.encounters);
      }
    } catch {}
  };

  const handleSaveEncounter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    setSavingEmr(true);
    try {
      const res = await fetch("/api/admin/health-emr", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          patientId: activeItem.patientId,
          patientUserId: activeItem.patientUserId,
          appointmentId: activeItem.id,
          doctorId: activeItem.doctorId,
          ...vitalsForm,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to save clinical encounter");
      }
      setActiveItem(null);
      fetchQueue();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingEmr(false);
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "CHECKED_IN":
        return "bg-sky-100 text-sky-800";
      case "WAITING":
        return "bg-amber-100 text-amber-800";
      case "IN_CONSULTATION":
        return "bg-indigo-100 text-indigo-800";
      case "COMPLETED":
        return "bg-green-100 text-green-800";
      case "NO_SHOW":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div className="flex items-center gap-3">
            <UserGroupIcon className="w-8 h-8 text-teal-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                Reception Queue, Triage & Vitals / EMR
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Check in patients, manage waiting queues, and record nursing vitals & clinical encounters.
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
            >
              <option value="ALL">All Queue Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="CHECKED_IN">Checked In</option>
              <option value="WAITING">Waiting</option>
              <option value="IN_CONSULTATION">In Consultation</option>
              <option value="COMPLETED">Completed</option>
              <option value="NO_SHOW">No-Show</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>
        )}

        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-gray-500">Loading clinic queue...</div>
          ) : queue.length === 0 ? (
            <div className="p-10 text-center text-gray-500">
              No appointments in queue for {date}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Time
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Patient
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Service / Clinician
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Triage / Vitals
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                      Queue Status
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">
                      Workflow Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                  {queue.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3 text-sm font-medium text-gray-900 dark:text-white">
                        {item.time}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-900 dark:text-white">
                          {item.patientName}
                        </div>
                        <div className="text-xs text-gray-400">{item.patientPhone}</div>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                        <div>{item.service}</div>
                        <div className="text-xs text-gray-400">{item.doctorName}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {item.hasTriage ? (
                          <div className="space-y-0.5 text-gray-700 dark:text-gray-200">
                            <span className="inline-block px-2 py-0.5 rounded bg-teal-50 text-teal-700 font-semibold">
                              {item.triageLevel}
                            </span>
                            {item.vitalsSummary?.bloodPressure && (
                              <div>BP: {item.vitalsSummary.bloodPressure}</div>
                            )}
                            {item.vitalsSummary?.temperature && (
                              <div>Temp: {item.vitalsSummary.temperature}°C</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-400 italic">Not recorded</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${statusBadge(
                            item.status,
                          )}`}
                        >
                          {item.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        {(item.status === "PENDING" ||
                          item.status === "CONFIRMED" ||
                          item.status === "SCHEDULED") && (
                          <button
                            onClick={() => updateQueueStatus(item.id, "CHECKED_IN")}
                            className="px-2.5 py-1 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold"
                          >
                            Check In
                          </button>
                        )}
                        {item.status === "CHECKED_IN" && (
                          <button
                            onClick={() => updateQueueStatus(item.id, "WAITING")}
                            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold"
                          >
                            To Waiting
                          </button>
                        )}
                        {item.status === "WAITING" && (
                          <button
                            onClick={() => updateQueueStatus(item.id, "IN_CONSULTATION")}
                            className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold"
                          >
                            Start Consult
                          </button>
                        )}
                        {["PENDING", "SCHEDULED", "CONFIRMED"].includes(item.status) && (
                          <button
                            onClick={() => updateQueueStatus(item.id, "NO_SHOW")}
                            className="px-2.5 py-1 bg-gray-200 hover:bg-gray-300 text-gray-800 dark:bg-gray-700 dark:text-gray-100 rounded-lg text-xs font-semibold"
                          >
                            No show
                          </button>
                        )}
                        {item.status === "PENDING" && (
                          <button
                            onClick={() => updateQueueStatus(item.id, "CONFIRMED")}
                            className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold"
                          >
                            Confirm
                          </button>
                        )}
                        {item.status === "IN_CONSULTATION" && (
                          <button
                            onClick={() => updateQueueStatus(item.id, "COMPLETED")}
                            className="px-2.5 py-1 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircleIcon className="w-3.5 h-3.5" /> Complete
                          </button>
                        )}
                        <button
                          onClick={() => openVitalsEmrModal(item)}
                          className="px-2.5 py-1 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <HeartIcon className="w-3.5 h-3.5" /> Vitals / EMR
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {activeItem && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white dark:bg-gray-800 rounded-2xl max-w-3xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-3 mb-4 border-b border-gray-200 dark:border-gray-700">
              <div className="flex items-center gap-2">
                <ClipboardDocumentCheckIcon className="w-6 h-6 text-teal-600" />
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  Triage, Vitals & EMR — {activeItem.patientName}
                </h2>
              </div>
              <button onClick={() => setActiveItem(null)} className="p-1 text-gray-400 hover:text-gray-600">
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSaveEncounter} className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600">Triage Level</label>
                  <select
                    value={vitalsForm.triageLevel}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, triageLevel: e.target.value })}
                    className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                  >
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="URGENT">Urgent</option>
                    <option value="EMERGENCY">Emergency</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600">BP (mmHg)</label>
                  <input
                    type="text"
                    placeholder="120/80"
                    value={vitalsForm.bloodPressure}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressure: e.target.value })}
                    className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600">Pulse (bpm)</label>
                  <input
                    type="number"
                    placeholder="72"
                    value={vitalsForm.pulseRate}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, pulseRate: e.target.value })}
                    className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600">Temp (°C)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="36.8"
                    value={vitalsForm.temperature}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, temperature: e.target.value })}
                    className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600">SpO₂ (%)</label>
                  <input
                    type="number"
                    placeholder="98"
                    value={vitalsForm.oxygenSaturation}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, oxygenSaturation: e.target.value })}
                    className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600">Resp. Rate</label>
                  <input
                    type="number"
                    placeholder="16"
                    value={vitalsForm.respiratoryRate}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, respiratoryRate: e.target.value })}
                    className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600">Weight (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="70"
                    value={vitalsForm.weightKg}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, weightKg: e.target.value })}
                    className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600">Height (cm)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="175"
                    value={vitalsForm.heightCm}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, heightCm: e.target.value })}
                    className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-600">
                  Known Allergies (comma-separated)
                </label>
                <input
                  type="text"
                  placeholder="e.g., Penicillin, Sulfa"
                  value={vitalsForm.allergies}
                  onChange={(e) => setVitalsForm({ ...vitalsForm, allergies: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-600">Presenting / Chief Complaint</label>
                <input
                  type="text"
                  placeholder="Primary symptoms or reason for visit"
                  value={vitalsForm.chiefComplaint}
                  onChange={(e) => setVitalsForm({ ...vitalsForm, chiefComplaint: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600">Clinical Notes</label>
                  <textarea
                    rows={3}
                    value={vitalsForm.clinicalNotes}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, clinicalNotes: e.target.value })}
                    className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600">Assessment & Treatment Plan</label>
                  <textarea
                    rows={3}
                    value={vitalsForm.treatmentPlan}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, treatmentPlan: e.target.value })}
                    className="w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="px-4 py-2 rounded-xl border text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEmr}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {savingEmr ? "Saving..." : "Save Clinical Encounter"}
                </button>
              </div>
            </form>

            {emrHistory.length > 0 && (
              <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
                <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200 mb-3">
                  Longitudinal Encounter History ({emrHistory.length})
                </h3>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {emrHistory.map((enc) => (
                    <div
                      key={enc.id}
                      className="p-3 rounded-xl bg-gray-50 dark:bg-gray-700 text-xs space-y-1"
                    >
                      <div className="flex justify-between font-semibold">
                        <span>Triage: {enc.triageLevel}</span>
                        <span>{new Date(enc.createdAt).toLocaleString()}</span>
                      </div>
                      <div>
                        Vitals: BP {enc.bloodPressure || "-"} • Pulse {enc.pulseRate || "-"} • Temp{" "}
                        {enc.temperature || "-"}°C • SpO₂ {enc.oxygenSaturation || "-"}%
                      </div>
                      {enc.allergies && enc.allergies.length > 0 && (
                        <div className="text-red-600 font-semibold">
                          Allergies: {enc.allergies.join(", ")}
                        </div>
                      )}
                      {enc.chiefComplaint && <div>Complaint: {enc.chiefComplaint}</div>}
                      {enc.clinicalNotes && <div>Notes: {enc.clinicalNotes}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
