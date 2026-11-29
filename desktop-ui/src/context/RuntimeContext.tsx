import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { localFetch, SessionInfo, SyncStatus, switchLocalCompany } from "../lib/localApi";

interface RuntimeContextValue {
  session: SessionInfo | null;
  syncStatus: SyncStatus | null;
  toast: { message: string; type: "info" | "success" | "error" } | null;
  notify: (message: string, type?: "info" | "success" | "error") => void;
  refreshSession: () => Promise<void>;
  refreshSyncStatus: () => Promise<void>;
  triggerSyncNow: () => Promise<void>;
  switchOperatorPin: (pin: string) => Promise<boolean>;
  switchCompany: (companyId: string, storeId?: string) => Promise<boolean>;
}

const RuntimeContext = createContext<RuntimeContextValue | null>(null);

export function RuntimeProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "info" | "success" | "error" } | null>(null);

  const notify = useCallback((message: string, type: "info" | "success" | "error" = "info") => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await localFetch<SessionInfo & { success: boolean }>("/api/local/auth/session");
      setSession(data);
    } catch {
      setSession(null);
    }
  }, []);

  const refreshSyncStatus = useCallback(async () => {
    try {
      const data = await localFetch<{ status: SyncStatus }>("/api/local/sync/status");
      setSyncStatus(data.status);
    } catch {
      // Ignore while booting
    }
  }, []);

  const triggerSyncNow = useCallback(async () => {
    notify("Synchronizing with SalesmanPro Cloud...", "info");
    try {
      const data = await localFetch<{ status: SyncStatus }>("/api/local/sync/trigger", { method: "POST" });
      setSyncStatus(data.status);
      if (data.status.lastError) {
        notify(data.status.lastError, "error");
      } else {
        notify(`Sync complete! Pending: ${data.status.pendingCount}`, "success");
      }
    } catch (err: any) {
      notify(`Sync failed: ${err.message}`, "error");
    }
  }, [notify]);

  const switchOperatorPin = useCallback(
    async (pin: string) => {
      try {
        const res = await localFetch<{ user: { name: string; role: string } }>("/api/local/auth/pin-switch", {
          method: "POST",
          body: JSON.stringify({ pin }),
        });
        notify(`Switched operator to ${res.user.name} (${res.user.role})`, "success");
        await refreshSession();
        return true;
      } catch (err: any) {
        notify(`PIN switch failed: ${err.message}`, "error");
        return false;
      }
    },
    [notify, refreshSession]
  );

  const switchCompany = useCallback(
    async (companyId: string, storeId?: string) => {
      try {
        const res = await switchLocalCompany(companyId, storeId);
        notify(`Switched active store to ${res.company?.name || companyId}`, "success");
        await refreshSession();
        return true;
      } catch (err: any) {
        notify(`Store switch failed: ${err.message}`, "error");
        return false;
      }
    },
    [notify, refreshSession]
  );

  useEffect(() => {
    refreshSession();
    refreshSyncStatus();
    const timer = window.setInterval(refreshSyncStatus, 15000);
    return () => window.clearInterval(timer);
  }, [refreshSession, refreshSyncStatus]);

  return (
    <RuntimeContext.Provider
      value={{
        session,
        syncStatus,
        toast,
        notify,
        refreshSession,
        refreshSyncStatus,
        triggerSyncNow,
        switchOperatorPin,
        switchCompany,
      }}
    >
      {children}
    </RuntimeContext.Provider>
  );
}

export function useRuntime() {
  const ctx = useContext(RuntimeContext);
  if (!ctx) throw new Error("useRuntime must be used inside RuntimeProvider");
  return ctx;
}
