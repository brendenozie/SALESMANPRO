"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { BuildingOfficeIcon, ShieldCheckIcon, CheckCircleIcon, AdjustmentsHorizontalIcon } from "@heroicons/react/24/outline";
import { DEFAULT_ENABLED_MODULES, EnabledModulesMap, ORGANIZATION_PRESETS, NonprofitModuleKey } from "@/lib/nonprofit/presets";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

const ORG_TYPES = [
  { value: "NGO", label: "Non-Governmental Organization (NGO)" },
  { value: "CBO", label: "Community-Based Organization (CBO)" },
  { value: "FOUNDATION", label: "Foundation" },
  { value: "CHARITY", label: "Charitable Trust / Charity" },
  { value: "ASSOCIATION", label: "Association" },
  { value: "VOLUNTEER_ORG", label: "Volunteer Organization" },
  { value: "COMMUNITY_GROUP", label: "Community Group" },
  { value: "FAITH_BASED", label: "Faith-Based Charity" },
  { value: "SOCIAL_ENTERPRISE", label: "Social Enterprise (Public Benefit)" },
];

export default function NonprofitSettingsPage() {
  const params = useParams();
  const slug = params?.slug as string;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    organizationType: "NGO",
    legalName: "",
    registrationNumber: "",
    taxExemptNumber: "",
    missionStatement: "",
    visionStatement: "",
    objectivesText: "",
    regionsText: "",
    departmentsText: "",
    foundedYear: "",
    safeguardingPolicy: "",
    privacyPolicyUrl: "",
    dataProtectionOfficer: "",
    dataRetentionDays: "2555",
    membershipFeeAmount: "0",
    membershipCurrency: "KES",
    autoApproveMembers: false,
  });
  const [enabledModules, setEnabledModules] = useState<EnabledModulesMap>(DEFAULT_ENABLED_MODULES);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/admin/nonprofit/profile`);
        if (res.ok) {
          const json = await res.json();
          const p = json?.data?.profile;
          const c = json?.data?.company;
          if (p) {
            setForm({
              organizationType: p.organizationType || "NGO",
              legalName: p.legalName || c?.name || "",
              registrationNumber: p.registrationNumber || "",
              taxExemptNumber: p.taxExemptNumber || "",
              missionStatement: p.missionStatement || "",
              visionStatement: p.visionStatement || "",
              objectivesText: (p.objectives || []).join("\n"),
              regionsText: (p.operatingRegions || []).join(", "),
              departmentsText: (p.departments || []).join(", "),
              foundedYear: p.foundedYear ? String(p.foundedYear) : "",
              safeguardingPolicy: p.safeguardingPolicy || "",
              privacyPolicyUrl: p.privacyPolicyUrl || "",
              dataProtectionOfficer: p.dataProtectionOfficer || "",
              dataRetentionDays: String(p.dataRetentionDays ?? 2555),
              membershipFeeAmount: String(p.membershipFeeAmount ?? 0),
              membershipCurrency: p.membershipCurrency || c?.currency || "KES",
              autoApproveMembers: Boolean(p.autoApproveMembers),
            });
            if (p.enabledModules && typeof p.enabledModules === "object") {
              setEnabledModules({ ...DEFAULT_ENABLED_MODULES, ...(p.enabledModules as any) });
            }
          } else if (c) {
            setForm((prev) => ({
              ...prev,
              legalName: c.name || "",
              membershipCurrency: c.currency || "KES",
            }));
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, [slug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const payload = {
        organizationType: form.organizationType,
        legalName: form.legalName || null,
        registrationNumber: form.registrationNumber || null,
        taxExemptNumber: form.taxExemptNumber || null,
        missionStatement: form.missionStatement || null,
        visionStatement: form.visionStatement || null,
        objectives: form.objectivesText.split("\n").map((s) => s.trim()).filter(Boolean),
        operatingRegions: form.regionsText.split(",").map((s) => s.trim()).filter(Boolean),
        departments: form.departmentsText.split(",").map((s) => s.trim()).filter(Boolean),
        foundedYear: form.foundedYear ? Number(form.foundedYear) : null,
        safeguardingPolicy: form.safeguardingPolicy || null,
        privacyPolicyUrl: form.privacyPolicyUrl || null,
        dataProtectionOfficer: form.dataProtectionOfficer || null,
        dataRetentionDays: Number(form.dataRetentionDays) || 2555,
        membershipFeeAmount: Number(form.membershipFeeAmount) || 0,
        membershipCurrency: form.membershipCurrency || "KES",
        autoApproveMembers: form.autoApproveMembers,
        enabledModules,
      };

      const res = await fetch(`${apiBaseUrl}/admin/nonprofit/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to save organization profile");
      }
      setMessage("Organization profile and compliance settings saved.");
    } catch (err: any) {
      setError(err.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-gray-500">Loading organization profile...</div>;
  }

  return (
    <div className="p-6 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <BuildingOfficeIcon className="w-8 h-8 text-emerald-600" />
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Organization Profile & Governance</h1>
            <p className="text-sm text-gray-500">Configure legal identity, mission, operating regions, and Kenya DPA 2019 / safeguarding compliance.</p>
          </div>
        </div>

        {message && (
          <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-2">
            <CheckCircleIcon className="w-5 h-5" /> {message}
          </div>
        )}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6 bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-gray-100">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Organization Operating Model</label>
              <select
                value={form.organizationType}
                onChange={(e) => setForm({ ...form, organizationType: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                {ORG_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Legal Name</label>
              <input
                type="text"
                value={form.legalName}
                onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Registration Number (NGO Board / PBO / Society)</label>
              <input
                type="text"
                value={form.registrationNumber}
                onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tax Exemption / KRA PIN Reference</label>
              <input
                type="text"
                value={form.taxExemptNumber}
                onChange={(e) => setForm({ ...form, taxExemptNumber: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Mission Statement</label>
              <textarea
                rows={3}
                value={form.missionStatement}
                onChange={(e) => setForm({ ...form, missionStatement: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Vision Statement</label>
              <textarea
                rows={3}
                value={form.visionStatement}
                onChange={(e) => setForm({ ...form, visionStatement: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Strategic Objectives (one per line)</label>
            <textarea
              rows={3}
              value={form.objectivesText}
              onChange={(e) => setForm({ ...form, objectivesText: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Operating Regions (comma-separated)</label>
              <input
                type="text"
                value={form.regionsText}
                onChange={(e) => setForm({ ...form, regionsText: e.target.value })}
                placeholder="Nairobi, Kisumu, Mombasa"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Departments / Units (comma-separated)</label>
              <input
                type="text"
                value={form.departmentsText}
                onChange={(e) => setForm({ ...form, departmentsText: e.target.value })}
                placeholder="Programs, Finance, Outreach"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Founded Year</label>
              <input
                type="number"
                value={form.foundedYear}
                onChange={(e) => setForm({ ...form, foundedYear: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-4">
              <ShieldCheckIcon className="w-5 h-5 text-emerald-600" />
              Safeguarding & Data Protection (Kenya DPA 2019)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Data Protection Officer</label>
                <input
                  type="text"
                  value={form.dataProtectionOfficer}
                  onChange={(e) => setForm({ ...form, dataProtectionOfficer: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Retention Period (Days)</label>
                <input
                  type="number"
                  value={form.dataRetentionDays}
                  onChange={(e) => setForm({ ...form, dataRetentionDays: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Membership Fee ({form.membershipCurrency})</label>
                <input
                  type="number"
                  value={form.membershipFeeAmount}
                  onChange={(e) => setForm({ ...form, membershipFeeAmount: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
            </div>
            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Safeguarding Policy Summary</label>
              <textarea
                rows={2}
                value={form.safeguardingPolicy}
                onChange={(e) => setForm({ ...form, safeguardingPolicy: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-700 mt-3">
              <input
                type="checkbox"
                checked={form.autoApproveMembers}
                onChange={(e) => setForm({ ...form, autoApproveMembers: e.target.checked })}
              />
              Auto-approve new membership applications
            </label>
          </div>

          <div className="pt-4 border-t border-gray-100">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-2">
              <AdjustmentsHorizontalIcon className="w-5 h-5 text-emerald-600" />
              Configurable Organizational Model & Active Modules
            </h2>
            <p className="text-xs text-gray-500 mb-4">
              Choose a preset tailored to your organization or toggle individual modules on/off.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
              {Object.entries(ORGANIZATION_PRESETS).map(([key, preset]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setForm((prev) => ({ ...prev, organizationType: preset.organizationType }));
                    setEnabledModules({ ...preset.modules });
                  }}
                  className="text-left p-3.5 rounded-xl border border-gray-200 hover:border-emerald-500 hover:bg-emerald-50/40 transition"
                >
                  <p className="font-semibold text-sm text-gray-900">{preset.label}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{preset.description}</p>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {(Object.keys(DEFAULT_ENABLED_MODULES) as NonprofitModuleKey[]).map((mod) => (
                <label key={mod} className="flex items-center gap-2 text-xs font-medium text-gray-700 bg-gray-50 px-3 py-2 rounded-lg">
                  <input
                    type="checkbox"
                    checked={enabledModules[mod]}
                    onChange={(e) => setEnabledModules({ ...enabledModules, [mod]: e.target.checked })}
                  />
                  <span className="capitalize">{mod.replace(/([A-Z])/g, " $1")}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Organization Profile"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
