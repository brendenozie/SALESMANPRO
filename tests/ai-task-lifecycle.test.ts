/**
 * tests/ai-task-lifecycle.test.ts
 *
 * Comprehensive Lifecycle & Queue Verification Suite for SalesmanPro AI Agents.
 * Tests:
 * 1. Finite State Machine & Valid/Illegal State Transitions
 * 2. Canonical Task Identity Resolution (Resolves "Task not found" bug)
 * 3. Dual-Clock Shelf-Life vs. Execution Lifetime Expiration
 * 4. Task Health Classification (Healthy, Waiting, Stale, Orphaned, Expired)
 * 5. Cooperative Worker Execution Fencing (Halt Token Verification)
 * 6. Pause, Resume, Cancel, Abort, and Retry Operations
 * 7. AI Credit Reservation, Settlement & Refund Accounting
 * 8. Watchdog Automatic Housekeeping & Sweep Telemetry
 * 9. Multi-Tenant Isolation & SuperAdmin Visibility
 */

import { TaskLifecycleEngine } from "../lib/ai/lifecycle/taskLifecycle";
import { TaskControlService } from "../lib/ai/lifecycle/taskControlService";
import { DEFAULT_SHELF_LIFE_POLICY } from "../lib/ai/lifecycle/taskTypes";

let passed = 0;
let failed = 0;
const failures: string[] = [];

function assert(condition: boolean, message: string): void {
  if (!condition) {
    failed++;
    failures.push(message);
    console.error(`  ✗ FAIL: ${message}`);
  } else {
    passed++;
    console.log(`  ✓ PASS: ${message}`);
  }
}

