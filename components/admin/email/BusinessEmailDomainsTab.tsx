"use client";

import React, { useState, useEffect } from "react";
import {
  GlobeAltIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  ClipboardDocumentIcon,
  TrashIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

interface DnsRecordGuidance {
  purpose: string;
  recordType: string;
  host: string;
  recommendedValue: string;
  status: string;
  existingValue?: string | null;
  actionRequired: string;
  explanation: string;
  warning?: string;
}

interface DomainItem {
  id: string;
  domain: string;
  status: string;
  ownershipVerified: boolean;
  spfStatus: string;
  dkimStatus: string;
  dmarcStatus: string;
  mxStatus: string;
  sendingEnabled: boolean;
  lastCheckedAt?: string | null;
  dnsReport?: {
    records?: DnsRecordGuidance[];
  };
  _count?: { identities: number };
}

export default function BusinessEmailDomainsTab({ companyId }: { companyId: string }) {
  const [domains, setDomains] = useState<DomainItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [newDomain, setNewDomain] = useState("");
  const [adding, setAdding] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadDomains = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/email/domains?companyId=${encodeURIComponent(companyId)}`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data?.domains)) {
        setDomains(json.data.domains);
        if (json.data.domains.length > 0 && !expandedId) {
          setExpandedId(json.data.domains[0].id);
        }
      }
    } catch {
      toast.error("Failed to load email domains");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDomains();
  }, [companyId]);

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDomain.trim()) return;
    setAdding(true);
    const tid = toast.loading("Inspecting existing DNS & generating DKIM keys...");
    try {
      const res = await fetch("/api/admin/email/domains", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: newDomain.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to add domain");
      }
      toast.success(json.message || "Domain added!", { id: tid });
      setNewDomain("");
      setExpandedId(json.data.id);
      await loadDomains();
    } catch (err: any) {
      toast.error(err.message || "Could not add domain", { id: tid });
    } finally {
      setAdding(false);
    }
  };

  const handleVerify = async (id: string) => {
    setVerifyingId(id);
    const tid = toast.loading("Checking live DNS records (TXT, SPF, DKIM, DMARC, MX)...");
    try {
      const res = await fetch(`/api/admin/email/domains/${id}/verify`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "DNS verification failed");
      }
      toast.success(json.message || "DNS check completed", { id: tid });
      await loadDomains();
    } catch (err: any) {
      toast.error(err.message || "Failed to check DNS", { id: tid });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Remove domain ${name}? Identities on this domain will stop using it for custom sending.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/email/domains/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Delete failed");
      toast.success(`Removed ${name}`);
      await loadDomains();
    } catch (err: any) {
      toast.error(err.message || "Failed to remove domain");
    }
  };

  const copyValue = (val: string) => {
    navigator.clipboard.writeText(val);
    toast.success("Copied to clipboard");
  };

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      VERIFIED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
      CONFLICT: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
      PARTIAL: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
      EXISTING_EXTERNAL: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
      OPTIONAL: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    };
    return map[status] || "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  };

  return (
    <div className="space-y-6">
      {/* Add Domain Wizard Header */}
      <form
        onSubmit={handleAddDomain}
        className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm"
      >
        <div className="flex items-center gap-2 mb-2">
          <GlobeAltIcon className="w-5 h-5 text-orange-500" />
          <h3 className="font-bold text-base text-slate-900 dark:text-white">
            Guided Custom Domain Setup (SPF, DKIM, DMARC &amp; Conflict Protection)
          </h3>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Connect your business domain (e.g. <code className="font-mono">company.co.ke</code>) to send from official addresses like{" "}
          <code className="font-mono">info@company.co.ke</code> and <code className="font-mono">sales@company.co.ke</code>.
          SalesmanPro automatically inspects your existing DNS so you never overwrite corporate MX or duplicate SPF records.
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
            placeholder="e.g. yourbusiness.co.ke"
            className="flex-1 px-4 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <button
            type="submit"
            disabled={adding || !newDomain.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-50"
          >
            <PlusIcon className="w-4 h-4" />
            {adding ? "Inspecting DNS..." : "Add Business Domain"}
          </button>
        </div>
      </form>

      {/* Domains List */}
      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading domains...</div>
      ) : domains.length === 0 ? (
        <div className="p-10 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 text-center">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            No custom domains added yet. Add your first domain above to generate conflict-safe DNS records.
          </p>
        </div>
      ) : (
        domains.map((dom) => {
          const isExpanded = expandedId === dom.id;
          const records = dom.dnsReport?.records || [];
          return (
            <div
              key={dom.id}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
            >
              <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h4 className="font-bold text-base text-slate-900 dark:text-white">{dom.domain}</h4>
                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${statusBadge(dom.status)}`}>
                      {dom.status}
                    </span>
                    <span className="text-xs text-slate-400">
                      SPF: <strong>{dom.spfStatus}</strong> · DKIM: <strong>{dom.dkimStatus}</strong> · DMARC: <strong>{dom.dmarcStatus}</strong>
                    </span>
                  </div>
                  {dom.lastCheckedAt && (
                    <p className="text-[11px] text-slate-400 mt-1">
                      Last checked: {new Date(dom.lastCheckedAt).toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleVerify(dom.id)}
                    disabled={verifyingId === dom.id}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-900 dark:bg-orange-600 text-white hover:opacity-90 disabled:opacity-50"
                  >
                    <ArrowPathIcon className={`w-3.5 h-3.5 ${verifyingId === dom.id ? "animate-spin" : ""}`} />
                    {verifyingId === dom.id ? "Checking..." : "Recheck DNS"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : dom.id)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700"
                  >
                    {isExpanded ? "Hide DNS" : "DNS Records"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(dom.id, dom.domain)}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                    title="Remove domain"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="p-5 space-y-3 bg-slate-50/50 dark:bg-slate-950/30">
                  {records.map((rec, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          {rec.status === "VERIFIED" ? (
                            <CheckCircleIcon className="w-4 h-4 text-emerald-500" />
                          ) : rec.status === "CONFLICT" ? (
                            <ExclamationTriangleIcon className="w-4 h-4 text-amber-500" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-slate-400" />
                          )}
                          <span className="text-xs font-bold text-slate-900 dark:text-white">{rec.purpose}</span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                            {rec.recordType}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${statusBadge(rec.status)}`}>
                            {rec.status}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                          Action: {rec.actionRequired.replace("_", " ")}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400">{rec.explanation}</p>

                      {rec.warning && (
                        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-200">
                          ⚠️ {rec.warning}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-1">
                        <div className="md:col-span-4">
                          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Host / Name</div>
                          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg">
                            <code className="text-[11px] font-mono truncate flex-1">{rec.host}</code>
                            <button type="button" onClick={() => copyValue(rec.host)} className="text-slate-500 hover:text-orange-600">
                              <ClipboardDocumentIcon className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="md:col-span-8">
                          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Recommended Value</div>
                          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg">
                            <code className="text-[11px] font-mono truncate flex-1">{rec.recommendedValue}</code>
                            <button type="button" onClick={() => copyValue(rec.recommendedValue)} className="text-slate-500 hover:text-orange-600">
                              <ClipboardDocumentIcon className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
