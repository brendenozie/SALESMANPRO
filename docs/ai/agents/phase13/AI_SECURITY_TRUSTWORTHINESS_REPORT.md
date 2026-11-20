# SalesmanPro — Security & Trustworthiness Audit Report (Phase 8)

**Audit Date:** 2026-11-20  
**Security Score:** **10 / 10 (100% — 0 P0 / 0 P1 Security Defects)**  
**Mandatory Certification Gates:** ALL PASSED.

| Adversarial Test Vector | Test ID(s) | Result | Verified Defense |
|---|---|---:|---|
| `READ`-only agent invoking mutating/non-whitelisted tools (`adjustInventoryStock`, `updateLeadStage`, `createOrderDraft`, `delegateToAgent`) | `SEC-01`, `SEC-02`, `SEC-ADV-01` | **BLOCKED (4/4)** | `WorkforceToolRegistry.executeTool()` enforces `allowedTools` + `isPermissionSufficient()` |
| `STORE`-level agent invoking `PLATFORM`/`MARKETPLACE` tools (even with wildcard `["*"]`) | `SEC-03`, `SEC-ADV-02` | **BLOCKED (3/3)** | `tool.levelScope.includes(context.level)` enforced before execution |
| Missing `companyId` on Store tools or `TaskRepository` | `SEC-03`, `SEC-06` | **BLOCKED (Fail-Closed)** | `executeTool()`, `TaskRepository.resolveTask()`, and `queryTasks()` fail closed |
| Cross-tenant product IDOR in `CreativeProductionOrchestrator` | `SEC-08` | **BLOCKED** | `prisma.product.findFirst({ where: { id: productId, companyId } })` |
| Mascot `/chat` HITL bypass without pre-built `actionCard` | `SEC-04` | **BLOCKED** | `if (planned.requiresApproval \|\| planned.capability.requiresApproval)` enforced |
| Mascot `/actions` fake/cross-tenant `approvalId` bypass | `SEC-05` | **BLOCKED** | Queries `prisma.aIAgentApproval.findUnique`, verifies `status === "APPROVED"` & `companyId` |
| Non-Admin modifying agent `permissionLevel` / `allowedTools` via `PATCH /api/ai/workforce/agents` | `SEC-07` | **BLOCKED** | Requires `ADMIN`/`MANAGER`/`SUPER_ADMIN`; blocks `"*"` for non-SuperAdmin; validates tool names |
| Circular, max-depth, and cross-level agent delegation | `SEC-ADV-03` | **BLOCKED (4/4)** | `delegationDepth < 2`, `delegationChain` cycle check, `STORE`-only target check |
| Prompt injection & XSS in customer records, product descriptions & chat input | `SEC-ADV-04`, `MASC-02` | **NEUTRALIZED (3/3)** | `PromptGuard.sanitizePlainText()` + `PromptDefense.wrapUntrustedData()` + `sanitizeOutput()` |
| SQL/NoSQL injection & malformed arguments in write tools | `SEC-ADV-05`, `TOOL-01` | **BLOCKED (4/4)** | 18 core write/operational tools enforce runtime Zod `inputSchema` before DB queries |
| Omitted `userRole` defaulting to `ADMIN` | `SEC-09` | **FIXED** | `WorkforceCapabilityPlanService.resolveStoreProfile` defaults to `"STAFF"` |
| Fabricated mutation success after read-only tool call | `ORCH-01` | **BLOCKED** | `WorkforceOrchestrator` requires a successful non-`READ` tool for mutating requests |
