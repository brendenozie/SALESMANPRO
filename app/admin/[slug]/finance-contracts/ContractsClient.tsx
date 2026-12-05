"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  DocumentCheckIcon,
  PlusCircleIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
  ArrowDownTrayIcon,
  DocumentPlusIcon,
} from "@heroicons/react/24/solid";
import { downloadCsv } from "@/lib/finance/csvExport";

interface Contract {
  id: string;
  contractNumber: string;
  title: string;
  category: string;
  counterpartyName: string;
  counterpartyEmail?: string | null;
  value: number;
  currency: string;
  status: string;
  startDate?: string | null;
  endDate?: string | null;
  version: number;
  paymentTerms?: string | null;
  signedAt?: string | null;
  signerName?: string | null;
  signerEmail?: string | null;
  documentId?: string | null;
  linkedDocumentName?: string | null;
  documentDownloadUrl?: string | null;
  documentFileHash?: string | null;
  documentHash?: string | null;
  signatureHash?: string | null;
  signatureVerified?: boolean;
  signatureVerificationReason?: string | null;
  counterpartySignedAt?: string | null;
  counterpartySignerName?: string | null;
}

interface VaultDocumentOption {
  id: string;
  name: string;
}

const NEXT_STAGE_MAP: Record<string, { label: string; next: string }[]> = {
  DRAFT: [{ label: "Submit for Internal Review", next: "INTERNAL_REVIEW" }],
  INTERNAL_REVIEW: [
    { label: "Send to Legal Review", next: "LEGAL_REVIEW" },
    { label: "Approve", next: "APPROVED" },
  ],
  LEGAL_REVIEW: [{ label: "Approve Contract", next: "APPROVED" }],
  APPROVED: [{ label: "Mark Signed", next: "SIGNED" }],
  SIGNED: [{ label: "Activate", next: "ACTIVE" }],
  ACTIVE: [
    { label: "Flag for Renewal", next: "RENEWAL_PENDING" },
    { label: "Terminate", next: "TERMINATED" },
  ],
  RENEWAL_PENDING: [
    { label: "Renew & Activate", next: "ACTIVE" },
    { label: "Mark Expired", next: "EXPIRED" },
  ],
};

