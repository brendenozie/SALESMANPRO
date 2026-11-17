"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheckIcon, PlusIcon, HeartIcon } from "@heroicons/react/24/outline";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function BeneficiariesAdminPage() {
  const [beneficiaries, setBeneficiaries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: "",
    category: "INDIVIDUAL",
    contactPhone: "",
    region: "",
    consentObtained: false,
    isMinorOrVulnerable: false,
    safeguardingNotes: "",
  });
  const [assistForm, setAssistForm] = useState<{ beneficiaryId: string; assistanceType: string; description: string; amountOrValue: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/nonprofit/beneficiaries`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Access denied or failed to load");
      setBeneficiaries(json?.data?.data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const postAction = async (payload: any) => {
    const res = await fetch(`${apiBaseUrl}/admin/nonprofit/beneficiaries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.message || "Operation failed");
      return false;
    }
    await loadData();
    return true;
  };

  if (loading) return <div className="p-8 text-gray-500">Loading protected beneficiary registry...</div>;

  return (
    <div className="p-6 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <ShieldCheckIcon className="w-8 h-8 text-rose-600" />
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Beneficiary & Service Delivery (Protected)</h1>
            <p className="text-sm text-gray-500">Strict RBAC & DPA 2019 safeguarding. All record access and assistance deliveries are audit-logged.</p>
          </div>
        </div>

        {error && <div className="p-4 bg-red-50 text-red-700 rounded-xl mb-6">{error}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await postAction({ action: "REGISTER_BENEFICIARY", ...form });
              if (ok) setForm({ fullName: "", category: "INDIVIDUAL", contactPhone: "", region: "", consentObtained: false, isMinorOrVulnerable: false, safeguardingNotes: "" });
            }}
            className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-3 h-fit"
          >
            <h2 className="font-bold text-lg flex items-center gap-2"><PlusIcon className="w-5 h-5" /> Register Beneficiary</h2>
            <input required placeholder="Full Name / Household ID" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm">
              <option value="INDIVIDUAL">Individual</option>
              <option value="HOUSEHOLD">Household / Family</option>
              <option value="GROUP">Community Group</option>
              <option value="INSTITUTION">Institution</option>
            </select>
            <input placeholder="Contact Phone" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <input placeholder="Region / Ward" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <label className="flex items-center gap-2 text-xs text-gray-700">
              <input type="checkbox" required checked={form.consentObtained} onChange={(e) => setForm({ ...form, consentObtained: e.target.checked })} />
              Informed consent obtained (Kenya DPA 2019)
            </label>
            <label className="flex items-center gap-2 text-xs text-rose-700 font-semibold">
              <input type="checkbox" checked={form.isMinorOrVulnerable} onChange={(e) => setForm({ ...form, isMinorOrVulnerable: e.target.checked })} />
              Minor or vulnerable person (safeguarding flag)
            </label>
            <textarea placeholder="Safeguarding / Case Notes" value={form.safeguardingNotes} onChange={(e) => setForm({ ...form, safeguardingNotes: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <button type="submit" className="w-full py-2.5 bg-rose-600 text-white rounded-lg font-semibold text-sm">Register Beneficiary</button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {beneficiaries.map((b) => (
              <div key={b.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-xs font-mono text-gray-400">{b.referenceCode}</p>
                    <h3 className="font-bold text-lg text-gray-900">{b.fullName}</h3>
                    <p className="text-xs text-gray-500">{b.category} {b.region ? `• ${b.region}` : ""} • Eligibility: {b.eligibilityStatus}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">{b.caseStatus}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {b.eligibilityStatus === "PENDING" && (
                    <button onClick={() => postAction({ action: "UPDATE_CASE", beneficiaryId: b.id, eligibilityStatus: "VERIFIED", caseStatus: "IN_PROGRESS" })} className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-semibold">
                      Verify Eligibility
                    </button>
                  )}
                  <button
                    onClick={() => setAssistForm({ beneficiaryId: b.id, assistanceType: "FOOD", description: "", amountOrValue: "0" })}
                    className="px-3 py-1 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-semibold flex items-center gap-1"
                  >
                    <HeartIcon className="w-3.5 h-3.5" /> Record Assistance
                  </button>
                  {b.caseStatus !== "CLOSED" && (
                    <button onClick={() => postAction({ action: "UPDATE_CASE", beneficiaryId: b.id, caseStatus: "CLOSED" })} className="px-3 py-1 bg-gray-100 text-gray-700 rounded-lg text-xs font-semibold">
                      Close Case
                    </button>
                  )}
                </div>
                {b.assistances?.length > 0 && (
                  <div className="mt-3 pt-3 border-t space-y-1">
                    {b.assistances.map((a: any) => (
                      <p key={a.id} className="text-xs text-gray-600">
                        • [{a.assistanceType}] {a.description} (Value: {a.amountOrValue}) — {new Date(a.deliveredAt).toLocaleDateString()}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {assistForm && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await postAction({
                  action: "RECORD_ASSISTANCE",
                  beneficiaryId: assistForm.beneficiaryId,
                  assistanceType: assistForm.assistanceType,
                  description: assistForm.description,
                  amountOrValue: Number(assistForm.amountOrValue) || 0,
                });
                if (ok) setAssistForm(null);
              }}
              className="bg-white rounded-2xl p-6 max-w-md w-full space-y-3"
            >
              <h3 className="font-bold text-lg">Record Service / Assistance Delivery</h3>
              <select value={assistForm.assistanceType} onChange={(e) => setAssistForm({ ...assistForm, assistanceType: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm">
                <option value="FOOD">Food Distribution</option>
                <option value="EDUCATION">Educational Support</option>
                <option value="HEALTHCARE">Healthcare Assistance</option>
                <option value="FINANCIAL">Financial Assistance</option>
                <option value="SHELTER">Shelter Support</option>
                <option value="TRAINING">Skills Training</option>
                <option value="EMERGENCY">Emergency Relief</option>
                <option value="OTHER">Other</option>
              </select>
              <input required placeholder="Description of assistance" value={assistForm.description} onChange={(e) => setAssistForm({ ...assistForm, description: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
              <input type="number" placeholder="Estimated Value / Amount" value={assistForm.amountOrValue} onChange={(e) => setAssistForm({ ...assistForm, amountOrValue: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAssistForm(null)} className="px-4 py-2 text-gray-600 text-sm">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-rose-600 text-white rounded-lg text-sm font-semibold">Save Delivery</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
