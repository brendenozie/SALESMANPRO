import { useEffect, useState } from "react";
import { RefreshCw, HardDriveDownload, Printer, Radio, DownloadCloud, Database } from "lucide-react";
import { localFetch } from "../lib/localApi";
import { useRuntime } from "../context/RuntimeContext";

export function SyncAndHardwarePage() {
  const { syncStatus, notify, triggerSyncNow } = useRuntime();
  const [outbox, setOutbox] = useState<any[]>([]);
  const [backups, setBackups] = useState<any[]>([]);
  const [printers, setPrinters] = useState<any[]>([]);
  const [lanInfo, setLanInfo] = useState<any>(null);
  const [updateInfo, setUpdateInfo] = useState<any>(null);
  const [provisioning, setProvisioning] = useState<any>(null);

  const load = async () => {
    try {
      const [o, b, p, l, u, prov] = await Promise.all([
        localFetch<{ entries: any[] }>("/api/local/sync/outbox"),
        localFetch<{ backups: any[] }>("/api/local/backups"),
        localFetch<{ windowsPrinters: any[] }>("/api/local/hardware/printers"),
        localFetch<any>("/api/local/lan/status"),
        localFetch<any>("/api/local/updates/status"),
        localFetch<{ provisioning: any }>("/api/local/provisioning/status").catch(() => ({ provisioning: null })),
      ]);
      setOutbox(o.entries || []);
      setBackups(b.backups || []);
      setPrinters(p.windowsPrinters || []);
      setLanInfo(l);
      setUpdateInfo(u);
      setProvisioning(prov?.provisioning || null);
    } catch (err: any) {
      notify(`Sync center error: ${err.message}`, "error");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createBackup = async () => {
    try {
      const res = await localFetch<{ backup: { fileName: string } }>("/api/local/backups/create", { method: "POST" });
      notify(`Encrypted .spbak backup created: ${res.backup.fileName}`, "success");
      load();
    } catch (err: any) {
      notify(`Backup failed: ${err.message}`, "error");
    }
  };

  const retryFailed = async () => {
    await localFetch("/api/local/sync/retry-failed", { method: "POST" });
    notify("Retrying failed outbox operations...", "info");
    load();
  };

  const startLanCoordinator = async () => {
    try {
      const res = await localFetch<{ port: number; lanToken: string }>("/api/local/lan/start", { method: "POST" });
      notify(`Branch LAN Coordinator running on port ${res.port}`, "success");
      load();
    } catch (err: any) {
      notify(`LAN start failed: ${err.message}`, "error");
    }
  };

  const checkUpdates = async () => {
    const res = await localFetch<{ updateAvailable: boolean; status: string; version?: string }>("/api/local/updates/check", { method: "POST" });
    notify(res.updateAvailable ? `Update v${res.version} ready to restart!` : `Update status: ${res.status}`, "info");
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-black text-white">Sync Center, Encrypted Backups & Hardware</h1>
          <p className="text-xs text-slate-400">
            SQLCipher Health: <strong className="text-emerald-400">{syncStatus?.databaseHealth ?? "HEALTHY"}</strong> • Cursor #{syncStatus?.lastPulledSequence ?? 0}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={triggerSyncNow} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-black text-xs font-bold">
            <RefreshCw className="w-3.5 h-3.5" /> Sync Now
          </button>
          <button onClick={retryFailed} className="px-3 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-200">Retry Failed</button>
          <button onClick={createBackup} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 text-black text-xs font-bold">
            <HardDriveDownload className="w-3.5 h-3.5" /> Encrypted Backup
          </button>
        </div>
      </div>

      {/* Hardware, LAN Coordinator & Updates Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 space-y-2">
          <div className="font-bold text-sm text-white flex items-center gap-2"><Printer className="w-4 h-4 text-amber-400" /> Local Printers ({printers.length})</div>
          <div className="text-xs text-slate-400 max-h-24 overflow-y-auto space-y-1">
            {printers.map((p, i) => <div key={i} className="truncate">• {p.name || p.address}</div>)}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 space-y-2.5">
          <div className="font-bold text-sm text-white flex items-center gap-2"><Radio className="w-4 h-4 text-emerald-400" /> Branch LAN Coordinator</div>
          <div className="text-xs text-slate-400">
            Status: <strong className={lanInfo?.isRunning ? "text-emerald-400" : "text-slate-300"}>{lanInfo?.isRunning ? `RUNNING (Port ${lanInfo.port})` : "STOPPED"}</strong>
          </div>
          {!lanInfo?.isRunning && (
            <button onClick={startLanCoordinator} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white">
              Enable Multi-Counter LAN Relay
            </button>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 space-y-2.5">
          <div className="font-bold text-sm text-white flex items-center gap-2"><DownloadCloud className="w-4 h-4 text-blue-400" /> Velopack Auto-Updates</div>
          <div className="text-xs text-slate-400">Status: <strong className="text-white">{updateInfo?.status || "IDLE"}</strong></div>
          <button onClick={checkUpdates} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white">
            Check for Delta Updates
          </button>
        </div>
      </div>

      {/* Store Offline Provisioning & Readiness */}
      {provisioning && (
        <div className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sm text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-400" />
              Store Offline Readiness ({provisioning.readinessPercent ?? 0}%)
            </div>
            <div className="text-xs text-slate-400">
              Collections: <strong className="text-white">{provisioning.completeCollections ?? 0}/{provisioning.totalCollections ?? 0}</strong> •
              Records: <strong className="text-emerald-400">{provisioning.totalLocalRecords ?? 0}/{provisioning.totalExpectedRecords ?? 0}</strong>
            </div>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${Math.min(100, Math.max(0, provisioning.readinessPercent ?? 0))}%` }}
            />
          </div>
          {Array.isArray(provisioning.collections) && provisioning.collections.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-40 overflow-y-auto pt-1">
              {provisioning.collections.map((c: any) => (
                <div key={c.collection} className="px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-between text-[11px]">
                  <span className="truncate text-slate-300">{c.collection}</span>
                  <span className={c.isComplete ? "text-emerald-400 font-bold ml-1" : "text-amber-400 font-bold ml-1"}>
                    {c.localCount}/{c.expectedCount}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Outbox */}
      <div className="rounded-2xl bg-[#0f172a] border border-slate-800 overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-800 font-bold text-sm text-white">Transactional Sync Outbox ({outbox.length})</div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
            <tr><th className="p-3">Operation ID</th><th className="p-3">Entity</th><th className="p-3">Status</th><th className="p-3">Retries</th><th className="p-3">Error</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {outbox.map((e) => (
              <tr key={e.operationId}>
                <td className="p-3 font-mono text-[11px] text-slate-300">{e.operationId}</td>
                <td className="p-3 font-bold text-white">{e.entityType}</td>
                <td className="p-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${e.status === "SYNCED" ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"}`}>{e.status}</span></td>
                <td className="p-3">{e.retryCount}</td>
                <td className="p-3 text-rose-400 text-[11px]">{e.lastError || ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Encrypted Backups */}
      <div className="rounded-2xl bg-[#0f172a] border border-slate-800 overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-800 font-bold text-sm text-white">Encrypted Local Backups (.spbak AES-256-GCM)</div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
            <tr><th className="p-3">File</th><th className="p-3">Size</th><th className="p-3">Created (UTC)</th><th className="p-3">SHA-256</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {backups.map((b) => (
              <tr key={b.fileName}>
                <td className="p-3 font-bold text-white">{b.fileName}</td>
                <td className="p-3 text-slate-300">{(b.sizeBytes / 1024).toFixed(1)} KB</td>
                <td className="p-3 text-slate-400">{b.createdAtUtc}</td>
                <td className="p-3 font-mono text-[11px] text-slate-400">{(b.sha256 || "").slice(0, 20)}...</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
