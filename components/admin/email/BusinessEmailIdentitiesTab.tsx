"use client";

import React, { useState, useEffect } from "react";
import {
  UserGroupIcon,
  PlusIcon,
  TrashIcon,
  StarIcon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

interface IdentityItem {
  id: string;
  email: string;
  displayName: string;
  kind: "MAILBOX" | "SHARED_INBOX" | "SENDER_IDENTITY" | "ALIAS";
  replyTo?: string | null;
  department?: string | null;
  isDefault: boolean;
  isActive: boolean;
  domain?: { domain: string; status: string } | null;
}

interface SignatureItem {
  id: string;
  name: string;
  htmlContent: string;
  isDefault: boolean;
}

export default function BusinessEmailIdentitiesTab({ companyId }: { companyId: string }) {
  const [identities, setIdentities] = useState<IdentityItem[]>([]);
  const [signatures, setSignatures] = useState<SignatureItem[]>([]);
  const [loading, setLoading] = useState(true);

  // New identity form
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [kind, setKind] = useState<IdentityItem["kind"]>("SENDER_IDENTITY");
  const [department, setDepartment] = useState("Sales");
  const [isDefault, setIsDefault] = useState(false);

  // New signature form
  const [sigName, setSigName] = useState("");
  const [sigHtml, setSigHtml] = useState("");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [idRes, sigRes] = await Promise.all([
        fetch(`/api/admin/email/identities?companyId=${encodeURIComponent(companyId)}`),
        fetch(`/api/admin/email/signatures?companyId=${encodeURIComponent(companyId)}`),
      ]);
      const [idJson, sigJson] = await Promise.all([idRes.json(), sigRes.json()]);
      if (idJson.success) setIdentities(idJson.data?.identities || []);
      if (sigJson.success) setSignatures(sigJson.data?.signatures || []);
    } catch {
      toast.error("Failed to load identities and signatures");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [companyId]);

  const handleAddIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !displayName.trim()) return;
    try {
      const res = await fetch("/api/admin/email/identities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), displayName: displayName.trim(), kind, department, isDefault }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to add identity");
      toast.success("Email identity created!");
      setEmail("");
      setDisplayName("");
      setIsDefault(false);
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || "Error creating identity");
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/email/identities/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDefault: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      toast.success("Default sender identity updated");
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || "Failed to update default");
    }
  };

  const handleDeleteIdentity = async (id: string) => {
    if (!window.confirm("Delete this sender identity?")) return;
    try {
      const res = await fetch(`/api/admin/email/identities/${id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Identity removed");
        await loadAll();
      }
    } catch {
      toast.error("Failed to remove identity");
    }
  };

  const handleAddSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sigName.trim() || !sigHtml.trim()) return;
    try {
      const res = await fetch("/api/admin/email/signatures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: sigName.trim(), htmlContent: sigHtml.trim(), isDefault: signatures.length === 0 }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      toast.success("Signature saved!");
      setSigName("");
      setSigHtml("");
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || "Error saving signature");
    }
  };

  const handleDeleteSignature = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/email/signatures/${id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Signature deleted");
        await loadAll();
      }
    } catch {
      toast.error("Failed to delete signature");
    }
  };

  return (
    <div className="space-y-8">
      {/* Multi-Identity Section */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
        <div className="flex items-center gap-2">
          <UserGroupIcon className="w-5 h-5 text-orange-500" />
          <h3 className="font-bold text-base text-slate-900 dark:text-white">
            Business Email Identities &amp; Departmental Addresses
          </h3>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Create role-based sender identities such as <code className="font-mono">info@</code>, <code className="font-mono">sales@</code>,{" "}
          <code className="font-mono">support@</code>, <code className="font-mono">accounts@</code>, or <code className="font-mono">bookings@</code>.
          Each identity explicitly states whether it is a Sender Identity, Alias, Shared Inbox, or Connected Mailbox.
        </p>

        <form onSubmit={handleAddIdentity} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="sales@yourbusiness.co.ke"
            className="md:col-span-4 px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Sales Team"
            className="md:col-span-3 px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as any)}
            className="md:col-span-2 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="SENDER_IDENTITY">Sender Identity</option>
            <option value="SHARED_INBOX">Shared Inbox</option>
            <option value="ALIAS">Alias</option>
            <option value="MAILBOX">Real Mailbox</option>
          </select>
          <input
            type="text"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder="Department"
            className="md:col-span-2 px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="md:col-span-1 inline-flex items-center justify-center rounded-xl bg-orange-600 hover:bg-orange-700 text-white py-2 text-sm font-semibold"
            title="Add Identity"
          >
            <PlusIcon className="w-4 h-4" />
          </button>
        </form>

        {loading ? (
          <p className="text-xs text-slate-400">Loading identities...</p>
        ) : identities.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No additional identities configured yet.</p>
        ) : (
          <div className="space-y-2.5">
            {identities.map((idItem) => (
              <div
                key={idItem.id}
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      {idItem.displayName} &lt;{idItem.email}&gt;
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                      {idItem.kind.replace("_", " ")}
                    </span>
                    {idItem.isDefault && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        DEFAULT SENDER
                      </span>
                    )}
                    {idItem.domain && (
                      <span className="text-[10px] text-slate-400">
                        Domain: {idItem.domain.domain} ({idItem.domain.status})
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!idItem.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(idItem.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:border-orange-500"
                    >
                      <StarIcon className="w-3.5 h-3.5" />
                      Set Default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteIdentity(idItem.id)}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Signatures Section */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <PencilSquareIcon className="w-5 h-5 text-orange-500" />
          <h3 className="font-bold text-base text-slate-900 dark:text-white">Email Signatures</h3>
        </div>
        <form onSubmit={handleAddSignature} className="space-y-3">
          <input
            type="text"
            required
            value={sigName}
            onChange={(e) => setSigName(e.target.value)}
            placeholder="Signature Name (e.g. Official Sales Footer)"
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <textarea
            rows={3}
            required
            value={sigHtml}
            onChange={(e) => setSigHtml(e.target.value)}
            placeholder="<p><strong>Best regards,</strong><br/>Sales Team | +254 700 000 000</p>"
            className="w-full px-3.5 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-900 dark:bg-orange-600 text-white"
          >
            Save Signature
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          {signatures.map((sig) => (
            <div key={sig.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-xs text-slate-900 dark:text-white">{sig.name}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteSignature(sig.id)}
                  className="text-rose-500 hover:underline text-xs"
                >
                  Delete
                </button>
              </div>
              <pre className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-pre-wrap font-mono overflow-hidden">
                {sig.htmlContent}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
