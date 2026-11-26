"use client";

import React, { useState, useEffect } from "react";
import {
  SparklesIcon,
  ShieldCheckIcon,
  ExclamationTriangleIcon,
  PaperAirplaneIcon,
  PauseIcon,
  PlayIcon,
  CheckCircleIcon,
  EnvelopeIcon,
} from "@heroicons/react/24/outline";
import { CrmScope } from "@/lib/crm/constants";
import {
  INDUSTRY_OUTREACH_LIBRARY,
  IndustryOutreachTemplate,
} from "@/lib/crm/industryMessagingLibrary";
import { DEFAULT_LANDING_PAGE_URL } from "@/lib/crm/acquisitionTemplates";

interface CampaignStudioTabProps {
  companyId: string;
  crmScope: CrmScope;
  isSuperAdmin: boolean;
}

export default function CampaignStudioTab({
  companyId,
  crmScope,
  isSuperAdmin,
}: CampaignStudioTabProps) {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Preflight modal
  const [preflight, setPreflight] = useState<any>(null);
  const [preflightLoading, setPreflightLoading] = useState(false);

  // Test email state
  const [testEmail, setTestEmail] = useState("");
  const [sendingTest, setSendingTest] = useState(false);

  // 20-Industry Template Library state
  const [showIndustryLibrary, setShowIndustryLibrary] = useState(false);
  const [selectedIndustry, setSelectedIndustry] = useState<IndustryOutreachTemplate>(
    INDUSTRY_OUTREACH_LIBRARY[0]
  );
  const [creatingFromTemplate, setCreatingFromTemplate] = useState(false);

  const handleCreateFromIndustry = async (channel: "EMAIL" | "WHATSAPP") => {
    setCreatingFromTemplate(true);
    try {
      const res = await fetch(`/api/admin/outreach/campaigns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: crmScope,
          campaignType: "BROADCAST",
          name: `${selectedIndustry.industry} — ${channel} Outreach`,
          objective: "LEAD_OUTREACH",
          channel,
          contentSubject: channel === "EMAIL" ? selectedIndustry.emailSubject : undefined,
          contentBody: channel === "EMAIL" ? selectedIndustry.emailBody : selectedIndustry.whatsappIntro,
          headline: selectedIndustry.oneSentenceValueProp,
          ctaLabel: selectedIndustry.ctaLabel,
          ctaUrl: `${DEFAULT_LANDING_PAGE_URL}?utm_source=${channel.toLowerCase()}&utm_medium=crm&utm_campaign=${selectedIndustry.id}`,
          dailySendLimit: 25,
          batchSize: 25,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showNotice(`Created DRAFT ${channel} campaign for ${selectedIndustry.industry}.`);
        setShowIndustryLibrary(false);
        fetchCampaigns();
      } else {
        showNotice(json.message || "Failed to create campaign.");
      }
    } finally {
      setCreatingFromTemplate(false);
    }
  };

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const fetchCampaigns = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/outreach/campaigns?companyId=${companyId}&scope=${crmScope}&limit=20`
      );
      const json = await res.json();
      if (json.success) {
        setCampaigns(json.data?.campaigns || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCampaigns();
  }, [companyId, crmScope]);

  const handleSeedAcquisition = async () => {
    setSeeding(true);
    try {
      const res = await fetch(`/api/admin/outreach/campaigns/seed-acquisition`, {
        method: "POST",
      });
      const json = await res.json();
      if (json.success) {
        showNotice("Created verified 6-step SalesmanPro Acquisition Campaign in DRAFT mode.");
        fetchCampaigns();
      } else {
        showNotice(json.message || "Failed to seed campaign.");
      }
    } finally {
      setSeeding(false);
    }
  };

  const runPreflight = async (campaignId: string) => {
    setPreflightLoading(true);
    try {
      const res = await fetch(
        `/api/admin/outreach/campaigns/${campaignId}/preflight?companyId=${companyId}&scope=${crmScope}`
      );
      const json = await res.json();
      if (json.success) {
        setPreflight(json.data);
      } else {
        showNotice(json.message || "Preflight check failed.");
      }
    } finally {
      setPreflightLoading(false);
    }
  };

  const handleCampaignAction = async (
    campaignId: string,
    action: "approve" | "execute" | "pause" | "resume" | "cancel"
  ) => {
    const res = await fetch(`/api/admin/outreach/campaigns/${campaignId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    showNotice(json.message || `Action '${action}' applied.`);
    fetchCampaigns();
    if (preflight?.campaignId === campaignId) setPreflight(null);
  };

  const handleTestSend = async (campaignId: string) => {
    if (!testEmail.includes("@")) {
      showNotice("Enter a valid test email address first.");
      return;
    }
    setSendingTest(true);
    try {
      const res = await fetch(`/api/admin/outreach/campaigns/${campaignId}/test-send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testEmail, scope: crmScope, stepOrder: 1 }),
      });
      const json = await res.json();
      showNotice(json.message || "Test send completed.");
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {crmScope === "PLATFORM"
              ? "SalesmanPro Acquisition Email Campaigns"
              : "Store Outreach Campaigns"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Every campaign runs through a mandatory pre-send safety gate, suppression filter, and
            controlled daily batch limit.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowIndustryLibrary((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <EnvelopeIcon className="h-4 w-4 text-indigo-600" />
            {showIndustryLibrary ? "Hide 20-Industry Library" : "20-Industry Templates"}
          </button>
          {isSuperAdmin && crmScope === "PLATFORM" && (
            <button
              onClick={handleSeedAcquisition}
              disabled={seeding}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <SparklesIcon className="h-4 w-4" />
              {seeding
                ? "Creating Sequence..."
                : "Create Verified 6-Email Acquisition Sequence (Draft)"}
            </button>
          )}
        </div>
      </div>

      {showIndustryLibrary && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                SalesmanPro 20-Industry Outreach Library (Outcome-Focused)
              </h3>
              <p className="text-xs text-slate-500">
                Select an industry to preview its verified Email &amp; WhatsApp templates and create
                a DRAFT campaign in one click.
              </p>
            </div>
            <select
              value={selectedIndustry.id}
              onChange={(e) => {
                const found = INDUSTRY_OUTREACH_LIBRARY.find((t) => t.id === e.target.value);
                if (found) setSelectedIndustry(found);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium"
            >
              {INDUSTRY_OUTREACH_LIBRARY.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.industry} ({t.segment})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <div className="font-semibold text-indigo-600 dark:text-indigo-400">
                Initial Email — Subject: {selectedIndustry.emailSubject}
              </div>
              <pre className="whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-300 leading-relaxed">
                {selectedIndustry.emailBody}
              </pre>
              <button
                onClick={() => handleCreateFromIndustry("EMAIL")}
                disabled={creatingFromTemplate}
                className="mt-2 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                Create Draft Email Campaign
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                WhatsApp Introduction
              </div>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {selectedIndustry.whatsappIntro}
              </p>
              <div className="rounded-md bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Suggested 5-Min Demo:
                </div>
                <div className="text-slate-600 dark:text-slate-400">
                  {selectedIndustry.suggestedDemo}
                </div>
              </div>
              <button
                onClick={() => handleCreateFromIndustry("WHATSAPP")}
                disabled={creatingFromTemplate}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Create Draft WhatsApp Campaign
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-4 py-2.5 text-xs font-medium text-indigo-800 dark:text-indigo-200">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading campaigns...</div>
      ) : campaigns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <EnvelopeIcon className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            No {crmScope === "PLATFORM" ? "Platform Acquisition" : "Store"} Campaigns Yet
          </h3>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            {crmScope === "PLATFORM"
              ? "Click the button above to load the verified 6-step SalesmanPro Email Acquisition Sequence in DRAFT mode for review and test sending."
              : "Create your first store outreach campaign to engage your leads safely."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {campaigns.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {c.name}
                    </h3>
                    <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {c.status}
                    </span>
                    <span className="rounded-full bg-indigo-50 dark:bg-indigo-950 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                      {c.channel} • {c.campaignType || "BROADCAST"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Daily Cap: {c.dailySendLimit || 50}/day • Batch Size: {c.batchSize || 25} •
                    Window: {c.sendingWindowStart ?? 8}:00–{c.sendingWindowEnd ?? 18}:00 (
                    {c.timezone || "Africa/Nairobi"})
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => runPreflight(c.id)}
                    disabled={preflightLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                  >
                    <ShieldCheckIcon className="h-4 w-4" />
                    Pre-Send Safety Check
                  </button>
                  {c.status === "DRAFT" && (
                    <button
                      onClick={() => handleCampaignAction(c.id, "approve")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircleIcon className="h-4 w-4" />
                      Approve
                    </button>
                  )}
                  {c.status === "PROCESSING" && (
                    <button
                      onClick={() => handleCampaignAction(c.id, "pause")}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <PauseIcon className="h-4 w-4" />
                      Pause
                    </button>
                  )}
                  {c.status === "PAUSED" && (
                    <button
                      onClick={() => handleCampaignAction(c.id, "resume")}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <PlayIcon className="h-4 w-4" />
                      Resume
                    </button>
                  )}
                </div>
              </div>

              {/* Metrics Row */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-center">
                {[
                  ["Audience", c.totalRecipients],
                  ["Sent", c.sentCount],
                  ["Delivered", c.deliveredCount],
                  ["Clicks", c.clickCount || 0],
                  ["Replies", c.repliedCount || 0],
                  ["Converted", c.convertedCount || 0],
                ].map(([lbl, val]) => (
                  <div
                    key={String(lbl)}
                    className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2.5"
                  >
                    <div className="text-[11px] text-slate-500">{lbl}</div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{val}</div>
                  </div>
                ))}
              </div>

              {/* Sequence Steps Preview */}
              {Array.isArray(c.sequenceSteps) && c.sequenceSteps.length > 0 && (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div className="text-xs font-semibold text-slate-500 mb-2">
                    Sequence Steps ({c.sequenceSteps.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {c.sequenceSteps.map((s: any) => (
                      <div
                        key={s.id}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs"
                      >
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          Step {s.stepOrder} (+{s.delayDays}d): {s.name}
                        </div>
                        <div className="text-slate-500 truncate mt-0.5">
                          Subject: {s.subject}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Test Send Bar */}
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="Send Step 1 test preview to your email..."
                  className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                />
                <button
                  onClick={() => handleTestSend(c.id)}
                  disabled={sendingTest || !testEmail}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <PaperAirplaneIcon className="h-3.5 w-3.5" />
                  {sendingTest ? "Sending..." : "Send Test Email"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pre-Send Safety Preflight Modal */}
      {preflight && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheckIcon className="h-5 w-5 text-indigo-600" />
                Pre-Send Safety Confirmation
              </h3>
              <button
                onClick={() => setPreflight(null)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 text-xs space-y-1.5">
              <div>
                <strong>Campaign:</strong> {preflight.campaignName}
              </div>
              <div>
                <strong>Sender:</strong> {preflight.sender.fromName} &lt;
                {preflight.sender.fromEmail}&gt; via {preflight.sender.provider}
              </div>
              <div>
                <strong>Eligible Recipients:</strong> {preflight.audience.eligibleCount} /{" "}
                {preflight.audience.totalMatched} matched ({preflight.audience.excludedCount}{" "}
                excluded)
              </div>
              <div>
                <strong>Rollout Pace:</strong> {preflight.limits.batchSize} per batch •{" "}
                {preflight.limits.dailySendLimit}/day • Est.{" "}
                {preflight.limits.estimatedDaysToComplete} day(s)
              </div>
            </div>

            {/* Exclusions Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {Object.entries(preflight.audience.exclusions || {}).map(([k, v]) => (
                <div key={k} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2">
                  <div className="text-slate-500 capitalize">{k.replace(/([A-Z])/g, " $1")}</div>
                  <div className="font-bold text-slate-900 dark:text-white">{String(v)}</div>
                </div>
              ))}
            </div>

            {/* Risks & Blockers */}
            {preflight.risks?.length > 0 && (
              <div className="space-y-2">
                {preflight.risks.map((r: any, idx: number) => (
                  <div
                    key={idx}
                    className={`flex items-start gap-2 rounded-lg p-3 text-xs ${r.severity === "BLOCKER"
                        ? "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800"
                        : r.severity === "WARNING"
                          ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800"
                          : "bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800"
                      }`}
                  >
                    <ExclamationTriangleIcon className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold mr-1">[{r.severity}]</span>
                      {r.message}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setPreflight(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={() => handleCampaignAction(preflight.campaignId, "execute")}
                disabled={!preflight.canLaunchNow || preflight.status !== "APPROVED"}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
              >
                {preflight.status !== "APPROVED"
                  ? "Approve Campaign First"
                  : preflight.canLaunchNow
                    ? `Launch Controlled Batch (${preflight.recommendedFirstBatchSize})`
                    : "Resolve Blockers Before Launching"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
