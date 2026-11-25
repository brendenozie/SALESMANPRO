/**
 * lib/observability/requestTiming.ts
 *
 * Lightweight AsyncLocalStorage store for accumulating per-request
 * database query duration without passing context through every Prisma call.
 */

import { AsyncLocalStorage } from "node:async_hooks";

export interface RequestTimingContext {
  dbDurationMs: number;
}

const requestTimingStorage = new AsyncLocalStorage<RequestTimingContext>();

export function runWithRequestTiming<T>(fn: () => Promise<T>): Promise<T> {
  return requestTimingStorage.run({ dbDurationMs: 0 }, fn);
}

export function addDbDuration(durationMs: number): void {
  const store = requestTimingStorage.getStore();
  if (store && Number.isFinite(durationMs) && durationMs > 0) {
    store.dbDurationMs += durationMs;
  }
}

export function getAccumulatedDbDuration(): number | undefined {
  const store = requestTimingStorage.getStore();
  if (!store) return undefined;
  return Math.round(store.dbDurationMs * 10) / 10;
}
