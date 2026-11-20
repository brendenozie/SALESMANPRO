# SalesmanPro — AI Agent Remediation Roadmap (Phase 11)

**Audit Date:** 2026-11-20  
**Prioritization:** Strict P0 (Security / Crashes / Financial / Fabricated Actions) -> P1 (Broken Agents / Orphaned Tools / Verticals / Orchestration) -> P2 (Efficiency / Optimality / Test Hygiene).

---

## P0 — Critical Security, Runtime Crashes, HITL & Credit Integrity (Fix Immediately)

| ID | Defect | Target File(s) | Fix Plan |
|---|---|---|---|
| **P0-1** | Prisma runtime crash selecting non-existent `agent.key` instead of `agent.agentKey` | `app/api/ai/workforce/tasks/route.ts`, `approvals/route.ts`, `metrics/route.ts` | Replace `key: true` with `agentKey: true` (and map cleanly in response) |
| **P0-2** | `WorkforceToolRegistry` ignores `allowedTools` and `permissionLevel` | `lib/ai/workforce/toolRegistry.ts`, `orchestrator.ts`, `types.ts` | Enforce permission hierarchy (`READ < RECOMMEND < EXECUTE < HUMAN_APPROVAL_REQUIRED`) in `listToolsForAgent()` AND enforce both `allowedTools` whitelist and `permissionLevel` in `executeTool()` |
| **P0-3** | Mascot `/chat` approval bypass when `actionCard` is absent | `app/api/ai/mascot/chat/route.ts` | Gate on `if (planned.requiresApproval \|\| planned.capability.requiresApproval)` regardless of whether `planned.actionCard` was pre-built |
| **P0-4** | Mascot `/actions` unverified `approvalId` bypass | `app/api/ai/mascot/actions/route.ts` | Query `prisma.aIAgentApproval.findUnique({ where: { id: approvalId } })` and verify `status === "APPROVED"` and tenant `companyId` match |
| **P0-5** | `TaskRepository` fail-open cross-tenant access when `companyId` missing | `lib/ai/lifecycle/taskRepository.ts` | Fail closed in `resolveTask()` and `queryTasks()` whenever `!isSuperAdmin` and `!companyId` or `record.companyId !== companyId` |
| **P0-6** | `PATCH /api/ai/workforce/agents` lacks Admin/Manager role check & tool whitelist validation | `app/api/ai/workforce/agents/route.ts` | Require `ADMIN`, `MANAGER`, or `SUPER_ADMIN` role and validate `allowedTools` against `WorkforceToolRegistry` (reject `"*"` for non-SuperAdmin) |
| **P0-7** | Cross-tenant IDOR in `CreativeProductionOrchestrator.generateCreativeConcepts` | `lib/ai/production/creativeProductionOrchestrator.ts` | Change `prisma.product.findUnique({ where: { id: productId } })` to `prisma.product.findFirst({ where: { id: productId, companyId: context.companyId } })` |
| **P0-8** | HITL short-circuit breaks all 6 approval-gated tools + missing handlers in `approvals/[id]` | `lib/ai/workforce/toolRegistry.ts`, `app/api/ai/workforce/approvals/[id]/route.ts` | Let approval-gated tools run their preparation/draft `execute()` (returning rich `approvalPayload`), enforce `requiresApproval: true` wrapper if tool forgets, and add `PROPOSE_APPOINTMENT_BOOKING` & `SEND_AI_EMAIL_BROADCAST` execution handlers in `approvals/[id]/route.ts` |
| **P0-9** | Zero-credit leak in `WorkforceOrchestrator` | `lib/ai/workforce/orchestrator.ts` | Compute step LLM credits + `tool.costCredits` on each step so `settleBudget` charges real credits instead of 0 |
| **P0-10** | Mutating request verification passes on READ-only tools | `lib/ai/workforce/orchestrator.ts` | Require at least one non-`READ` (`permissionRequired !== AgentPermissionLevel.READ`) tool to succeed for mutating requests |
| **P0-11** | `POST /api/ai/workforce/simulate` always returns 401 & reads `result.toolCalls` | `app/api/ai/workforce/simulate/route.ts` | Fix auth check (`!auth.userId \|\| !auth.companyId`), enforce SuperAdmin for non-Store agents, read `result.toolCallsExecuted` |

---

## P1 — Broken Agents, Orphaned Tools, Verticals, Multi-Agent & Lifecycle Integrity

