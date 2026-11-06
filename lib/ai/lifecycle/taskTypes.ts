/**
 * lib/ai/lifecycle/taskTypes.ts
 *
 * Canonical definitions for AI Agent Task Lifecycle, Priorities, Health Classifications,
 * Timestamps, Shelf-Life Policies, and Audit Trails across SalesmanPro, Ghuba,
 * Admin Web Studio, and WhatsApp AI.
 */

export type TaskState =
  // Initial states
  | "DRAFT"
  | "PENDING"
  | "SCHEDULED"
  | "QUEUED"
  | "ASSIGNED"
  // Execution states
  | "RUNNING"
  | "PAUSE_REQUESTED"
  | "PAUSED"
  | "WAITING_APPROVAL"
  | "WAITING_DEPENDENCY"
  | "RETRYING"
  | "CANCEL_REQUESTED"
  | "ABORT_REQUESTED"
  // Terminal states
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED"
  | "ABORTED"
  | "EXPIRED"
  | "REJECTED";

export type TaskPriority = "CRITICAL" | "HIGH" | "NORMAL" | "LOW";

export const TASK_PRIORITY_WEIGHTS: Record<TaskPriority, number> = {
  CRITICAL: 4,
  HIGH: 3,
  NORMAL: 2,
  LOW: 1,
};

export const TASK_PRIORITY_FROM_WEIGHT: Record<number, TaskPriority> = {
  4: "CRITICAL",
  3: "HIGH",
  2: "NORMAL",
  1: "LOW",
};

/**
 * Health classification providing instant operational diagnosis.
 */
export type TaskHealth = "HEALTHY" | "WAITING" | "STALE" | "ORPHANED" | "EXPIRED";

/**
 * Standard UTC timestamps separating task lifetime from execution lifetime.
 */
export interface TaskLifecycleTimestamps {
  createdAt: string;
  submittedAt?: string;
  queuedAt?: string;
  assignedAt?: string;
  startedAt?: string;
  lastHeartbeatAt?: string;
  lastProgressAt?: string;
  pauseRequestedAt?: string;
  pausedAt?: string;
  cancelRequestedAt?: string;
  abortRequestedAt?: string;
  completedAt?: string;
  failedAt?: string;
  expiresAt?: string;
  deadlineAt?: string;
  updatedAt: string;
}

/**
 * Configurable shelf-life and execution limits.
 */
export interface TaskShelfLifePolicy {
  pendingMaxMinutes: number;         // Max time an unprocessed PENDING task can sit (default: 24h = 1440m)
  queuedMaxMinutes: number;          // Max time in QUEUED without execution (default: 12h = 720m)
  assignedHeartbeatMinutes: number;  // Max time in ASSIGNED without worker activity (default: 30m)
  runningTimeoutMinutes: number;     // Task-specific execution timeout (default: 15m)
  waitingApprovalMaxMinutes: number; // Max wait for human approval (default: 72h = 4320m)
  waitingDependencyMaxMinutes: number; // Max wait for dependent tasks (default: 72h = 4320m)
  pausedMaxDays: number;             // Max duration in PAUSED before auto-expiring (default: 7d)
  maxRetries: number;                // Max retry limit (default: 3)
}

export const DEFAULT_SHELF_LIFE_POLICY: TaskShelfLifePolicy = {
  pendingMaxMinutes: 24 * 60,         // 24 hours
  queuedMaxMinutes: 12 * 60,          // 12 hours
  assignedHeartbeatMinutes: 30,       // 30 minutes
  runningTimeoutMinutes: 15,          // 15 minutes execution budget
  waitingApprovalMaxMinutes: 72 * 60, // 72 hours
  waitingDependencyMaxMinutes: 72 * 60,// 72 hours
  pausedMaxDays: 7,                   // 7 days
  maxRetries: 3,
};

export type TaskActorType = "USER" | "ADMIN" | "AGENT" | "SCHEDULER" | "WORKER" | "SYSTEM";

export interface TaskAuditEntry {
  id?: string;
  timestamp: string;
  previousStatus?: TaskState;
  newStatus: TaskState;
  actorId?: string;
  actorType: TaskActorType;
  actorRole?: string;
  reason?: string;
  executionId?: string;
  workerId?: string;
  queueJobId?: string;
  error?: string;
  details?: Record<string, any>;
}

export interface TaskDependencyInfo {
  parentTaskId?: string;
  childTaskIds?: string[];
  requiredPrecedingTaskIds?: string[];
  waitingReason?: string;
  dependencyDeadlineAt?: string;
}

export interface TaskApprovalInfo {
  approvalId: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED";
  actionType: string;
  title: string;
  description: string;
  proposedAction: Record<string, any>;
  affectedRecords?: string[] | number;
  creditsRequired: number;
  risks: string[];
  requestedBy: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  expiresAt?: string | null;
}

export interface CanonicalTaskRecord {
  id: string;                         // Canonical MongoDB task identity
  queueJobId?: string;                // BullMQ job identity (if queued)
  executionId?: string;               // Current execution attempt ID
  queueName?: string;                 // Queue responsible for execution
  agentId: string;
  agentKey?: string;
  agentName?: string;
  companyId?: string;
  storeSlug?: string;
  storeName?: string;
  userId?: string;
  userRole?: string;
  taskType: string;
  title: string;
  description?: string;
  status: TaskState;
  health: TaskHealth;
  priority: TaskPriority;
  priorityWeight: number;
  requiresApproval: boolean;
  approval?: TaskApprovalInfo;
  dependency?: TaskDependencyInfo;
  policy: TaskShelfLifePolicy;
  timestamps: TaskLifecycleTimestamps;
  progress: {
    percent: number;
    currentStep: string;
    processedCount: number;
    totalCount: number;
    estimatedRemainingSeconds?: number | null;
    lastHeartbeatAt: string;
  };
  input: Record<string, any>;
  output?: Record<string, any>;
  error?: {
    code?: string;
    message: string;
    retryCount: number;
    maxRetries: number;
    nextRetryAt?: string;
  };
  credits: {
    reserved: number;
    consumed: number;
    reservationId?: string;
  };
  auditTrail: TaskAuditEntry[];
  assignedWorkerId?: string;
}

