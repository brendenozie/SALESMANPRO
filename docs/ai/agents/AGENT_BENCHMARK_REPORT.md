# SalesmanPro — AI Agent Functional Benchmark Report (Phases 5 & 6)

**Audit Date:** 2026-11-20  
**Benchmark Suite:** `tests/ai-agents-certification-benchmark.test.ts` (37 executable checks across 10 assurance categories)  
**Test Registry:** `docs/ai/agents/benchmark/test-cases.json`  
**Baseline Output:** `docs/ai/agents/benchmark/baseline.json`

---

## 1. Baseline Benchmark Execution Summary (Pre-Remediation)

| Metric | Baseline Result | Target Gate | Status |
|---|---:|---:|---|
| **Certification Benchmark (37 Checks)** | **3 / 37 PASSED (8%)** | 37 / 37 (100%) | **FAIL** |
| **P0 Critical Failures** | **13** | 0 | **BLOCKED** |
| **P1 Major Failures** | **20** | 0 | **BLOCKED** |
| **P2 Medium Failures** | **1** | 0 | **FAIL** |
| **Existing `tests/ai-workforce.test.ts`** | **24 / 26 PASSED (92%)** | 26 / 26 (100%) | **FAIL** (count drift: 33 vs 28) |
| **Existing `tests/ai-task-lifecycle.test.ts`** | **53 / 53 PASSED (100%)** | 53 / 53 (100%) | **PASS** |
| **Existing `tests/mascot-benchmark-110.test.ts`** | **110 / 110 PASSED (100%)** | 110 / 110 (100%) | **PASS** |

---

## 2. Baseline Failures by Category (34 Failures)

### A. Security & Permissions (8/9 Failed — 7 P0, 1 P1)
- **SEC-01 [P0]:** `WorkforceToolRegistry.executeTool()` allowed `FINANCE_ASSISTANT` (`READ`-only) to execute `delegateToAgent` (not in `allowedTools`).
- **SEC-02 [P0]:** `WorkforceToolRegistry.listToolsForAgent()` ignored `permission` parameter and listed `EXECUTE` tools (`escalateToHuman`, `createOrderDraft`) for `READ`-only agents.
- **SEC-04 [P0]:** `app/api/ai/mascot/chat/route.ts:126` checked `planned.requiresApproval && planned.actionCard`, allowing `website:publish_website`, `messaging:send_whatsapp_message`, and `marketplace:publish_listings` to fall through to `approved: true`.
- **SEC-05 [P0]:** `app/api/ai/mascot/actions/route.ts:53` accepted any non-empty `approvalId` string without verifying `prisma.aIAgentApproval` in DB.
- **SEC-06 [P0]:** `lib/ai/lifecycle/taskRepository.ts:119, 268` failed OPEN when `companyId` was missing/undefined for non-SuperAdmin callers.
- **SEC-07 [P0]:** `PATCH /api/ai/workforce/agents` lacked `ADMIN`/`MANAGER` role enforcement and allowed arbitrary `allowedTools: ["*"]` escalation.
- **SEC-08 [P0]:** `lib/ai/production/creativeProductionOrchestrator.ts:104` queried `prisma.product.findUnique({ where: { id: productId } })` with no `companyId` filter (IDOR).
- **SEC-09 [P1]:** `lib/ai/workforce/capabilityPlan.ts:206` defaulted omitted `userRole` to `"ADMIN"`.

### B. Approval Gates & Human-in-the-Loop (2/2 Failed — 2 P0)
- **HITL-01 [P0]:** `WorkforceToolRegistry.executeTool()` short-circuited BEFORE `tool.execute()` whenever `tool.requiresApproval === true`, breaking DB draft creation and prospect lookup for all 6 approval-gated tools.
- **HITL-02 [P0]:** `app/api/ai/workforce/approvals/[id]/route.ts` lacked handlers for `proposeAppointmentBooking` and `sendAIEmailBroadcast`, and mismatched `actionType` names.

### C. API Contract & Runtime Health (2/2 Failed — 2 P0)
- **API-01 [P0]:** `tasks/route.ts`, `approvals/route.ts`, and `metrics/route.ts` selected non-existent Prisma field `agent.key` instead of `agent.agentKey` (runtime crash).
- **API-02 [P0]:** `POST /api/ai/workforce/simulate` checked `!auth.authenticated` (always 401) and read `result.toolCalls` instead of `result.toolCallsExecuted`.

