# SalesmanPro — AI Agent Optimality & Infrastructure Audit (Phase 8)

**Audit Date:** 2026-11-20  
**Target Architecture Reference:** `Business Objective -> Intent & Context -> Agent Selection -> Capability Registry -> Planning & Dependencies -> Permission & Policy Validation -> Execution Engine -> Tool/API Operations -> Result Verification -> Completion Report / Recovery & Replanning -> Memory & Audit Trail`

---

## 1. Comparison Against Target Optimal Agent Architecture

| Architectural Layer | What Already Exists | What Is Missing / Defective (Baseline) | Recommended Action |
|---|---|---|---|
| **Intent & Context** | `MascotContextResolver` (session, role, vertical, modules) + `WorkforceCapabilityPlanService` | 5 vertical agents missing from `capabilityPlan.ts`; omitted `userRole` defaults to `"ADMIN"`; `PromptGuard` triple-wraps input | **Fix in place** (add 5 vertical reqs, default role to `"STAFF"`, sanitize without XML wrapping before planner) |
| **Agent Selection & Capability Registry** | `WorkforceAgentRegistry` (33 agents), `MASCOT_CAPABILITY_REGISTRY` (55 capabilities), `PLATFORM_AGENTS` (11 routing profiles) | 4 disconnected registries; 16/40 workforce tools orphaned; 4 Marketplace agents share only 1 tool (`detectSupplyGaps`) | **Wire all 16 orphaned tools** to appropriate agents; consolidate overlapping Marketplace/Platform roles over time |
| **Planning & Dependencies** | `WorkforceOrchestrator` ReAct loop (4–6 steps); `MascotTaskPlanner` (regex cascade) | No upfront DAG planner in Workforce; `MascotTaskOrchestrator` `dependsOn` metadata is never evaluated; duplicate user prompt on multi-step loop | **Fix multi-step loop** (eliminate duplicate prompt, enforce mutating-tool verification) |
| **Permission & Policy Validation** | `PromptDefense`, `PromptGuard`, `AIAgentApproval`, `WorkforceToolRegistry` | `executeTool` ignores `allowedTools` & `permissionLevel`; `listToolsForAgent` ignores `permission`; Mascot `/chat` & `/actions` have approval bypasses; `TaskRepository` fails open | **P0 Immediate Remediation** — enforce whitelist, permission hierarchy, DB-backed approval verification, fail-closed tenant checks |
| **Execution Engine & Tool Operations** | `WorkforceOrchestrator`, `WorkforceToolRegistry` (40 tools), `MascotActionEngine` (56 handlers), BullMQ workers | HITL short-circuit breaks all 6 approval tools; 0/40 tools have Zod `inputSchema`; 4 vertical tools have broken filters/wrong models; `enqueueMascotJob` wipes task input envelope | **P0/P1 Remediation** — let approval tools prepare rich payload before gating; add Zod schemas; fix vertical tools & queue merge |
| **Model Routing & Credit Economics** | `IntelligentRouter` + `ProviderPricingCalculator` + `AICreditLedger` | `WorkforceOrchestrator` passes `skipCreditAccounting: true` -> **0 credits charged**; omits `agentKey`/`stage`; `"gemini-3.8-flash"` invalid model ID causes fallback errors | **P0/P1 Remediation** — compute LLM + tool credit costs, pass `agentKey`/`stage`, replace invalid `gemini-3.8-flash` with `gemini-2.0-flash` / `gemini-2.5-flash` |
| **Result Verification & Recovery** | `TaskLifecycleEngine` (20-state FSM), `AgentTaskWatchdog`, cooperative halt fencing | Mutating verification passes on READ-only tools; `reserveBudget` outside `try/catch` leaves stuck `RUNNING` tasks; `AgentTaskWatchdog` calls invalid `retryTask()` on `QUEUED` orphans | **P0/P1 Remediation** — enforce non-READ tool verification, move `reserveBudget` inside `try/catch`, fix watchdog orphan recovery |
| **Memory & Audit Trail** | `WorkforceMemoryManager` (`AIAgentMemory`), `MascotConversationMemory`, `AIAgentExecution`, `AIAuditLog` | `WorkforceOrchestrator` reads memory but **never writes** task learnings; `escalationId` never saved; `AIAgent.creditsUsedToday` never reset | **P2 Enhancement** — record escalationId and enforce daily credit limits |

---

## 2. Optimality Assessment — Where Fewer Agents or Deterministic Workflows Are Better

1. **Do NOT add 15 new vertical workforce agents** for every implemented vertical (Travel, Fitness, Events, Nonprofit, Media, Security, etc.). Instead:
   - Keep specialized agents only where domain terminology, safety guardrails, or data schemas are genuinely distinct (`RESTAURANT_AGENT`, `SCHOOL_AGENT`, `CLINIC_AGENT`, `REAL_ESTATE_AGENT`, `APPOINTMENT_AGENT`).
   - Route generic store management, website editing, invoicing, and vertical lookups through the unified **AI Mascot + `STORE_MANAGER`** rather than fragmenting prompts.
2. **Consolidation Candidates (Level 2 & Level 3):**
   - `SUPPLY_ACQUISITION_AGENT` and `SELLER_RECRUITMENT_AGENT` have identical tools (`detectSupplyGaps`, `recruitSellerForGap`) — consider merging in a future release.
   - `ONBOARDING_SALESMANPRO_AGENT`, `SEO_AGENT`, and `CHURN_RETENTION_AGENT` all have only `getPlatformGrowthPipeline` — either equip them with real store-activation/churn/SEO tools or consolidate them into `GROWTH_AGENT` + `PLATFORM_SALES_AGENT`.
3. **Keep Deterministic (No AI Agent):**
   - POS checkout, barcode/printer hardware sync, offline sync conflict resolution.
   - Bank payouts, M-Pesa B2C withdrawals, KRA eTIMS fiscalization, staff payroll disbursement.
   - Biometric hardware access control (Hikvision/ZKTeco).
4. **Cost & Latency Optimizations:**
   - Remove invalid `"gemini-3.8-flash"` from `modelRegistry.ts` and `intelligentRouter.ts` — eliminates 2–4 seconds of wasted API error latency and circuit-breaker tripping on every fallback.
   - Remove duplicate `currentPrompt` injection in `WorkforceOrchestrator` — cuts input token consumption by ~25–35% on multi-step tool runs.
   - Pass `agentKey` and `stage` (`TOOL_SELECTION` vs `FINAL_SYNTHESIS`) to `IntelligentRouter` so fast/cheap models handle routing/classification while balanced models synthesize final reports.
   - Fix N+1 query in `MascotTaskService.getTasksForTenant()` (20 redundant `findUnique` calls per list request).
