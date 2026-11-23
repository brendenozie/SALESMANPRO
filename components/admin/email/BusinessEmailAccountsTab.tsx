"use client";

import React, { useState, useEffect } from "react";
import {
  InboxArrowDownIcon,
  ArrowPathIcon,
  TrashIcon,
  LinkIcon,
  ServerIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

interface AccountItem {
  id: string;
  provider: "GMAIL_OAUTH" | "MS365_OAUTH" | "IMAP_SMTP" | "INBOUND_WEBHOOK";
  email: string;
  displayName: string;
  imapHost?: string | null;
  smtpHost?: string | null;
  syncStatus: string;
  lastSyncedAt?: string | null;
  lastError?: string | null;
}

const PRESETS = [
  { label: "Hostinger", imapHost: "imap.hostinger.com", imapPort: 993, smtpHost: "smtp.hostinger.com", smtpPort: 587 },
  { label: "Zoho Mail", imapHost: "imap.zoho.com", imapPort: 993, smtpHost: "smtp.zoho.com", smtpPort: 587 },
  { label: "Gmail (App Password)", imapHost: "imap.gmail.com", imapPort: 993, smtpHost: "smtp.gmail.com", smtpPort: 587 },
  { label: "Fastmail", imapHost: "imap.fastmail.com", imapPort: 993, smtpHost: "smtp.fastmail.com", smtpPort: 587 },
];

export default function BusinessEmailAccountsTab({
  companyId,
  slug,
}: {
  companyId: string;
  slug: string;
}) {
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  // Generic IMAP/SMTP form
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [imapHost, setImapHost] = useState("");
  const [imapPort, setImapPort] = useState(993);
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState(587);
  const [password, setPassword] = useState("");

  const loadAccounts = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/email/accounts?companyId=${encodeURIComponent(companyId)}`);
      const json = await res.json();
      if (json.success) setAccounts(json.data?.accounts || []);
    } catch {
      toast.error("Failed to load connected mailboxes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, [companyId]);

  const startOAuth = async (provider: "google" | "microsoft") => {
    const tid = toast.loading(`Initiating ${provider === "google" ? "Google Workspace" : "Microsoft 365"} OAuth...`);
    try {
      const res = await fetch(`/api/admin/email/oauth/${provider}/start?slug=${encodeURIComponent(slug)}`);
      const json = await res.json();
      if (!res.ok || !json.success || !json.data?.authorizeUrl) {
        throw new Error(json.message || `${provider} OAuth is not configured on this server yet`);
      }
      toast.dismiss(tid);
      window.location.href = json.data.authorizeUrl;
    } catch (err: any) {
      toast.error(err.message || "Could not start OAuth flow", { id: tid });
    }
  };

  const handleConnectImapSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    const tid = toast.loading("Verifying IMAP & SMTP credentials...");
    try {
      const res = await fetch("/api/admin/email/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          displayName,
          imapHost,
          imapPort,
          imapSecure: imapPort === 993,
          smtpHost,
          smtpPort,
          smtpSecure: smtpPort === 465,
          password,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Connection failed");
      toast.success(json.message || "Mailbox connected!", { id: tid });
      setEmail("");
      setDisplayName("");
      setPassword("");
      await loadAccounts();
    } catch (err: any) {
      toast.error(err.message || "Failed to connect mailbox", { id: tid });
    } finally {
      setConnecting(false);
    }
  };

  const handleSync = async (id: string) => {
    setSyncingId(id);
    const tid = toast.loading("Syncing inbox messages...");
    try {
      const res = await fetch(`/api/admin/email/accounts/${id}/sync`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Sync failed");
      toast.success(json.message || "Mailbox synced!", { id: tid });
      await loadAccounts();
    } catch (err: any) {
      toast.error(err.message || "Sync failed", { id: tid });
    } finally {
      setSyncingId(null);
    }
  };

  const handleDisconnect = async (id: string, addr: string) => {
    if (!window.confirm(`Disconnect mailbox ${addr}?`)) return;
    try {
      const res = await fetch(`/api/admin/email/accounts/${id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success(`Disconnected ${addr}`);
        await loadAccounts();
      }
    } catch {
      toast.error("Failed to disconnect mailbox");
    }
  };

  return (
    <div className="space-y-6">
      {/* OAuth One-Click Connectors */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
          <div className="flex items-center gap-2">
            <LinkIcon className="w-5 h-5 text-orange-500" />
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Connect Existing Business Mailbox (Two-Way Inbox Sync)
            </h3>
          </div>
          <a
            href={`/admin/${slug}/email`}
            className="text-xs font-bold text-orange-600 hover:underline"
          >
            Open Unified Inbox →
          </a>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Connect your existing Google Workspace, Microsoft 365, or cPanel/Hostinger/Zoho IMAP mailbox to send and receive emails directly inside SalesmanPro.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => startOAuth("google")}
            className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 bg-slate-50 dark:bg-slate-800/60 text-left transition-all"
          >
            <div className="font-bold text-sm text-slate-900 dark:text-white">Connect Google Workspace / Gmail</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Secure OAuth 2.0 via Gmail API (auto-refresh tokens)
            </div>
          </button>

          <button
            type="button"
            onClick={() => startOAuth("microsoft")}
            className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 bg-slate-50 dark:bg-slate-800/60 text-left transition-all"
          >
            <div className="font-bold text-sm text-slate-900 dark:text-white">Connect Microsoft 365 / Outlook</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Secure OAuth 2.0 via Microsoft Graph API
            </div>
          </button>
        </div>
      </div>

      {/* Connected Accounts List */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <InboxArrowDownIcon className="w-5 h-5 text-orange-500" />
          <h3 className="font-bold text-base text-slate-900 dark:text-white">Connected Mailboxes</h3>
        </div>
        {loading ? (
          <p className="text-xs text-slate-400">Loading connected mailboxes...</p>
        ) : accounts.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            No mailboxes connected yet. Connect Google, Microsoft 365, or IMAP/SMTP below.
          </p>
        ) : (
          <div className="space-y-2.5">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">
                      {acc.displayName} &lt;{acc.email}&gt;
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700">
                      {acc.provider.replace("_", " ")}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        acc.syncStatus === "HEALTHY"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : acc.syncStatus === "ERROR"
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {acc.syncStatus}
                    </span>
                  </div>
                  {acc.lastSyncedAt && (
                    <div className="text-[11px] text-slate-400 mt-1">
                      Last synced: {new Date(acc.lastSyncedAt).toLocaleString()}
                    </div>
                  )}
                  {acc.lastError && (
                    <div className="text-[11px] text-rose-500 mt-1 font-mono">{acc.lastError}</div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSync(acc.id)}
                    disabled={syncingId === acc.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-900 dark:bg-orange-600 text-white disabled:opacity-50"
                  >
                    <ArrowPathIcon className={`w-3.5 h-3.5 ${syncingId === acc.id ? "animate-spin" : ""}`} />
                    {syncingId === acc.id ? "Syncing..." : "Sync Now"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDisconnect(acc.id, acc.email)}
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

      {/* Generic IMAP + SMTP Connector */}
      <form
        onSubmit={handleConnectImapSmtp}
        className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ServerIcon className="w-5 h-5 text-orange-500" />
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Connect Any IMAP / SMTP Business Mailbox
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setImapHost(p.imapHost);
                  setImapPort(p.imapPort);
                  setSmtpHost(p.smtpHost);
                  setSmtpPort(p.smtpPort);
                }}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-orange-50 hover:text-orange-600"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="info@yourbusiness.co.ke"
            className="px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Display Name (e.g. Acme Support)"
            className="px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="text"
            required
            value={imapHost}
            onChange={(e) => setImapHost(e.target.value)}
            placeholder="IMAP Host (e.g. imap.hostinger.com)"
            className="px-3.5 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="number"
            required
            value={imapPort}
            onChange={(e) => setImapPort(parseInt(e.target.value, 10) || 993)}
            placeholder="IMAP Port (993)"
            className="px-3.5 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="text"
            required
            value={smtpHost}
            onChange={(e) => setSmtpHost(e.target.value)}
            placeholder="SMTP Host (e.g. smtp.hostinger.com)"
            className="px-3.5 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="number"
            required
            value={smtpPort}
            onChange={(e) => setSmtpPort(parseInt(e.target.value, 10) || 587)}
            placeholder="SMTP Port (587)"
            className="px-3.5 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mailbox Password or App Password (encrypted with AES-256-GCM)"
          className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        />

        <button
          type="submit"
          disabled={connecting}
          className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-50"
        >
          {connecting ? "Verifying & Connecting..." : "Verify & Connect Mailbox"}
        </button>
      </form>
    </div>
  );
}