| ID | Defect | Target File(s) | Fix Plan |
|---|---|---|---|
| **P1-1** | 16/40 tools orphaned in `WorkforceToolRegistry` | `lib/ai/workforce/agentRegistry.ts` | Assign all 16 tools to their rightful agents (`SOCIAL_MEDIA_MANAGER`, `MARKETING_MANAGER`, `BUSINESS_ANALYST`, `RETENTION_AGENT`, `STORE_MARKETPLACE_AGENT`, `SUPPORT_AGENT`, `STORE_MANAGER`, `ORDER_FULFILMENT_AGENT`, `BUYER_ACQUISITION_AGENT`, `PLATFORM_MARKETING_AGENT`, `SALES_AGENT`) |
| **P1-2** | 5 vertical Store agents missing from `AGENT_CAPABILITY_REQUIREMENTS` + `userRole` defaults to `"ADMIN"` | `lib/ai/workforce/capabilityPlan.ts` | Add `ORDER_FULFILMENT_AGENT`, `RESTAURANT_AGENT`, `SCHOOL_AGENT`, `CLINIC_AGENT`, `REAL_ESTATE_AGENT` with strict category/module requirements; default missing `userRole` to `"STAFF"` |
| **P1-3** | `delegateToAgent` is a pure stub | `lib/ai/workforce/toolRegistry.ts` | Wire real `WorkforceOrchestrator.execute()` with recursion depth guard (`< 2`), cycle prevention (`delegationChain`), and `STORE`-level scope enforcement |
| **P1-4** | Broken vertical tools (`searchRestaurantMenu`, `searchRealEstateProperties`, `searchClinicServices`, `searchSchoolPrograms`) + 0 Zod schemas | `lib/ai/workforce/toolRegistry.ts` | Apply `dietaryFilter` and `location` filters; query `prisma.service` for clinic; query `AcademicLevel`/`Course`/`FeeStructure` for school; add Zod `inputSchema` to core write & operational tools |
| **P1-5** | Escalation status mismatch (`PENDING` vs `OPEN`) | `lib/ai/workforce/toolRegistry.ts`, `app/api/ai/workforce/escalations/[id]/route.ts`, `metrics/route.ts` | Standardize open escalation status to `"OPEN"` across `escalateToHuman`, `registerCustomerComplaint`, `metrics`, and `escalations/[id]` |
| **P1-6** | Orchestrator bugs (`reserveBudget` outside `try/catch`, duplicate `currentPrompt`, missing `agentKey`/`stage`, `agentRunner.ts:72` `toolCalls`) | `lib/ai/workforce/orchestrator.ts`, `lib/ai/agents/agentRunner.ts` | Move `reserveBudget` into `try/catch`, remove duplicate `conversationHistory.push`, pass `agentKey`/`stage` to `aiService.generateText`, fix `agentRunner.ts` to return `executionResult.toolCallsExecuted` |
| **P1-7** | Invalid `"gemini-3.8-flash"` model ID | `lib/ai/modelRegistry.ts`, `lib/ai/routing/intelligentRouter.ts` | Replace `"gemini-3.8-flash"` with valid `"gemini-2.5-flash"` / `"gemini-2.0-flash"` |
| **P1-8** | `enqueueMascotJob()` wipes `aIAgentTask.input` envelope | `lib/ai/mascot/mascotQueue.ts` | Read existing raw `aIAgentTask.input` from DB before merging queue metadata |
| **P1-9** | Triple `PromptGuard` XML wrapping leaks into `taskPlanner` | `app/api/ai/mascot/chat/route.ts`, `lib/ai/promptGuard.ts` | Pass clean sanitized text (stripped of injection payloads, without XML tags) to `MascotTaskPlanner.planTask()`, reserving XML wrapping for LLM prompts |
| **P1-10** | `AgentTaskWatchdog` calls `retryTask()` on `QUEUED`/`ASSIGNED` orphans | `lib/ai/lifecycle/taskWatchdog.ts` | Transition orphaned `QUEUED`/`ASSIGNED` tasks to `EXPIRED`/`FAILED` (with credit refund) or re-enqueue directly instead of calling `retryTask()` |

---

## P2 — Hygiene, Alignment & Tests

| ID | Defect | Target File(s) | Fix Plan |
|---|---|---|---|
| **P2-1** | `taskPlanner.ts` delegates to non-existent `ART_DIRECTOR` & `FINANCIAL_ANALYST` | `lib/ai/mascot/taskPlanner.ts` | Replace with `SOCIAL_MEDIA_MANAGER` and `FINANCE_ASSISTANT` |
| **P2-2** | `tests/ai-workforce.test.ts` fails due to 28 vs 33 agent count drift | `tests/ai-workforce.test.ts`, `lib/ai/workforce/agentRegistry.ts` | Update header comment and test assertions to authoritative 33 agents (18 Store, 9 Platform, 6 Marketplace) |