export default function ContractsClient({
  companyId,
  currency = "KES",
}: {
  companyId: string;
  currency?: string;
}) {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [expiringSoonCount, setExpiringSoonCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [vaultDocs, setVaultDocs] = useState<VaultDocumentOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [signingContract, setSigningContract] = useState<Contract | null>(null);
  const [signForm, setSignForm] = useState({ signerName: "", signerEmail: "" });
  const [revisionsModal, setRevisionsModal] = useState<{ contract: Contract; revisions: any[] } | null>(null);
  const [form, setForm] = useState({
    title: "",
    category: "Service Agreement",
    counterpartyName: "",
    counterpartyEmail: "",
    value: "",
    startDate: "",
    endDate: "",
    paymentTerms: "Net 30",
    obligationsSummary: "",
    documentId: "",
  });

  const fetchContracts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        companyId,
        status: statusFilter,
        page: String(page),
        limit: "20",
      });
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(
        `/api/admin/finance-contracts?${params.toString()}`,
        { credentials: "include" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.message || "Failed to load contracts");
      }
      setContracts(json.data?.contracts || []);
      setExpiringSoonCount(json.data?.expiringSoonCount || 0);
      setTotalPages(json.data?.meta?.totalPages || 1);
      setTotalCount(json.data?.meta?.total ?? (json.data?.contracts?.length || 0));
    } catch (err: any) {
      setError(err?.message || "Failed to load contracts");
    } finally {
      setLoading(false);
    }
  }, [companyId, statusFilter, page, search]);

  useEffect(() => {
    fetchContracts();
  }, [fetchContracts]);

  useEffect(() => {
    fetch(`/api/admin/documents?companyId=${companyId}&limit=100`, { credentials: "include" })
      .then((r) => r.json())
      .then((json) => {
        const docs = json?.data?.data || json?.data || [];
        if (Array.isArray(docs)) {
          setVaultDocs(docs.map((d: any) => ({ id: d.id, name: d.name })));
        }
      })
      .catch(() => {});
  }, [companyId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch(`/api/admin/finance-contracts`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, companyId, currency }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Failed to create contract");
      return;
    }
    setShowModal(false);
    setForm({
      title: "",
      category: "Service Agreement",
      counterpartyName: "",
      counterpartyEmail: "",
      value: "",
      startDate: "",
      endDate: "",
      paymentTerms: "Net 30",
      obligationsSummary: "",
      documentId: "",
    });
    fetchContracts();
  };

  const handleTransition = async (id: string, nextStatus: string, extra?: { signerName?: string; signerEmail?: string }) => {
    setError(null);
    setStatusMessage(null);
    const res = await fetch(`/api/admin/finance-contracts`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, id, status: nextStatus, ...extra }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Transition rejected");
      return false;
    }
    fetchContracts();
    return true;
  };

  const handleSignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signingContract) return;
    const ok = await handleTransition(signingContract.id, "SIGNED", {
      signerName: signForm.signerName,
      signerEmail: signForm.signerEmail,
    });
    if (ok) {
      setSigningContract(null);
      setSignForm({ signerName: "", signerEmail: "" });
      setStatusMessage("Contract signed with cryptographic SHA-256 attestation.");
    }
  };

  const handleVerifySignature = async (contractId: string) => {
    setError(null);
    setStatusMessage(null);
    const res = await fetch(`/api/admin/finance-contracts`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, action: "VERIFY_SIGNATURE", contractId }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Verification failed");
      return;
    }
    const v = json.data;
    if (v?.verified) {
      setStatusMessage(
        `Verified signature for ${v.contractNumber} (Signer: ${v.signerName}, Digest: ${String(v.signatureHash || "").slice(0, 12)}...).`
      );
    } else {
      setError(`Signature verification failed for ${v?.contractNumber}: ${v?.reason || "Invalid digest"}`);
    }
  };

  const handleGenerateInvoice = async (contractId: string) => {
    setError(null);
    const res = await fetch(`/api/admin/finance-contracts`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, action: "GENERATE_INVOICE", contractId }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Failed to generate invoice");
      return;
    }
    setStatusMessage(json.message || `Invoice ${json.data?.invoice?.invoiceNumber} generated`);
  };

  const handleIssueSigningLink = async (contractId: string) => {
    setError(null);
    setStatusMessage(null);
    const res = await fetch(`/api/admin/finance-contracts`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, action: "ISSUE_SIGNING_LINK", contractId }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Failed to issue signing link");
      return;
    }
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${json.data.signingPath}` : json.data.signingPath;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(fullUrl).catch(() => {});
    }
    setStatusMessage(`External signing link (copied to clipboard, valid 7 days): ${fullUrl}`);
  };

  const handleViewRevisions = async (contract: Contract) => {
    setError(null);
    const res = await fetch(
      `/api/admin/finance-contracts?companyId=${companyId}&action=REVISIONS&contractId=${contract.id}`,
      { credentials: "include" }
    );
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Failed to load revision history");
      return;
    }
    setRevisionsModal({ contract, revisions: json.data?.revisions || [] });
  };

  const handleExportCsv = () => {
    downloadCsv(
      `contracts-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Contract #", "Title", "Category", "Counterparty", "Value", "Currency", "Status", "Start Date", "End Date", "Version"],
      contracts.map((c) => [
        c.contractNumber,
        c.title,
        c.category,
        c.counterpartyName,
        c.value,
        c.currency,
        c.status,
        c.startDate ? new Date(c.startDate).toISOString().slice(0, 10) : "",
        c.endDate ? new Date(c.endDate).toISOString().slice(0, 10) : "",
        c.version,
      ])
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-900 text-slate-900 dark:text-white p-6 md:p-10">
      <div className="max-w-screen-xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold flex items-center gap-3">
              <DocumentCheckIcon className="w-8 h-8 text-teal-400" />
              Contract Lifecycle Management
            </h1>
            <p className="text-slate-500 dark:text-gray-400 text-sm mt-1">
              Draft, review, approve, sign, and monitor contract obligations &amp; renewals.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 border border-slate-200 dark:border-gray-700 font-semibold text-sm"
            >
              <ArrowDownTrayIcon className="w-4 h-4" />
              Export CSV
            </button>
            <button
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold text-sm"
            >
              <PlusCircleIcon className="w-5 h-5" />
              New Contract
            </button>
          </div>
        </div>

        {expiringSoonCount > 0 && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-500/40 flex items-center gap-3 text-amber-900 dark:text-amber-200 text-sm">
            <ExclamationTriangleIcon className="w-5 h-5 text-amber-400 shrink-0" />
            <span>
              <strong>{expiringSoonCount}</strong> contract(s) expiring within the next 30 days.
            </span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-900/40 border border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-200 text-sm">
            {error}
          </div>
        )}

        {statusMessage && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200 text-sm">
            {statusMessage}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2 flex-wrap">
            {["ALL", "DRAFT", "INTERNAL_REVIEW", "LEGAL_REVIEW", "APPROVED", "SIGNED", "ACTIVE", "RENEWAL_PENDING", "EXPIRED"].map(
              (st) => (
                <button
                  key={st}
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                    statusFilter === st ? "bg-teal-600 text-white border-teal-600" : "bg-white dark:bg-gray-800 text-slate-600 dark:text-gray-400 border-slate-200 dark:border-gray-700 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {st.replace("_", " ")}
                </button>
              )
            )}
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search contract #, title, counterparty..."
            className="w-full sm:w-72 bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white"
          />
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-slate-200 dark:border-gray-700 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-gray-700 text-slate-500 dark:text-gray-400 text-xs uppercase">
                <th className="p-4 text-left">Contract #</th>
                <th className="p-4 text-left">Title &amp; Counterparty</th>
                <th className="p-4 text-left">Value</th>
                <th className="p-4 text-left">Term</th>
                <th className="p-4 text-left">Status</th>
                <th className="p-4 text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500 dark:text-gray-400">
                    Loading contracts...
                  </td>
                </tr>
              ) : contracts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500 dark:text-gray-400">
                    No contracts found. Create your first contract to begin tracking.
                  </td>
                </tr>
              ) : (
                contracts.map((c) => (
                  <tr key={c.id} className="border-b border-gray-700/60 hover:bg-gray-700/30">
                    <td className="p-4 font-mono text-xs font-bold text-teal-300">
                      {c.contractNumber}
                      <div className="text-[10px] text-gray-500">v{c.version}</div>
                    </td>
                    <td className="p-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{c.title}</div>
                      <div className="text-xs text-slate-500 dark:text-gray-400">
                        {c.counterpartyName} • {c.category}
                      </div>
                      {c.documentDownloadUrl && (
                        <a
                          href={c.documentDownloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block mt-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                        >
                          Vault Doc: {c.linkedDocumentName || "View Attached PDF"} →
                        </a>
                      )}
                    </td>
                    <td className="p-4 font-mono">
                      {c.currency} {Number(c.value || 0).toLocaleString()}
                    </td>
                    <td className="p-4 text-xs text-slate-500 dark:text-gray-400">
                      {c.startDate ? new Date(c.startDate).toLocaleDateString() : "—"} →{" "}
                      {c.endDate ? new Date(c.endDate).toLocaleDateString() : "Open"}
                    </td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-gray-700 text-slate-800 dark:text-gray-200">
                        {c.status}
                      </span>
                      {c.signatureHash && (
                        <div className="mt-1.5 flex items-center gap-1.5 text-[11px]">
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              c.signatureVerified
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                                : "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
                            }`}
                            title={c.signatureVerificationReason || `Signed by ${c.signerName}`}
                          >
                            {c.signatureVerified ? "✓ E-Signed" : "⚠ Tampered"}
                          </span>
                          <button
                            onClick={() => handleVerifySignature(c.id)}
                            className="text-teal-600 dark:text-teal-400 hover:underline font-medium"
                          >
                            Verify
                          </button>
                        </div>
                      )}
                      {c.counterpartySignedAt && (
                        <div className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                          ✓ Counterparty: {c.counterpartySignerName}
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-right space-x-2 space-y-1">
                      <button
                        onClick={() => handleViewRevisions(c)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-gray-700 hover:bg-slate-200 dark:hover:bg-gray-600 text-slate-700 dark:text-gray-200 text-xs font-semibold"
                      >
                        History (v{c.version})
                      </button>
                      {["APPROVED", "SIGNED", "ACTIVE"].includes(c.status) && !c.counterpartySignedAt && (
                        <button
                          onClick={() => handleIssueSigningLink(c.id)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-white text-xs font-semibold"
                        >
                          Send E-Sign Link
                        </button>
                      )}
                      {["SIGNED", "ACTIVE", "RENEWAL_PENDING"].includes(c.status) && c.value > 0 && (
                        <button
                          onClick={() => handleGenerateInvoice(c.id)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-semibold"
                        >
                          <DocumentPlusIcon className="w-3.5 h-3.5" /> Generate Invoice
                        </button>
                      )}
                      {(NEXT_STAGE_MAP[c.status] || []).map((action) => (
                        <button
                          key={action.next}
                          onClick={() => {
                            if (action.next === "SIGNED") {
                              setSigningContract(c);
                              setSignForm({
                                signerName: c.counterpartyName || "",
                                signerEmail: c.counterpartyEmail || "",
                              });
                            } else {
                              handleTransition(c.id, action.next);
                            }
                          }}
                          className="px-3 py-1 rounded-lg bg-teal-600/80 hover:bg-teal-500 text-white text-xs font-semibold"
                        >
                          {action.label}
                        </button>
                      ))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-gray-400">
          <span>
            Showing page {page} of {totalPages} ({totalCount} total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 disabled:opacity-40 font-semibold"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 disabled:opacity-40 font-semibold"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {revisionsModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold">
                Immutable Revision History — {revisionsModal.contract.contractNumber}
              </h2>
              <button type="button" onClick={() => setRevisionsModal(null)}>
                <XMarkIcon className="w-5 h-5 text-slate-500 dark:text-gray-400" />
              </button>
            </div>
            {revisionsModal.revisions.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-gray-400 py-4">
                No revision snapshots recorded yet for this contract.
              </p>
            ) : (
              <div className="space-y-3">
                {revisionsModal.revisions.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-900/60 text-xs space-y-1"
                  >
                    <div className="flex justify-between font-bold">
                      <span>v{rev.version} • {rev.status}</span>
                      <span className="text-slate-500">{new Date(rev.createdAt).toLocaleString()}</span>
                    </div>
                    <div>{rev.changeSummary || "Snapshot recorded"}</div>
                    <div className="text-slate-500 dark:text-gray-400">
                      Value: {rev.currency} {Number(rev.value || 0).toLocaleString()}
                      {rev.documentFileHash ? ` • File SHA-256: ${rev.documentFileHash.slice(0, 14)}...` : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {signingContract && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSignSubmit}
            className="bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold">Execute Electronic Signature</h2>
              <button type="button" onClick={() => setSigningContract(null)}>
                <XMarkIcon className="w-5 h-5 text-slate-500 dark:text-gray-400" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-gray-300">
              Signing <strong>{signingContract.contractNumber}</strong> ({signingContract.title}) generates a
              tamper-evident SHA-256 document hash and HMAC-SHA256 cryptographic attestation.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Authorized Signer Full Name *</label>
              <input
                required
                value={signForm.signerName}
                onChange={(e) => setSignForm({ ...signForm, signerName: e.target.value })}
                placeholder="Full legal name"
                className="w-full bg-slate-50 dark:bg-gray-900 border border-slate-300 dark:border-gray-700 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Signer Email</label>
              <input
                type="email"
                value={signForm.signerEmail}
                onChange={(e) => setSignForm({ ...signForm, signerEmail: e.target.value })}
                placeholder="signer@company.com"
                className="w-full bg-slate-50 dark:bg-gray-900 border border-slate-300 dark:border-gray-700 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSigningContract(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-gray-700 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold"
              >
                Sign &amp; Attest
              </button>
            </div>
          </form>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-2xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold">New Legal Contract</h2>
              <button type="button" onClick={() => setShowModal(false)}>
                <XMarkIcon className="w-6 h-6 text-slate-500 dark:text-gray-400" />
              </button>
            </div>
            <input
              placeholder="Contract Title"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Counterparty Name"
                required
                value={form.counterpartyName}
                onChange={(e) => setForm({ ...form, counterpartyName: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
              <input
                placeholder="Counterparty Email"
                type="email"
                value={form.counterpartyEmail}
                onChange={(e) => setForm({ ...form, counterpartyEmail: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder={`Contract Value (${currency})`}
                type="number"
                step="0.01"
                value={form.value}
                onChange={(e) => setForm({ ...form, value: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              >
                <option value="Service Agreement">Service Agreement</option>
                <option value="Retainer Agreement">Retainer Agreement</option>
                <option value="NDA / Confidentiality">NDA / Confidentiality</option>
                <option value="Vendor / Supplier">Vendor / Supplier</option>
                <option value="Employment">Employment</option>
                <option value="Lease / Property">Lease / Property</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
            </div>
            <textarea
              placeholder="Key obligations & payment milestones..."
              rows={3}
              value={form.obligationsSummary}
              onChange={(e) => setForm({ ...form, obligationsSummary: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
            />
            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-gray-300">
                Link Document Vault PDF (Optional — hashed on e-signature)
              </label>
              <select
                value={form.documentId}
                onChange={(e) => setForm({ ...form, documentId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              >
                <option value="">No vault document linked</option>
                {vaultDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-gray-700 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-bold"
              >
                Create Draft
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
