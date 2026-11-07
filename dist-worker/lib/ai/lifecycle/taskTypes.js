"use strict";
/**
 * lib/ai/lifecycle/taskTypes.ts
 *
 * Canonical definitions for AI Agent Task Lifecycle, Priorities, Health Classifications,
 * Timestamps, Shelf-Life Policies, and Audit Trails across SalesmanPro, Ghuba,
 * Admin Web Studio, and WhatsApp AI.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_SHELF_LIFE_POLICY = exports.TASK_PRIORITY_FROM_WEIGHT = exports.TASK_PRIORITY_WEIGHTS = void 0;
exports.TASK_PRIORITY_WEIGHTS = {
    CRITICAL: 4,
    HIGH: 3,
    NORMAL: 2,
    LOW: 1,
};
exports.TASK_PRIORITY_FROM_WEIGHT = {
    4: "CRITICAL",
    3: "HIGH",
    2: "NORMAL",
    1: "LOW",
};
exports.DEFAULT_SHELF_LIFE_POLICY = {
    pendingMaxMinutes: 24 * 60,
    queuedMaxMinutes: 12 * 60,
    assignedHeartbeatMinutes: 30,
    runningTimeoutMinutes: 15,
    waitingApprovalMaxMinutes: 72 * 60,
    waitingDependencyMaxMinutes: 72 * 60,
    pausedMaxDays: 7,
    maxRetries: 3,
};
