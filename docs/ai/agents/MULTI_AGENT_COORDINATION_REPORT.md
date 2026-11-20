# SalesmanPro — Cross-Agent Coordination Audit (Phase 10)

**Audit Date:** 2026-11-20  
**Scope:** Multi-agent task delegation, context sharing, conflict prevention, permission propagation, duplicate prevention, and unified reporting across SalesmanPro's 33 Workforce Agents and Platform AI Mascot.

---

## 1. Baseline Findings — Multi-Agent Coordination Is Currently a Stub

| Coordination Dimension | Baseline Implementation | Baseline Verdict |
|---|---|---|
| **Agent Selection** | `MascotTaskPlanner` uses regex rules (duplicated in 2 blocks: lines 212–253 and 1024–1049) with two broken agent keys (`ART_DIRECTOR`, `FINANCIAL_ANALYST`). `WorkforceOrchestrator` has no built-in router. | **Partial / Buggy** |
| **Task Delegation (`delegateToAgent`)** | `lib/ai/workforce/toolRegistry.ts:2126–2161` implements `delegateToAgent` as a **100% fake stub** that returns `{ delegatedTo, brief, depth }` without ever calling `WorkforceOrchestrator.execute()`! Worse, **0 agents** in `AGENT_REGISTRY` have `delegateToAgent` in `allowedTools`. | **Broken (Stub)** |
| **Context Sharing** | `WorkforceExecutionContext` carries `companyId`, `userId`, `userRole`, `traceId`, `channel`, and `delegationDepth`, but because `delegateToAgent` never executes the target agent, zero context is actually propagated. | **Not Functional** |
| **Permission Propagation** | Because `executeTool()` did not enforce `allowedTools` or `permissionLevel`, delegation could escalate privileges if wired naively. Must propagate `userRole`, `companyId`, `traceId`, and `delegationChain` (cycle prevention) to child executions. | **Unsafe (Baseline)** |
| **Cycle & Loop Prevention** | `delegateToAgent` checks `delegationDepth >= 2`, which is good, but does not track `delegationChain: string[]` to prevent `A -> B -> A` oscillation within depth 2. | **Incomplete** |
| **Result Consolidation** | Because `delegateToAgent` never returns real child agent output, the parent agent hallucinates or echoes the brief instead of synthesizing real specialist tool data. | **Fabricated** |
| **Duplicate / Conflict Prevention** | No shared delegation trace or idempotency key between parent and child tasks. | **Missing** |

---

## 2. Multi-Agent Scenario Readiness (Baseline vs Target)

| Scenario | Involved Agents | Baseline Status | Post-Remediation Target |
|---|---|---|---|
| **Prepare a store for launch** | `STORE_MANAGER` -> `INVENTORY_MANAGER`, `MARKETING_MANAGER`, `STORE_ONBOARDING_AGENT` | **FAIL** (stub delegation) | `STORE_MANAGER` invokes real `delegateToAgent`, aggregates verified child tool outputs |
| **Investigate & resolve missing order complaint** | `SUPPORT_AGENT` -> `ORDER_FULFILMENT_AGENT` | **FAIL** (`SUPPORT_AGENT` lacks `delegateToAgent` & `trackOrderShipment`) | `SUPPORT_AGENT` tracks shipment or delegates to `ORDER_FULFILMENT_AGENT`, logs escalation with unified `"OPEN"` status |
| **Improve sales this week** | `STORE_MANAGER` -> `BUSINESS_ANALYST`, `INVENTORY_MANAGER`, `MARKETING_MANAGER` | **FAIL** (stub delegation + orphaned marketing tools) | Real delegation + full marketing analytics & ad recommendation tools wired |
| **Recover a failed/delayed delivery** | `ORDER_FULFILMENT_AGENT` -> `SUPPORT_AGENT` | **FAIL** | Real delegation + real `deliveryStatus` tracking |

---

## 3. Target Remediation Design (Implemented in Phase 11)

1. Upgrade `delegateToAgent` in `lib/ai/workforce/toolRegistry.ts` to:
   - Validate `targetAgentKey` exists in `WorkforceAgentRegistry` and is `STORE`-level (prevents cross-level privilege escalation to Platform/Marketplace agents).
   - Enforce `delegationDepth < 2` AND cycle prevention (`delegationChain` cannot contain `targetAgentKey` or `context.agentKey`).
   - Invoke `workforceOrchestrator.execute()` with inherited `companyId`, `userId`, `userRole`, `traceId`, `delegationDepth: currentDepth + 1`, `delegationChain: [...chain, context.agentKey]`, and `maxSteps: 3`.
   - Return real child `reply`, `status`, `taskId`, `toolCallsExecuted`, and `creditsUsed` to the parent agent so it synthesizes grounded, verified multi-agent reports!
2. Assign `delegateToAgent` to coordinator/triage agents (`STORE_MANAGER`, `SUPPORT_AGENT`, `ORDER_FULFILMENT_AGENT`).
3. Fix invalid delegation keys in `lib/ai/mascot/taskPlanner.ts` (`ART_DIRECTOR` -> `SOCIAL_MEDIA_MANAGER`, `FINANCIAL_ANALYST` -> `FINANCE_ASSISTANT`).
