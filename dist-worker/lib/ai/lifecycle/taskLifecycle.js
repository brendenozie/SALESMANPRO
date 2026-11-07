"use strict";
/**
 * lib/ai/lifecycle/taskLifecycle.ts
 *
 * Finite State Machine, Transition Validator, Health Evaluator, and Dual-Clock
 * Lifetime Engine for SalesmanPro AI Agent Tasks.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaskLifecycleEngine = exports.VALID_TRANSITIONS = exports.TERMINAL_STATES = exports.EXECUTION_STATES = exports.INITIAL_STATES = void 0;
const taskTypes_1 = require("./taskTypes");
exports.INITIAL_STATES = new Set([
    "DRAFT",
    "PENDING",
    "SCHEDULED",
    "QUEUED",
    "ASSIGNED",
]);
exports.EXECUTION_STATES = new Set([
    "RUNNING",
    "PAUSE_REQUESTED",
    "PAUSED",
    "WAITING_APPROVAL",
    "WAITING_DEPENDENCY",
    "RETRYING",
    "CANCEL_REQUESTED",
    "ABORT_REQUESTED",
]);
exports.TERMINAL_STATES = new Set([
    "COMPLETED",
    "FAILED",
    "CANCELLED",
    "ABORTED",
    "EXPIRED",
    "REJECTED",
]);
/**
 * Valid transitions dictionary.
 * Ensures strict enforcement of task lifecycle progression.
 */
