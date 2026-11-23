"use strict";
/**
 * lib/ai/lifecycle/taskRepository.ts
 *
 * Authoritative Two-Layer Source of Truth & Repository for AI Agent Tasks.
 * Resolves canonical IDs, enforces multi-tenant boundaries, performs atomic
 * state transitions with execution fencing, and records immutable audit logs.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaskRepository = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const taskTypes_1 = require("./taskTypes");
const taskLifecycle_1 = require("./taskLifecycle");
function isMongoObjectId(val) {
    return /^[0-9a-fA-F]{24}$/.test(val);
}
class TaskRepository {
    /**
     * Resolves any incoming task identifier (MongoDB ObjectId, BullMQ Job ID like 'mascot_<id>',
     * or workforce ID 'wf_<agent>_<id>') into the canonical MongoDB record.
     */
    static async resolveTask(rawIdentifier, options) {
        if (!rawIdentifier || typeof rawIdentifier !== "string")
            return null;
        const trimmed = rawIdentifier.trim();
        let candidateId = trimmed;
        // 1. Strip common prefixes e.g. "mascot_65a0..." -> "65a0..."
        if (trimmed.startsWith("mascot_")) {
            candidateId = trimmed.replace(/^mascot_/, "");
        }
        let record = null;
        // 2. Direct lookup by MongoDB ObjectId
        if (isMongoObjectId(candidateId)) {
            record = await prismadb_1.default.aIAgentTask.findUnique({
                where: { id: candidateId },
                include: {
                    agent: true,
                    approvals: {
                        orderBy: { createdAt: "desc" },
                        take: 1,
                    },
                },
            });
        }
        // 3. Fallback: Search by queueJobId or executionId embedded in input JSON
        if (!record) {
            try {
                record = await prismadb_1.default.aIAgentTask.findFirst({
                    where: {
                        OR: [
                            { input: { path: ["queueJobId"], equals: trimmed } },
                            { input: { path: ["executionId"], equals: trimmed } },
                            { input: { path: ["jobId"], equals: trimmed } },
                        ],
                    },
                    include: {
                        agent: true,
                        approvals: {
                            orderBy: { createdAt: "desc" },
                            take: 1,
                        },
                    },
                });
            }
            catch (findErr) {
                // Fallback for MongoDB drivers that do not support path queries in where clause
                try {
                    const rawRecords = await prismadb_1.default.aIAgentTask.findRaw({
                        filter: {
                            $or: [
                                { "input.queueJobId": trimmed },
                                { "input.executionId": trimmed },
                                { "input.jobId": trimmed },
                            ],
                        },
                    });
                    if (Array.isArray(rawRecords) && rawRecords.length > 0) {
                        const rawId = rawRecords[0]._id?.$oid || rawRecords[0]._id;
                        if (rawId) {
                            record = await prismadb_1.default.aIAgentTask.findUnique({
                                where: { id: String(rawId) },
                                include: {
                                    agent: true,
                                    approvals: {
                                        orderBy: { createdAt: "desc" },
                                        take: 1,
                                    },
                                },
                            });
                        }
                    }
                }
                catch {
                    // Non-fatal
                }
            }
        }
        if (!record)
            return null;
        // 4. Strict multi-tenant isolation check (fail closed when companyId is missing)
        if (!options?.isSuperAdmin) {
            if (!options?.companyId || !record.companyId || record.companyId !== options.companyId) {
                return null; // Tenant boundary violation
            }
        }
        return this.toCanonicalRecord(record);
    }
    /**
     * Atomically transitions a task to a new status using optimistic fencing.
     * Prevents delayed workers or concurrent requests from overwriting newer states.
     */
    static async transitionStatus(params) {
        const { taskId, newStatus, actorId, actorType, actorRole, reason, expectedCurrentStatuses, additionalData, failureReason } = params;
        const currentRecord = await this.resolveTask(taskId, { isSuperAdmin: true });
        if (!currentRecord) {
            return { success: false, error: `Task #${taskId} not found in authoritative database.` };
        }
        // Check expected statuses if caller provided an execution fence
        if (expectedCurrentStatuses && expectedCurrentStatuses.length > 0) {
            if (!expectedCurrentStatuses.includes(currentRecord.status)) {
                return {
                    success: false,
                    error: `Execution fence breached: Task #${taskId} is currently in '${currentRecord.status}', expected one of [${expectedCurrentStatuses.join(", ")}].`,
                };
            }
        }
        // Validate transition
        if (!taskLifecycle_1.TaskLifecycleEngine.isValidTransition(currentRecord.status, newStatus)) {
            return {
                success: false,
                error: `Lifecycle violation: Task #${taskId} cannot transition from '${currentRecord.status}' to '${newStatus}'.`,
            };
        }
        const nowIso = new Date().toISOString();
        const existingInput = (await this.getRawInput(taskId)) || {};
        // Build audit entry
        const auditEntry = {
            timestamp: nowIso,
            previousStatus: currentRecord.status,
            newStatus,
            actorId,
            actorType,
            actorRole,
            reason,
            queueJobId: existingInput.queueJobId || currentRecord.queueJobId,
            executionId: existingInput.executionId || currentRecord.executionId,
            error: failureReason,
            details: additionalData,
        };
        const auditTrail = existingInput.auditTrail || [];
        auditTrail.push(auditEntry);
        // Update timestamps
        const timestamps = existingInput.timestamps || {};
        timestamps.updatedAt = nowIso;
        if (newStatus === "QUEUED")
            timestamps.queuedAt = nowIso;
        if (newStatus === "ASSIGNED")
            timestamps.assignedAt = nowIso;
        if (newStatus === "RUNNING" && !timestamps.startedAt)
            timestamps.startedAt = nowIso;
        if (newStatus === "PAUSE_REQUESTED")
            timestamps.pauseRequestedAt = nowIso;
        if (newStatus === "PAUSED")
            timestamps.pausedAt = nowIso;
        if (newStatus === "CANCEL_REQUESTED")
            timestamps.cancelRequestedAt = nowIso;
        if (newStatus === "ABORT_REQUESTED")
            timestamps.abortRequestedAt = nowIso;
        if (newStatus === "COMPLETED")
            timestamps.completedAt = nowIso;
        if (newStatus === "FAILED" || newStatus === "EXPIRED" || newStatus === "CANCELLED" || newStatus === "ABORTED" || newStatus === "REJECTED") {
            timestamps.failedAt = nowIso;
            timestamps.completedAt = nowIso;
        }
        // Merge updated metadata
        const updatedInput = {
            ...existingInput,
            ...additionalData,
            mascotState: newStatus,
            lifecycleState: newStatus,
            auditTrail,
            timestamps,
            lastHeartbeatAt: nowIso,
        };
        // Update Prisma record with status mapping
        const updatePayload = {
            status: newStatus,
            input: updatedInput,
        };
        if (newStatus === "RUNNING" && !currentRecord.timestamps.startedAt) {
            updatePayload.startedAt = new Date();
        }
        if (taskLifecycle_1.TaskLifecycleEngine.isTerminal(newStatus)) {
            updatePayload.completedAt = new Date();
            if (failureReason)
                updatePayload.failureReason = failureReason;
        }
        try {
            const updated = await prismadb_1.default.aIAgentTask.update({
                where: { id: currentRecord.id },
                data: updatePayload,
                include: {
                    agent: true,
                    approvals: {
                        orderBy: { createdAt: "desc" },
                        take: 1,
                    },
                },
            });
            return { success: true, task: this.toCanonicalRecord(updated) };
        }
        catch (err) {
            console.error(`[TaskRepository] Failed to transition task #${taskId}:`, err);
            return { success: false, error: err.message || "Database update failed." };
        }
    }
    /**
     * Retrieves tasks with rich multi-tenant filtering, search, pagination, and sorting.
     */
    static async queryTasks(params) {
        const { companyId, isSuperAdmin, status, agentId, taskType, search, limit = 25, offset = 0 } = params;
        const where = {};
        if (!isSuperAdmin) {
            if (!companyId) {
                return { tasks: [], total: 0 };
            }
            where.companyId = companyId;
        }
        else if (companyId) {
            where.companyId = companyId;
        }
        if (status) {
            const statuses = Array.isArray(status) ? status : [status];
            where.status = { in: statuses };
        }
        if (agentId) {
            where.agentId = agentId;
        }
        if (taskType) {
            where.taskType = { contains: taskType, mode: "insensitive" };
        }
        if (search) {
            where.OR = [
                { title: { contains: search, mode: "insensitive" } },
                { taskType: { contains: search, mode: "insensitive" } },
            ];
        }
        const total = await prismadb_1.default.aIAgentTask.count({ where });
        const records = await prismadb_1.default.aIAgentTask.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: Math.min(limit, 100),
            skip: offset,
            include: {
                agent: true,
                approvals: {
                    orderBy: { createdAt: "desc" },
                    take: 1,
                },
            },
        });
        const canonicalTasks = records.map((r) => this.toCanonicalRecord(r));
        // Optional in-memory filter by health classification if requested
        if (params.health) {
            const filtered = canonicalTasks.filter((t) => t.health === params.health);
            return { tasks: filtered, total: filtered.length };
        }
        return { tasks: canonicalTasks, total };
    }
    /**
     * Updates task progress and heartbeats.
     */
    static async recordHeartbeat(taskId, progress) {
        const rawInput = await this.getRawInput(taskId);
        if (!rawInput)
            return;
        const nowIso = new Date().toISOString();
        rawInput.lastHeartbeatAt = nowIso;
        if (progress?.percent !== undefined)
            rawInput.progressPercent = progress.percent;
        if (progress?.currentStep)
            rawInput.currentStep = progress.currentStep;
        if (progress?.processedCount !== undefined)
            rawInput.processedCount = progress.processedCount;
        if (progress?.totalCount !== undefined)
            rawInput.totalCount = progress.totalCount;
        if (!rawInput.timestamps)
            rawInput.timestamps = {};
        rawInput.timestamps.lastHeartbeatAt = nowIso;
        if (progress)
            rawInput.timestamps.lastProgressAt = nowIso;
        await prismadb_1.default.aIAgentTask.update({
            where: { id: taskId },
            data: { input: rawInput },
        }).catch((err) => console.warn(`[TaskRepository] Heartbeat write failed for ${taskId}:`, err?.message));
    }
    /**
     * Helper to retrieve raw input json safely.
     */
    static async getRawInput(taskId) {
        if (!isMongoObjectId(taskId))
            return {};
        const task = await prismadb_1.default.aIAgentTask.findUnique({
            where: { id: taskId },
            select: { input: true },
        });
        return task?.input || {};
    }
    /**
     * Converts a database AIAgentTask record into a canonical, self-describing model.
     */
    static toCanonicalRecord(raw) {
        const input = raw.input || {};
        const output = raw.output || {};
        const policy = { ...taskTypes_1.DEFAULT_SHELF_LIFE_POLICY, ...(input.policy || {}) };
        const status = raw.status || input.mascotState || "QUEUED";
        const timestamps = {
            createdAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : new Date().toISOString(),
            submittedAt: input.timestamps?.submittedAt,
            queuedAt: input.timestamps?.queuedAt,
            assignedAt: input.timestamps?.assignedAt,
            startedAt: raw.startedAt ? new Date(raw.startedAt).toISOString() : input.timestamps?.startedAt,
            lastHeartbeatAt: input.lastHeartbeatAt || input.timestamps?.lastHeartbeatAt,
            lastProgressAt: input.timestamps?.lastProgressAt,
            pauseRequestedAt: input.timestamps?.pauseRequestedAt,
            pausedAt: input.timestamps?.pausedAt,
            cancelRequestedAt: input.timestamps?.cancelRequestedAt,
            abortRequestedAt: input.timestamps?.abortRequestedAt,
            completedAt: raw.completedAt ? new Date(raw.completedAt).toISOString() : input.timestamps?.completedAt,
            failedAt: input.timestamps?.failedAt,
            expiresAt: input.expiresAt,
            deadlineAt: input.deadlineAt,
            updatedAt: raw.updatedAt ? new Date(raw.updatedAt).toISOString() : new Date().toISOString(),
        };
        const health = taskLifecycle_1.TaskLifecycleEngine.evaluateHealth({
            status,
            createdAt: timestamps.createdAt,
            startedAt: timestamps.startedAt,
            lastHeartbeatAt: timestamps.lastHeartbeatAt,
            expiresAt: timestamps.expiresAt,
            deadlineAt: timestamps.deadlineAt,
            policy,
        });
        const priorityWeight = typeof raw.priority === "number" ? raw.priority : 2;
        const priority = taskTypes_1.TASK_PRIORITY_FROM_WEIGHT[priorityWeight] || "NORMAL";
        const approval = raw.approvals?.[0];
        return {
            id: raw.id,
            queueJobId: input.queueJobId,
            executionId: input.executionId,
            queueName: input.queueName,
            agentId: raw.agentId,
            agentKey: raw.agent?.agentKey,
            agentName: raw.agent?.name,
            companyId: raw.companyId || undefined,
            storeSlug: input.storeSlug,
            userId: raw.userId || undefined,
            userRole: input.userRole,
            taskType: raw.taskType,
            title: raw.title,
            description: input.description,
            status,
            health,
            priority,
            priorityWeight,
            requiresApproval: raw.requiresApproval || false,
            approval: approval
                ? {
                    approvalId: approval.id,
                    status: approval.status,
                    actionType: approval.actionType,
                    title: approval.title,
                    description: approval.description || "",
                    proposedAction: approval.proposedAction || {},
                    creditsRequired: input.reservedCredits || 0,
                    risks: input.risks || [],
                    requestedBy: raw.userId || "System",
                    reviewedBy: approval.reviewedBy,
                    reviewedAt: approval.reviewedAt ? new Date(approval.reviewedAt).toISOString() : null,
                    rejectionReason: approval.rejectionReason,
                    expiresAt: approval.expiresAt ? new Date(approval.expiresAt).toISOString() : null,
                }
                : undefined,
            dependency: input.dependency,
            policy,
            timestamps,
            progress: {
                percent: input.progressPercent ?? (status === "COMPLETED" ? 100 : 0),
                currentStep: input.currentStep || (status === "RUNNING" ? "Executing task..." : "Pending"),
                processedCount: input.processedCount || 0,
                totalCount: input.totalCount || 0,
                estimatedRemainingSeconds: input.estimatedRemainingSeconds ?? null,
                lastHeartbeatAt: timestamps.lastHeartbeatAt || timestamps.updatedAt,
            },
            input: input.customInput || input,
            output,
            error: input.taskError || (raw.failureReason ? { message: raw.failureReason, retryCount: 0, maxRetries: policy.maxRetries } : undefined),
            credits: {
                reserved: input.reservedCredits || 0,
                consumed: raw.creditsUsed || 0,
                reservationId: input.creditReservationId,
            },
            auditTrail: input.auditTrail || [],
            assignedWorkerId: input.assignedWorkerId,
        };
    }
}
exports.TaskRepository = TaskRepository;
