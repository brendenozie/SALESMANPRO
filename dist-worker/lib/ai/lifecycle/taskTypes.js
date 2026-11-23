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
    pendingMaxMinutes: 24 * 60, // 24 hours
    queuedMaxMinutes: 12 * 60, // 12 hours
    assignedHeartbeatMinutes: 30, // 30 minutes
    runningTimeoutMinutes: 15, // 15 minutes execution budget
    waitingApprovalMaxMinutes: 72 * 60, // 72 hours
    waitingDependencyMaxMinutes: 72 * 60, // 72 hours
    pausedMaxDays: 7, // 7 days
    maxRetries: 3,
};