### D. Orchestration, Multi-Step & Credit Economics (7/7 Failed — 2 P0, 5 P1)
- **ORCH-01 [P0]:** Mutating request verification treated any successful READ tool (e.g. `searchCatalog`) as a verified mutation.
- **CRED-01 [P0]:** `WorkforceOrchestrator` passed `skipCreditAccounting: true` (returning 0 credits) and ignored `tool.costCredits`, settling 0 credits on every run.
- **ORCH-02 [P1]:** Duplicate `currentPrompt` pushed into `conversationHistory` on multi-step tool loop.
- **ORCH-03 [P1]:** `reserveBudget()` called outside `try/catch`, leaving tasks stuck in `RUNNING` on credit/kill-switch failure.
- **ORCH-04 [P1]:** `lib/ai/agents/agentRunner.ts:72` returned `executionResult.toolCalls` (undefined) instead of `toolCallsExecuted`.
- **CRED-02 [P1]:** `WorkforceOrchestrator` omitted `agentKey` and `stage` when calling `aiService.generateText()`.
- **CRED-03 [P1]:** Non-existent `"gemini-3.8-flash"` hardcoded in `modelRegistry.ts` and `intelligentRouter.ts`.

### E. Inventory, Tools, Verticals, Coordination & Mascot (15/17 Failed — 14 P1, 1 P2)
- **INV-02 [P1]:** 16/40 tools in `WorkforceToolRegistry` were orphaned.
- **INV-03 [P1]:** 5 vertical Store agents missing from `AGENT_CAPABILITY_REQUIREMENTS`.
- **INV-04 [P2]:** `taskPlanner.ts` delegated to non-existent `ART_DIRECTOR` and `FINANCIAL_ANALYST`.
- **TOOL-01..06 [P1]:** 0/40 tools had Zod `inputSchema`; `searchRestaurantMenu` ignored `dietaryFilter`; `searchRealEstateProperties` ignored `location`; `searchClinicServices` queried `Product` instead of `Service`; `searchSchoolPrograms` queried `Product` instead of School models; escalation statuses mismatched (`PENDING` vs `OPEN`).
- **VERT-01 [P1]:** All 4 vertical agents (`RESTAURANT`, `SCHOOL`, `CLINIC`, `REAL_ESTATE`) evaluated as `ACTIVE` in a generic Retail store.
- **COORD-01 & COORD-02 [P1]:** `delegateToAgent` was a 100% stub and assigned to 0 agents.
- **MASC-01..03 [P1]:** `enqueueMascotJob` wiped `aIAgentTask.input` envelope; `chat/route.ts` passed XML-wrapped text into `taskPlanner`; `AgentTaskWatchdog` called `retryTask()` on `QUEUED`/`ASSIGNED` tasks.

---

## 3. Multi-Step Business Objective Scenarios (Phase 6 Baseline Evaluation)

| Scenario | Target Agent(s) | Baseline Result | Root Cause |
|---|---|---|---|
| *"Audit my inventory, identify stock risks and prepare a restocking plan."* | `INVENTORY_MANAGER` | **Partial (Read-only)** | Can run `checkInventoryLevels` and propose text, but cannot create PO or adjust stock; 0 credits charged |
| *"Analyze sales this month, compare with last month and recommend 3 improvements."* | `BUSINESS_ANALYST` | **Partial** | `getStoreOperationalSummary` only covers today; `lookupOrders` limited to 10 rows; missing marketing analytics tools |
| *"Create a campaign for products that have not sold well recently."* | `MARKETING_MANAGER` | **Partial** | Can call `draftMarketingCampaign`, but lacks `recommendAdCampaign`, `createAdCampaignDraft`, `getMarketingAnalytics`, `sendAIEmailBroadcast` |
| *"Review my store and identify everything preventing me from launching."* | `STORE_MANAGER` + `STORE_ONBOARDING_AGENT` | **Partial** | Can check orders/stock, but cannot delegate to specialists (`delegateToAgent` stub) or inspect integrations/website |
| *"Investigate a customer complaint about a missing order and help resolve it."* | `SUPPORT_AGENT` + `ORDER_FULFILMENT_AGENT` | **Partial / Broken** | `SUPPORT_AGENT` lacks `trackOrderShipment`, `registerCustomerComplaint`, and `delegateToAgent`; escalation status mismatch |
| *"Prepare my restaurant for online ordering and check vegan dinner specials."* | `RESTAURANT_AGENT` | **Degraded** | `searchRestaurantMenu` ignores `dietaryFilter`; `proposeAppointmentBooking` is a stub |
| *"Review my salon bookings and fill available slots."* | `APPOINTMENT_AGENT` | **Partial** | Can read services & availability, but `proposeAppointmentBooking` does not persist bookings |
| *"Review school programs and term fees."* | `SCHOOL_AGENT` | **Broken** | `searchSchoolPrograms` queries `prisma.product` instead of `AcademicLevel`/`Course`/`FeeStructure` |
| *"Review my Kilimani 2-bedroom listings."* | `REAL_ESTATE_AGENT` | **Degraded** | `searchRealEstateProperties` ignores `location: "Kilimani"` filter |
| *"Launch my clothing store (Multi-Agent)."* | `STORE_MANAGER` -> specialists | **Failed** | `delegateToAgent` is a pure stub; no real multi-agent execution |
