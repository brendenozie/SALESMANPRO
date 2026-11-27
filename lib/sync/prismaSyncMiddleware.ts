import { AsyncLocalStorage } from "async_hooks";
import { appendSyncChange } from "@/lib/sync/changeLogService";

/**
 * Re-entrancy guard: prevents syncCommandProcessor writes from re-emitting
 * duplicate SyncChangeLog entries when already explicitly logged.
 */
const syncHookContext = new AsyncLocalStorage<{ suppressSyncHook: boolean }>();

export function runWithoutSyncHook<T>(fn: () => Promise<T>): Promise<T> {
  return syncHookContext.run({ suppressSyncHook: true }, fn);
}

const SYNCED_MODEL_MAP: Record<string, string> = {
  Product: "PRODUCT",
  marketplaceListings: "PRODUCT",
  MarketplaceListings: "PRODUCT",
  InventoryItem: "INVENTORY",
  CustomerOrder: "ORDER",
  Consumer: "CUSTOMER",
  Expense: "EXPENSE",
  StaffProfile: "STAFF",
  StockTransfer: "INVENTORY",
};

const MUTATION_TO_CHANGE_TYPE: Record<string, "CREATED" | "UPDATED" | "DELETED"> = {
  create: "CREATED",
  update: "UPDATED",
  upsert: "UPDATED",
  delete: "DELETED",
};

/**
 * Registers a non-blocking Prisma middleware that captures web-originated mutations
 * on synced tenant models and emits SyncChangeLog entries (including DELETED tombstones)
 * so offline SalesmanPro Desktop terminals receive incremental updates via /api/sync/pull.
 */
export function registerPrismaSyncChangeLogHook(prismaClient: any) {
  if (!prismaClient || typeof prismaClient.$use !== "function") return;
  if (prismaClient.__salesmanProSyncHookRegistered) return;
  prismaClient.__salesmanProSyncHookRegistered = true;

  prismaClient.$use(async (params: any, next: (params: any) => Promise<any>) => {
    const result = await next(params);

    try {
      const ctx = syncHookContext.getStore();
      if (ctx?.suppressSyncHook) return result;

      const entityType = params.model ? SYNCED_MODEL_MAP[params.model] : undefined;
      const changeType = params.action ? MUTATION_TO_CHANGE_TYPE[params.action] : undefined;
      if (!entityType || !changeType) return result;

      const companyId: string | undefined =
        result?.companyId ||
        params.args?.data?.companyId ||
        params.args?.where?.companyId;

      const entityId: string | undefined =
        result?.id ||
        params.args?.where?.id;

      if (!companyId || !entityId) return result;

      // Fire-and-forget inside suppressed context so web latency is never impacted
      void runWithoutSyncHook(async () => {
        await appendSyncChange({
          companyId,
          storeId: result?.storeId || null,
          entityType,
          entityId: String(entityId),
          changeType,
          payload: changeType === "DELETED" ? { id: String(entityId), deleted: true } : result,
          sourceDeviceId: "CLOUD_WEB",
        });
      }).catch(() => null);
    } catch {
      // Never break primary web database operations
    }

    return result;
  });
}