exports.VALID_TRANSITIONS = {
    DRAFT: new Set(["PENDING", "SCHEDULED", "CANCELLED", "REJECTED"]),
    PENDING: new Set(["QUEUED", "SCHEDULED", "WAITING_APPROVAL", "CANCEL_REQUESTED", "CANCELLED", "EXPIRED", "REJECTED"]),
    SCHEDULED: new Set(["QUEUED", "CANCEL_REQUESTED", "CANCELLED", "EXPIRED"]),
    QUEUED: new Set(["ASSIGNED", "RUNNING", "PAUSE_REQUESTED", "PAUSED", "CANCEL_REQUESTED", "CANCELLED", "EXPIRED"]),
    ASSIGNED: new Set(["RUNNING", "PAUSE_REQUESTED", "PAUSED", "CANCEL_REQUESTED", "CANCELLED", "EXPIRED", "QUEUED"]),
    RUNNING: new Set([
        "PAUSE_REQUESTED",
        "PAUSED",
        "WAITING_APPROVAL",
        "WAITING_DEPENDENCY",
        "CANCEL_REQUESTED",
        "CANCELLED",
        "ABORT_REQUESTED",
        "ABORTED",
        "COMPLETED",
        "FAILED",
        "EXPIRED",
    ]),
    PAUSE_REQUESTED: new Set(["PAUSED", "RUNNING", "ABORT_REQUESTED", "ABORTED", "CANCELLED", "EXPIRED", "FAILED"]),
    PAUSED: new Set(["QUEUED", "RUNNING", "CANCEL_REQUESTED", "CANCELLED", "ABORT_REQUESTED", "ABORTED", "EXPIRED"]),
    WAITING_APPROVAL: new Set(["QUEUED", "RUNNING", "CANCEL_REQUESTED", "CANCELLED", "REJECTED", "EXPIRED"]),
    WAITING_DEPENDENCY: new Set(["QUEUED", "RUNNING", "CANCEL_REQUESTED", "CANCELLED", "EXPIRED", "FAILED"]),
    RETRYING: new Set(["QUEUED", "RUNNING", "CANCEL_REQUESTED", "CANCELLED", "ABORT_REQUESTED", "ABORTED", "EXPIRED", "FAILED"]),
    CANCEL_REQUESTED: new Set(["CANCELLED", "FAILED", "EXPIRED"]),
    ABORT_REQUESTED: new Set(["ABORTED", "FAILED", "EXPIRED"]),
    // Terminal states allow NO further transitions, EXCEPT:
    // FAILED, EXPIRED may transition to RETRYING if explicitly authorized
    COMPLETED: new Set([]),
    FAILED: new Set(["RETRYING"]),
    CANCELLED: new Set([]),
    ABORTED: new Set([]),
    EXPIRED: new Set(["RETRYING"]),
    REJECTED: new Set([]),
};
class TaskLifecycleEngine {
    /**
     * Checks whether a proposed transition from currentStatus to nextStatus is valid.
     */
    static isValidTransition(currentStatus, nextStatus) {
        if (currentStatus === nextStatus)
            return true; // Idempotent no-op
        const allowed = exports.VALID_TRANSITIONS[currentStatus];
        return allowed ? allowed.has(nextStatus) : false;
    }
    /**
     * Validates a transition and throws a detailed error if disallowed.
     */
    static assertValidTransition(currentStatus, nextStatus, taskId) {
        if (!this.isValidTransition(currentStatus, nextStatus)) {
            throw new Error(`[TaskLifecycle] Invalid state transition: Task ${taskId ? `#${taskId} ` : ""}cannot transition from '${currentStatus}' to '${nextStatus}'.`);
        }
    }
    /**
     * Identifies whether a status is terminal.
     */
    static isTerminal(status) {
        return exports.TERMINAL_STATES.has(status);
    }
    /**
     * Identifies whether a status represents active or pending execution.
     */
    static isActive(status) {
        return status === "RUNNING" || status === "QUEUED" || status === "ASSIGNED" || status === "RETRYING";
    }
    /**
     * Evaluates task health based on dual clocks, queues, and heartbeat recency.
     */
    static evaluateHealth(task) {
        const now = Date.now();
        const policy = { ...taskTypes_1.DEFAULT_SHELF_LIFE_POLICY, ...task.policy };
        // 1. If status is EXPIRED or explicit expiration/deadline date has passed
        if (task.status === "EXPIRED")
            return "EXPIRED";
        if (task.expiresAt && new Date(task.expiresAt).getTime() < now)
            return "EXPIRED";
        if (task.deadlineAt && new Date(task.deadlineAt).getTime() < now)
            return "EXPIRED";
        // 2. Orphan detection:
        // If task is marked QUEUED or RUNNING in DB but queue job is confirmed non-existent
        if (task.queueJobExists === false && (task.status === "QUEUED" || task.status === "RUNNING")) {
            return "ORPHANED";
        }
        const createdTime = new Date(task.createdAt).getTime();
        const ageMinutes = (now - createdTime) / (60 * 1000);
        // 3. Stale checks based on independent lifetime clocks:
        switch (task.status) {
            case "PENDING":
                if (ageMinutes > policy.pendingMaxMinutes)
                    return "STALE";
                return "WAITING";
            case "QUEUED":
                if (ageMinutes > policy.queuedMaxMinutes)
                    return "STALE";
                return "WAITING";
            case "ASSIGNED": {
                const lastHb = task.lastHeartbeatAt ? new Date(task.lastHeartbeatAt).getTime() : createdTime;
                const assignedSilentMinutes = (now - lastHb) / (60 * 1000);
                if (assignedSilentMinutes > policy.assignedHeartbeatMinutes)
                    return "STALE";
                return "WAITING";
            }
            case "RUNNING": {
                // Clock 2: Execution Lifetime check
                if (task.startedAt) {
                    const runDurationMinutes = (now - new Date(task.startedAt).getTime()) / (60 * 1000);
                    if (runDurationMinutes > policy.runningTimeoutMinutes)
                        return "STALE";
                }
                // Heartbeat check
                if (task.lastHeartbeatAt) {
                    const silentMinutes = (now - new Date(task.lastHeartbeatAt).getTime()) / (60 * 1000);
                    if (silentMinutes > 5)
                        return "STALE"; // 5 minutes without worker heartbeat
                }
                return "HEALTHY";
            }
            case "PAUSED": {
                const pausedDays = ageMinutes / (60 * 24);
                if (pausedDays > policy.pausedMaxDays)
                    return "STALE";
                return "WAITING";
            }
            case "WAITING_APPROVAL":
                if (ageMinutes > policy.waitingApprovalMaxMinutes)
                    return "STALE";
                return "WAITING";
            case "WAITING_DEPENDENCY":
                if (ageMinutes > policy.waitingDependencyMaxMinutes)
                    return "STALE";
                return "WAITING";
            case "RETRYING":
                return "WAITING";
            case "COMPLETED":
            case "CANCELLED":
            case "ABORTED":
            case "REJECTED":
            case "FAILED":
                return "HEALTHY";
            default:
                return "HEALTHY";
        }
    }
    /**
     * Determines if a task has exceeded its permitted shelf-life or execution timeout
     * and should be transitioned to EXPIRED.
     */
    static shouldExpire(task) {
        if (this.isTerminal(task.status))
            return { expire: false };
        const now = Date.now();
        const policy = { ...taskTypes_1.DEFAULT_SHELF_LIFE_POLICY, ...task.policy };
        // Explicit expiresAt
        if (task.expiresAt && new Date(task.expiresAt).getTime() <= now) {
            return { expire: true, reason: `Configured task expiration deadline exceeded (${task.expiresAt}).` };
        }
        // Explicit deadlineAt
        if (task.deadlineAt && new Date(task.deadlineAt).getTime() <= now) {
            return { expire: true, reason: `Task execution deadline passed (${task.deadlineAt}).` };
        }
        const createdTime = new Date(task.createdAt).getTime();
        const ageMinutes = (now - createdTime) / (60 * 1000);
        // Unprocessed PENDING shelf-life (default: 24h)
        if (task.status === "PENDING" && ageMinutes > policy.pendingMaxMinutes) {
            return { expire: true, reason: `Unprocessed task expired after ${policy.pendingMaxMinutes / 60} hours in PENDING state.` };
        }
        // Unexecuted QUEUED shelf-life (default: 12h)
        if (task.status === "QUEUED" && ageMinutes > policy.queuedMaxMinutes) {
            return { expire: true, reason: `Unexecuted QUEUED task expired after ${policy.queuedMaxMinutes / 60} hours without worker assignment.` };
        }
        // Human Approval timeout (default: 72h)
        if (task.status === "WAITING_APPROVAL" && ageMinutes > policy.waitingApprovalMaxMinutes) {
            return { expire: true, reason: `Human approval request expired after ${policy.waitingApprovalMaxMinutes / 60} hours.` };
        }
        // Dependency wait timeout (default: 72h)
        if (task.status === "WAITING_DEPENDENCY" && ageMinutes > policy.waitingDependencyMaxMinutes) {
            return { expire: true, reason: `Dependency wait expired after ${policy.waitingDependencyMaxMinutes / 60} hours.` };
        }
        // Paused task retention limit (default: 7d)
        if (task.status === "PAUSED") {
            const pausedDays = ageMinutes / (60 * 24);
            if (pausedDays > policy.pausedMaxDays) {
                return { expire: true, reason: `Paused task expired after exceeding ${policy.pausedMaxDays} days retention limit.` };
            }
        }
        // Active RUNNING execution timeout (Clock 2: Execution budget)
        if (task.status === "RUNNING" && task.startedAt) {
            const runDurationMinutes = (now - new Date(task.startedAt).getTime()) / (60 * 1000);
            if (runDurationMinutes > policy.runningTimeoutMinutes) {
                return { expire: true, reason: `Task execution timed out after ${runDurationMinutes.toFixed(1)} minutes (Limit: ${policy.runningTimeoutMinutes}m).` };
            }
        }
        return { expire: false };
    }
}
exports.TaskLifecycleEngine = TaskLifecycleEngine;
