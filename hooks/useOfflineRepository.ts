"use client";

import { useState, useEffect, useCallback } from "react";
import { ucdr, UnifiedOfflineOperation } from "@/lib/offline/unifiedClientDataRepository";

export interface UseOfflineRepositoryOptions<T> {
  entityType: UnifiedOfflineOperation["entityType"];
  companyId: string;
  fetchOnline?: () => Promise<T[]>;
  initialData?: T[];
}

export function useOfflineRepository<T extends { id: string }>({
  entityType,
  companyId,
  fetchOnline,
  initialData = [],
}: UseOfflineRepositoryOptions<T>) {
  const [data, setData] = useState<T[]>(initialData);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [isCached, setIsCached] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pendingOps, setPendingOps] = useState<UnifiedOfflineOperation[]>([]);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Load from local IndexedDB first
  const loadLocalData = useCallback(async () => {
    if (!companyId) return;

    let localItems: any[] = [];
    if (entityType === "SALE" || entityType === "ORDER") {
      localItems = await ucdr.getCachedOrders(companyId);
    } else if (entityType === "CUSTOMER") {
      localItems = await ucdr.getCachedCustomers(companyId);
    } else if (entityType === "INVENTORY_DELTA" || entityType === "INVENTORY_MOVEMENT") {
      localItems = await ucdr.getCachedInventory(companyId);
    } else if (entityType === "STUDENT") {
      localItems = await ucdr.getCachedStudents(companyId);
    } else if (entityType === "ATTENDANCE") {
      localItems = await ucdr.getCachedAttendance(companyId);
    } else {
      localItems = await ucdr.getCachedProducts(companyId);
    }

    if (localItems && localItems.length > 0) {
      setData(localItems as T[]);
      setIsCached(true);
    }

    const syncTime = await ucdr.getMetadata(
      `last_sync_${entityType.toLowerCase()}_${companyId}`
    );
    if (syncTime) setLastSyncedAt(syncTime);

    const pending = await ucdr.getPendingOperations(companyId);
    setPendingOps(pending);
  }, [companyId, entityType]);

  // Online network fetch & cache update
  const refreshOnline = useCallback(async () => {
    if (!fetchOnline || (typeof navigator !== "undefined" && !navigator.onLine)) {
      return;
    }

    try {
      const remote = await fetchOnline();
      if (Array.isArray(remote) && remote.length > 0) {
        setData(remote);
        setIsCached(false);

        // Update local storage
        if (entityType === "SALE" || entityType === "ORDER") {
          await ucdr.cacheOrders(companyId, remote);
        } else if (entityType === "CUSTOMER") {
          await ucdr.cacheCustomers(companyId, remote);
        } else if (entityType === "INVENTORY_DELTA" || entityType === "INVENTORY_MOVEMENT") {
          await ucdr.cacheInventory(companyId, remote);
        } else if (entityType === "STUDENT") {
          await ucdr.cacheStudents(companyId, remote);
        } else if (entityType === "ATTENDANCE") {
          await ucdr.cacheAttendance(companyId, remote);
        } else {
          await ucdr.cacheProducts(companyId, remote);
        }

        const now = new Date().toISOString();
        setLastSyncedAt(now);
      }
    } catch (err) {
      console.warn(`[useOfflineRepository] Network fetch error for ${entityType}:`, err);
      // Fallback to local data on fetch failure
      await loadLocalData();
    }
  }, [companyId, entityType, fetchOnline, loadLocalData]);

  // Trigger background sync of queued operations
  const syncPendingOperations = useCallback(async () => {
    if (isSyncing || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    const pending = await ucdr.getPendingOperations(companyId);
    if (!pending.length) return;

    setIsSyncing(true);
    try {
      const res = await fetch("/api/sync/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: pending[0]?.deviceId || "WEB_CLIENT",
          companyId,
          operations: pending.map((op) => ({
            operationId: op.id,
            idempotencyKey: op.idempotencyKey,
            entityType: op.entityType,
            entityLocalId: op.entityLocalId || op.id,
            entityId: op.entityId,
            operationType: op.operationType,
            payload: op.payload,
            clientTimestamp: op.createdAt,
          })),
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const results = json.data?.results || json.results || [];
        for (const r of results) {
          if (r.status === "SUCCESS" || r.status === "APPLIED") {
            await ucdr.updateOperationStatus(
              r.operationId,
              "SYNCED",
              undefined,
              r.serverEntityId
            );
          } else if (r.status === "CONFLICT") {
            await ucdr.updateOperationStatus(
              r.operationId,
              "CONFLICT",
              r.error || "Conflict detected"
            );
          } else {
            await ucdr.updateOperationStatus(
              r.operationId,
              "FAILED",
              r.error || "Sync failure"
            );
          }
        }
      }
    } catch (syncErr: any) {
      console.warn("[useOfflineRepository] Sync dispatch warning:", syncErr.message);
    } finally {
      setIsSyncing(false);
      const remaining = await ucdr.getPendingOperations(companyId);
      setPendingOps(remaining);
    }
  }, [companyId, isSyncing]);

  // Queue a new offline mutation
  const queueOperation = useCallback(
    async (
      operationType: UnifiedOfflineOperation["operationType"],
      payload: Record<string, any>,
      entityId?: string
    ) => {
      const id = `op_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      const deviceId =
        (typeof window !== "undefined" &&
          localStorage.getItem("salesmanpro_pos_device_id")) ||
        "WEB_CLIENT";
      const now = new Date().toISOString();

      const op: UnifiedOfflineOperation = {
        id,
        idempotencyKey: `${deviceId}:${id}`,
        companyId,
        deviceId,
        entityType,
        operationType,
        entityId,
        entityLocalId: id,
        payload,
        createdAt: now,
        updatedAt: now,
        status: "PENDING",
        retryCount: 0,
      };

      await ucdr.enqueueOperation(op);
      const updated = await ucdr.getPendingOperations(companyId);
      setPendingOps(updated);

      // Attempt immediate sync if online
      if (typeof navigator !== "undefined" && navigator.onLine) {
        syncPendingOperations();
      }

      return op;
    },
    [companyId, entityType, syncPendingOperations]
  );

  // Initialize and listen to connectivity events
  useEffect(() => {
    if (typeof window === "undefined") return;

    loadLocalData().then(() => {
      if (navigator.onLine && fetchOnline) {
        refreshOnline();
      }
    });

    const handleOnline = () => {
      setIsOnline(true);
      refreshOnline();
      syncPendingOperations();
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [fetchOnline, loadLocalData, refreshOnline, syncPendingOperations]);

  return {
    data,
    setData,
    isOnline,
    isCached,
    lastSyncedAt,
    pendingOps,
    isSyncing,
    queueOperation,
    syncPendingOperations,
    refreshOnline,
  };
}

