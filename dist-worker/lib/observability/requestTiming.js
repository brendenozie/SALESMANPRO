"use strict";
/**
 * lib/observability/requestTiming.ts
 *
 * Lightweight AsyncLocalStorage store for accumulating per-request
 * database query duration without passing context through every Prisma call.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.runWithRequestTiming = runWithRequestTiming;
exports.addDbDuration = addDbDuration;
exports.getAccumulatedDbDuration = getAccumulatedDbDuration;
const node_async_hooks_1 = require("node:async_hooks");
const requestTimingStorage = new node_async_hooks_1.AsyncLocalStorage();
function runWithRequestTiming(fn) {
    return requestTimingStorage.run({ dbDurationMs: 0 }, fn);
}
function addDbDuration(durationMs) {
    const store = requestTimingStorage.getStore();
    if (store && Number.isFinite(durationMs) && durationMs > 0) {
        store.dbDurationMs += durationMs;
    }
}
function getAccumulatedDbDuration() {
    const store = requestTimingStorage.getStore();
    if (!store)
        return undefined;
    return Math.round(store.dbDurationMs * 10) / 10;
}