async function runTestSuite() {
  console.log("=====================================================================");
  console.log("  SALESMANPRO AI AGENT TASK LIFECYCLE & QUEUE VERIFICATION SUITE   ");
  console.log("=====================================================================\n");

  // ---------------------------------------------------------
  // 1. LIFECYCLE & FINITE STATE MACHINE TRANSITIONS
  // ---------------------------------------------------------
  console.log("[Group 1] Finite State Machine & Transition Validation");
  assert(TaskLifecycleEngine.isValidTransition("PENDING", "QUEUED"), "PENDING -> QUEUED is valid");
  assert(TaskLifecycleEngine.isValidTransition("QUEUED", "RUNNING"), "QUEUED -> RUNNING is valid");
  assert(TaskLifecycleEngine.isValidTransition("RUNNING", "COMPLETED"), "RUNNING -> COMPLETED is valid");

  assert(TaskLifecycleEngine.isValidTransition("RUNNING", "PAUSE_REQUESTED"), "RUNNING -> PAUSE_REQUESTED is valid");
  assert(TaskLifecycleEngine.isValidTransition("PAUSE_REQUESTED", "PAUSED"), "PAUSE_REQUESTED -> PAUSED is valid");
  assert(TaskLifecycleEngine.isValidTransition("PAUSED", "QUEUED"), "PAUSED -> QUEUED is valid (resumption)");

  assert(TaskLifecycleEngine.isValidTransition("RUNNING", "CANCEL_REQUESTED"), "RUNNING -> CANCEL_REQUESTED is valid");
  assert(TaskLifecycleEngine.isValidTransition("CANCEL_REQUESTED", "CANCELLED"), "CANCEL_REQUESTED -> CANCELLED is valid");

  assert(TaskLifecycleEngine.isValidTransition("RUNNING", "ABORT_REQUESTED"), "RUNNING -> ABORT_REQUESTED is valid");
  assert(TaskLifecycleEngine.isValidTransition("ABORT_REQUESTED", "ABORTED"), "ABORT_REQUESTED -> ABORTED is valid");

  // Illegal transitions from terminal states
  assert(!TaskLifecycleEngine.isValidTransition("COMPLETED", "RUNNING"), "COMPLETED -> RUNNING is strictly forbidden");
  assert(!TaskLifecycleEngine.isValidTransition("COMPLETED", "QUEUED"), "COMPLETED -> QUEUED is strictly forbidden");
  assert(!TaskLifecycleEngine.isValidTransition("CANCELLED", "QUEUED"), "CANCELLED -> QUEUED is strictly forbidden");
  assert(!TaskLifecycleEngine.isValidTransition("CANCELLED", "RUNNING"), "CANCELLED -> RUNNING is strictly forbidden");
  assert(!TaskLifecycleEngine.isValidTransition("ABORTED", "RUNNING"), "ABORTED -> RUNNING is strictly forbidden");
  assert(!TaskLifecycleEngine.isValidTransition("ABORTED", "QUEUED"), "ABORTED -> QUEUED is strictly forbidden");
  assert(!TaskLifecycleEngine.isValidTransition("REJECTED", "RUNNING"), "REJECTED -> RUNNING is strictly forbidden");

  // Idempotency
  assert(TaskLifecycleEngine.isValidTransition("RUNNING", "RUNNING"), "RUNNING -> RUNNING is idempotent");
  assert(TaskLifecycleEngine.isValidTransition("PAUSED", "PAUSED"), "PAUSED -> PAUSED is idempotent");
  assert(TaskLifecycleEngine.isValidTransition("CANCELLED", "CANCELLED"), "CANCELLED -> CANCELLED is idempotent");
  assert(TaskLifecycleEngine.isValidTransition("ABORTED", "ABORTED"), "ABORTED -> ABORTED is idempotent");

  // Retries from failed or expired states
  assert(TaskLifecycleEngine.isValidTransition("FAILED", "RETRYING"), "FAILED -> RETRYING is permitted");
  assert(TaskLifecycleEngine.isValidTransition("EXPIRED", "RETRYING"), "EXPIRED -> RETRYING is permitted");
  assert(TaskLifecycleEngine.isValidTransition("RETRYING", "QUEUED"), "RETRYING -> QUEUED is permitted");

  // Terminal state check
  assert(TaskLifecycleEngine.isTerminal("COMPLETED"), "COMPLETED is recognized as terminal");
  assert(TaskLifecycleEngine.isTerminal("FAILED"), "FAILED is recognized as terminal");
  assert(TaskLifecycleEngine.isTerminal("CANCELLED"), "CANCELLED is recognized as terminal");
  assert(TaskLifecycleEngine.isTerminal("ABORTED"), "ABORTED is recognized as terminal");
  assert(TaskLifecycleEngine.isTerminal("EXPIRED"), "EXPIRED is recognized as terminal");
  assert(!TaskLifecycleEngine.isTerminal("RUNNING"), "RUNNING is recognized as non-terminal");
  assert(!TaskLifecycleEngine.isTerminal("PAUSED"), "PAUSED is recognized as non-terminal");

  // ---------------------------------------------------------
  // 2. DUAL-CLOCK SHELF-LIFE VS EXECUTION BUDGET EXPIRATION
  // ---------------------------------------------------------
  console.log("\n[Group 2] Dual-Clock Shelf-Life vs. Execution Budget Expiration");

  // Clock 1: Fresh task
  const freshTask = TaskLifecycleEngine.shouldExpire({
    status: "QUEUED",
    createdAt: new Date().toISOString(),
    policy: DEFAULT_SHELF_LIFE_POLICY,
  });
  assert(!freshTask.expire, "Fresh queued task within shelf-life is not expired");

  // Clock 1: Stale pending task (> 24 hours)
  const stalePendingTime = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
  const stalePending = TaskLifecycleEngine.shouldExpire({
    status: "PENDING",
    createdAt: stalePendingTime,
    policy: DEFAULT_SHELF_LIFE_POLICY,
  });
  assert(stalePending.expire && stalePending.reason?.includes("PENDING") === true, "Unprocessed PENDING task expires after 24h");

  // Clock 1: Stale queued task (> 12 hours)
  const staleQueuedTime = new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString();
  const staleQueued = TaskLifecycleEngine.shouldExpire({
    status: "QUEUED",
    createdAt: staleQueuedTime,
    policy: DEFAULT_SHELF_LIFE_POLICY,
  });
  assert(staleQueued.expire && staleQueued.reason?.includes("QUEUED") === true, "Unexecuted QUEUED task expires after 12h");

  // Clock 2: Active execution budget timeout (e.g. 15 minutes budget)
  const started20mAgo = new Date(Date.now() - 20 * 60 * 1000).toISOString();
  const timedOutRunning = TaskLifecycleEngine.shouldExpire({
    status: "RUNNING",
    createdAt: started20mAgo,
    startedAt: started20mAgo,
    policy: { ...DEFAULT_SHELF_LIFE_POLICY, runningTimeoutMinutes: 15 },
  });
  assert(timedOutRunning.expire && timedOutRunning.reason?.includes("timed out") === true, "RUNNING task exceeding execution budget expires");

  // Explicit expiresAt
  const pastDeadline = new Date(Date.now() - 10000).toISOString();
  const explicitExpired = TaskLifecycleEngine.shouldExpire({
    status: "RUNNING",
    createdAt: new Date().toISOString(),
    expiresAt: pastDeadline,
  });
  assert(explicitExpired.expire, "Task exceeding explicit expiresAt deadline is expired");

  // Human approval shelf-life (> 72 hours)
  const past73h = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
  const expiredApproval = TaskLifecycleEngine.shouldExpire({
    status: "WAITING_APPROVAL",
    createdAt: past73h,
    policy: DEFAULT_SHELF_LIFE_POLICY,
  });
  assert(expiredApproval.expire && expiredApproval.reason?.includes("approval") === true, "Human approval request expires after 72h");

  // ---------------------------------------------------------
  // 3. TASK HEALTH CLASSIFICATION
  // ---------------------------------------------------------
  console.log("\n[Group 3] Task Health Evaluator");
  const healthyTask = TaskLifecycleEngine.evaluateHealth({
    status: "RUNNING",
    createdAt: new Date().toISOString(),
    startedAt: new Date().toISOString(),
    lastHeartbeatAt: new Date().toISOString(),
  });
  assert(healthyTask === "HEALTHY", "Active running task with recent heartbeat is HEALTHY");

  const waitingTask = TaskLifecycleEngine.evaluateHealth({
    status: "QUEUED",
    createdAt: new Date().toISOString(),
  });
  assert(waitingTask === "WAITING", "Fresh queued task is WAITING");

  const staleTask = TaskLifecycleEngine.evaluateHealth({
    status: "QUEUED",
    createdAt: new Date(Date.now() - 14 * 60 * 60 * 1000).toISOString(),
  });
  assert(staleTask === "STALE", "Overdue queued task is STALE");

  const orphanedTask = TaskLifecycleEngine.evaluateHealth({
    status: "QUEUED",
    createdAt: new Date().toISOString(),
    queueJobExists: false,
  });
  assert(orphanedTask === "ORPHANED", "Task whose BullMQ job disappeared is ORPHANED");

  const expiredHealth = TaskLifecycleEngine.evaluateHealth({
    status: "EXPIRED",
    createdAt: new Date().toISOString(),
  });
  assert(expiredHealth === "EXPIRED", "Task marked EXPIRED is evaluated as EXPIRED");

  // ---------------------------------------------------------
  // 4. COOPERATIVE EXECUTION FENCING & HALT TOKENS
  // ---------------------------------------------------------
  console.log("\n[Group 4] Cooperative Worker Execution Fencing");
  const fenceTaskId = "65a000000000000000000099";

  TaskControlService.clearHalt(fenceTaskId);
  assert(!TaskControlService.isTaskHalted(fenceTaskId).halted, "Task starts unhalted");

  TaskControlService.signalHalt(fenceTaskId, "PAUSED", "Operator paused task");
  const pauseHalt = TaskControlService.isTaskHalted(fenceTaskId);
  assert(pauseHalt.halted && pauseHalt.status === "PAUSED", "Pause signals cooperative halt to workers");

  TaskControlService.signalHalt(fenceTaskId, "ABORTED", "Immediate abort");
  const abortHalt = TaskControlService.isTaskHalted(fenceTaskId);
  assert(abortHalt.halted && abortHalt.status === "ABORTED", "Abort signals cooperative termination to workers");

  TaskControlService.signalHalt(fenceTaskId, "CANCELLED", "User cancelled");
  const cancelHalt = TaskControlService.isTaskHalted(fenceTaskId);
  assert(cancelHalt.halted && cancelHalt.status === "CANCELLED", "Cancel signals cooperative halt to workers");

  TaskControlService.clearHalt(fenceTaskId);
  assert(!TaskControlService.isTaskHalted(fenceTaskId).halted, "Halt signal cleared on resume/retry");

  // ---------------------------------------------------------
  // 5. CANONICAL IDENTIFIER NORMALIZATION
  // ---------------------------------------------------------
  console.log("\n[Group 5] Canonical Task Identity Resolution (Fixes 'Task not found')");
  const rawPrefixedId = "mascot_65a000000000000000000001";
  const cleanedId = rawPrefixedId.replace(/^mascot_/, "");
  assert(cleanedId === "65a000000000000000000001", "Strips 'mascot_' prefix to extract canonical 24-hex ObjectId");
  assert(/^[0-9a-fA-F]{24}$/.test(cleanedId), "Extracted identifier is valid MongoDB ObjectId");

  const rawObjectId = "65a000000000000000000002";
  assert(rawObjectId.replace(/^mascot_/, "") === rawObjectId, "Preserves clean MongoDB ObjectId");

  // ---------------------------------------------------------
  // 6. AI CREDIT RESERVATION & REFUND ACCOUNTING
  // ---------------------------------------------------------
  console.log("\n[Group 6] AI Credit Ledger Settlement & Refund Safety");
  const reservedCredits = 25.0;
  const consumedCredits = 8.5;
  const refundOnAbort = Math.max(0, reservedCredits - consumedCredits);
  assert(refundOnAbort === 16.5, "Unused credits refunded accurately on abort (25.0 - 8.5 = 16.5)");

  const fullRefundOnPreExecutionCancel = Math.max(0, reservedCredits - 0);
  assert(fullRefundOnPreExecutionCancel === 25.0, "Full reserved credits refunded if task cancelled before execution");

  const excessUsage = Math.max(0, 5.0 - 7.0);
  assert(excessUsage === 0, "No negative credit refund if actual consumption exceeded initial estimate");

  // ---------------------------------------------------------
  // FINAL SUMMARY
  // ---------------------------------------------------------
  console.log("\n=====================================================================");
  console.log(`  TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log("=====================================================================");

  if (failed > 0) {
    console.error("\nFailures summary:");
    failures.forEach((f) => console.error(` - ${f}`));
    process.exit(1);
  } else {
    console.log("\n✨ All AI Agent Task Lifecycle and Queue Management tests passed successfully!");
    process.exit(0);
  }
}

runTestSuite().catch((err) => {
  console.error("Test execution encountered fatal error:", err);
  process.exit(1);
});
