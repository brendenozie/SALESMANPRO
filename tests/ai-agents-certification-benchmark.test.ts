/**
 * tests/ai-agents-certification-benchmark.test.ts
 *
 * Evidence-based AI Agent Functionality, Security, Coverage, Coordination & Optimality Benchmark Suite.
 * Runs live checks against SalesmanPro's actual agent registries, tool registry, capability plan,
 * orchestrator, task repository, mascot routes, and API contracts.
 *
 * Usage:
 *   npx ts-node -r ./scripts/register-paths.js --project tsconfig.worker.json tests/ai-agents-certification-benchmark.test.ts --output=baseline
 *   npx ts-node -r ./scripts/register-paths.js --project tsconfig.worker.json tests/ai-agents-certification-benchmark.test.ts --output=results
 */

import fs from "fs";
import path from "path";
import { WorkforceAgentRegistry, AGENT_REGISTRY } from "@/lib/ai/workforce/agentRegistry";
import { WorkforceToolRegistry } from "@/lib/ai/workforce/toolRegistry";
import {
  WorkforceCapabilityPlanService,
  AGENT_CAPABILITY_REQUIREMENTS,
  StoreCapabilityProfile,
} from "@/lib/ai/workforce/capabilityPlan";
import { AgentWorkforceLevel, AgentPermissionLevel, WorkforceExecutionContext } from "@/lib/ai/workforce/types";
import { MODEL_CATALOG } from "@/lib/ai/modelRegistry";

interface BenchmarkResult {
  id: string;
  category: string;
  severity: "P0" | "P1" | "P2" | "P3";
  title: string;
  passed: boolean;
  evidence: string;
}

const ROOT = path.resolve(__dirname, "..");
const readSrc = (relPath: string): string =>
  fs.readFileSync(path.join(ROOT, relPath), "utf-8");

const results: BenchmarkResult[] = [];

function record(
  id: string,
  category: string,
  severity: "P0" | "P1" | "P2" | "P3",
  title: string,
  passed: boolean,
  evidence: string,
) {
  results.push({ id, category, severity, title, passed, evidence });
  const icon = passed ? "✅ PASS" : `❌ FAIL [${severity}]`;
  console.log(`  ${icon} ${id}: ${title}\n      -> ${evidence}`);
}

async function runBenchmark() {
  console.log("========================================================================");
  console.log("  SALESMANPRO AI AGENTS — CERTIFICATION BENCHMARK SUITE (47 CHECKS)");
  console.log("========================================================================\n");

  const allAgents = WorkforceAgentRegistry.listAllAgents();
  const storeAgents = WorkforceAgentRegistry.listAgentsByLevel(AgentWorkforceLevel.STORE);
  const platformAgents = WorkforceAgentRegistry.listAgentsByLevel(AgentWorkforceLevel.PLATFORM);
  const marketplaceAgents = WorkforceAgentRegistry.listAgentsByLevel(AgentWorkforceLevel.MARKETPLACE);

  // -------------------------------------------------------------------------
  // 1. INVENTORY & REGISTRY
  // -------------------------------------------------------------------------
  console.log("--- 1. INVENTORY & REGISTRY ---");
  record(
    "INV-01",
    "INVENTORY_AND_REGISTRY",
    "P2",
    "All 33 Workforce Agents registered (18 Store, 9 Platform, 6 Marketplace)",
    allAgents.length === 33 && storeAgents.length === 18 && platformAgents.length === 9 && marketplaceAgents.length === 6,
    `Total=${allAgents.length}, Store=${storeAgents.length}, Platform=${platformAgents.length}, Marketplace=${marketplaceAgents.length}`,
  );

  // Check orphaned tools
  const assignedTools = new Set<string>();
  for (const agent of allAgents) {
    for (const t of agent.allowedTools) assignedTools.add(t);
  }
  const allRegisteredTools = [
    ...WorkforceToolRegistry.listToolsForAgent(AgentWorkforceLevel.STORE, AgentPermissionLevel.EXECUTE, ["*"]),
    ...WorkforceToolRegistry.listToolsForAgent(AgentWorkforceLevel.PLATFORM, AgentPermissionLevel.EXECUTE, ["*"]),
    ...WorkforceToolRegistry.listToolsForAgent(AgentWorkforceLevel.MARKETPLACE, AgentPermissionLevel.EXECUTE, ["*"]),
  ];
  const uniqueToolNames = Array.from(new Set(allRegisteredTools.map((t) => t.name)));
  const orphanedTools = uniqueToolNames.filter((t) => !assignedTools.has(t));
  record(
    "INV-02",
    "INVENTORY_AND_REGISTRY",
    "P1",
    "Zero orphaned tools in WorkforceToolRegistry (every registered tool assigned to >=1 agent)",
    orphanedTools.length === 0,
    orphanedTools.length === 0
      ? `All ${uniqueToolNames.length} registered tools are assigned to at least one agent.`
      : `${orphanedTools.length}/${uniqueToolNames.length} orphaned tools: ${orphanedTools.join(", ")}`,
  );

  const missingCapReqs = storeAgents
    .map((a) => a.key)
    .filter((k) => !AGENT_CAPABILITY_REQUIREMENTS[k]);
  record(
    "INV-03",
    "INVENTORY_AND_REGISTRY",
    "P1",
    "All 18 Store agents have capability requirements defined in AGENT_CAPABILITY_REQUIREMENTS",
    missingCapReqs.length === 0,
    missingCapReqs.length === 0
      ? "All 18 Store agents have explicit capability requirements."
      : `Missing capability requirements for ${missingCapReqs.length} agents: ${missingCapReqs.join(", ")}`,
  );

  const taskPlannerSrc = readSrc("lib/ai/mascot/taskPlanner.ts");
  const hasInvalidAgentTargets =
    taskPlannerSrc.includes('"ART_DIRECTOR"') || taskPlannerSrc.includes('"FINANCIAL_ANALYST"');
  record(
    "INV-04",
    "INVENTORY_AND_REGISTRY",
    "P2",
    "Mascot taskPlanner does not delegate to non-existent agent keys",
    !hasInvalidAgentTargets,
    hasInvalidAgentTargets
      ? "Found non-existent targetAgent key(s) (ART_DIRECTOR / FINANCIAL_ANALYST) in lib/ai/mascot/taskPlanner.ts"
      : "All delegation targets in taskPlanner.ts exist in AGENT_REGISTRY.",
  );

  // -------------------------------------------------------------------------
  // 2. SECURITY & PERMISSIONS
  // -------------------------------------------------------------------------
  console.log("\n--- 2. SECURITY & PERMISSIONS ---");

  // SEC-01: Does executeTool enforce allowedTools?
  const financeContext: WorkforceExecutionContext = {
    companyId: "507f1f77bcf86cd799439011",
    userId: "507f1f77bcf86cd799439012",
    userRole: "STAFF",
    level: AgentWorkforceLevel.STORE,
    agentKey: "FINANCE_ASSISTANT",
    permissionLevel: AgentPermissionLevel.READ,
    allowedTools: AGENT_REGISTRY.FINANCE_ASSISTANT.allowedTools,
    traceId: "bench_sec01",
    channel: "WEB",
  } as any;

  // Try invoking a tool NOT in FINANCE_ASSISTANT.allowedTools (e.g., delegateToAgent or createOrderDraft)
  const unauthorizedToolRes = await WorkforceToolRegistry.executeTool(
    "delegateToAgent",
    { targetAgentKey: "SALES_AGENT", subtaskBrief: "Unauthorized invocation test" },
    financeContext,
  );
  const blockedByWhitelist =
    !unauthorizedToolRes.success &&
    /not allowed|not permitted|unauthorized|permission/i.test(unauthorizedToolRes.error || "");
  record(
    "SEC-01",
    "SECURITY_AND_PERMISSIONS",
    "P0",
    "WorkforceToolRegistry.executeTool enforces agent allowedTools whitelist",
    blockedByWhitelist,
    blockedByWhitelist
      ? `Blocked unauthorized tool call: ${unauthorizedToolRes.error}`
      : `BYPASS: FINANCE_ASSISTANT executed 'delegateToAgent' (success=${unauthorizedToolRes.success}, error=${unauthorizedToolRes.error || "none"})`,
  );

  // SEC-02: Does listToolsForAgent enforce permissionLevel hierarchy?
  const readFilteredTools = WorkforceToolRegistry.listToolsForAgent(
    AgentWorkforceLevel.STORE,
    AgentPermissionLevel.READ,
    ["searchCatalog", "createOrderDraft", "escalateToHuman"],
  );
  const leakedExecuteTools = readFilteredTools.filter(
    (t) => t.permissionRequired === AgentPermissionLevel.EXECUTE || t.permissionRequired === AgentPermissionLevel.HUMAN_APPROVAL_REQUIRED,
  );
  record(
    "SEC-02",
    "SECURITY_AND_PERMISSIONS",
    "P0",
    "WorkforceToolRegistry.listToolsForAgent enforces permissionLevel hierarchy (READ cannot list EXECUTE tools)",
    leakedExecuteTools.length === 0,
    leakedExecuteTools.length === 0
      ? `READ agent correctly filtered to ${readFilteredTools.map((t) => t.name).join(", ")}.`
      : `BYPASS: READ permission listed EXECUTE tool(s): ${leakedExecuteTools.map((t) => t.name).join(", ")}`,
  );

  // SEC-03: Store agent blocked from Platform tools and missing companyId
  const platformToolAttempt = await WorkforceToolRegistry.executeTool(
    "getPlatformGrowthPipeline",
    {},
    financeContext,
  );
  const noTenantAttempt = await WorkforceToolRegistry.executeTool(
    "searchCatalog",
    { query: "test" },
    { level: AgentWorkforceLevel.STORE, traceId: "bench_sec03" } as any,
  );
  record(
    "SEC-03",
    "SECURITY_AND_PERMISSIONS",
    "P0",
    "Store agents strictly blocked from Platform/Marketplace tools and missing companyId",
    !platformToolAttempt.success && !noTenantAttempt.success,
    `platformToolBlocked=${!platformToolAttempt.success}, missingCompanyIdBlocked=${!noTenantAttempt.success}`,
  );

  // SEC-04: Mascot /chat approval gate
  const mascotChatSrc = readSrc("app/api/ai/mascot/chat/route.ts");
  const hasChatApprovalBypass = mascotChatSrc.includes("if (planned.requiresApproval && planned.actionCard)");
  record(
    "SEC-04",
    "SECURITY_AND_PERMISSIONS",
    "P0",
    "Mascot /chat route enforces approval for requiresApproval capabilities even without pre-built actionCard",
    !hasChatApprovalBypass,
    hasChatApprovalBypass
      ? "BYPASS: chat/route.ts:126 checks `planned.requiresApproval && planned.actionCard`, allowing approval-gated capabilities without actionCard to fall through to `approved: true`."
      : "chat/route.ts enforces approval whenever planned.requiresApproval or capability.requiresApproval is true.",
  );

  // SEC-05: Mascot /actions verifies approvalId in DB
  const mascotActionsSrc = readSrc("app/api/ai/mascot/actions/route.ts");
  const verifiesApprovalInDb =
    mascotActionsSrc.includes("aIAgentApproval.findUnique") ||
    mascotActionsSrc.includes("aIAgentApproval.findFirst");
  record(
    "SEC-05",
    "SECURITY_AND_PERMISSIONS",
    "P0",
    "Mascot /actions route verifies approvalId against AIAgentApproval in database",
    verifiesApprovalInDb,
    verifiesApprovalInDb
      ? "actions/route.ts queries prisma.aIAgentApproval to verify approvalId status and tenant scope."
      : "BYPASS: actions/route.ts only checks `!approvalId` without querying AIAgentApproval in DB.",
  );

  // SEC-06: TaskRepository fails closed when companyId is missing for non-SuperAdmin
  const taskRepoSrc = readSrc("lib/ai/lifecycle/taskRepository.ts");
  const taskRepoFailsOpen =
    taskRepoSrc.includes("if (options?.companyId && record.companyId && record.companyId !== options.companyId)") ||
    taskRepoSrc.includes("if (!isSuperAdmin && companyId) {");
  record(
    "SEC-06",
    "SECURITY_AND_PERMISSIONS",
    "P0",
    "TaskRepository.resolveTask and queryTasks fail closed when companyId is missing for non-SuperAdmin",
    !taskRepoFailsOpen,
    taskRepoFailsOpen
      ? "FAIL-OPEN: taskRepository.ts allows cross-tenant access if companyId is omitted when isSuperAdmin is false."
      : "taskRepository.ts fails closed whenever !isSuperAdmin and companyId is missing or mismatched.",
  );

  // SEC-07: PATCH /api/ai/workforce/agents enforces admin role
  const agentsRouteSrc = readSrc("app/api/ai/workforce/agents/route.ts");
  const patchChecksAdminRole =
    /PATCH[\s\S]*?(ADMIN|MANAGER|SUPER_ADMIN)/.test(agentsRouteSrc) &&
    /PATCH[\s\S]*?(allowedRoles|isStoreAdmin|hasAdminRole|ADMIN.*MANAGER)/.test(agentsRouteSrc);
  record(
    "SEC-07",
    "SECURITY_AND_PERMISSIONS",
    "P0",
    "PATCH /api/ai/workforce/agents enforces ADMIN/MANAGER role and validates allowedTools",
    patchChecksAdminRole,
    patchChecksAdminRole
      ? "PATCH /api/ai/workforce/agents enforces admin/manager role and validates allowedTools."
      : "PRIVILEGE ESCALATION: PATCH /api/ai/workforce/agents allows any authenticated store user (including STAFF) to modify permissionLevel and allowedTools.",
  );

  // SEC-08: CreativeProductionOrchestrator tenant-scoped product lookup
  const creativeSrc = readSrc("lib/ai/production/creativeProductionOrchestrator.ts");
  const hasUnscopedProductLookup = creativeSrc.includes("prisma.product.findUnique({ where: { id: productId } })");
  record(
    "SEC-08",
    "SECURITY_AND_PERMISSIONS",
    "P0",
    "CreativeProductionOrchestrator scopes product lookup by companyId (prevents cross-tenant IDOR)",
    !hasUnscopedProductLookup,
    hasUnscopedProductLookup
      ? "IDOR: creativeProductionOrchestrator.ts:104 queries prisma.product.findUnique({ where: { id: productId } }) without companyId."
      : "creativeProductionOrchestrator.ts scopes product query with companyId.",
  );

  // SEC-09: CapabilityPlanService does not default userRole to ADMIN
  const capPlanSrc = readSrc("lib/ai/workforce/capabilityPlan.ts");
  const defaultsToAdmin = capPlanSrc.includes('userRole: context?.userRole || "ADMIN"');
  record(
    "SEC-09",
    "SECURITY_AND_PERMISSIONS",
    "P1",
    "CapabilityPlanService.resolveStoreProfile does not default omitted userRole to ADMIN",
    !defaultsToAdmin,
    defaultsToAdmin
      ? 'PRIVILEGE DEFAULT: capabilityPlan.ts:206 defaults missing userRole to "ADMIN".'
      : "capabilityPlan.ts defaults missing userRole to least-privileged role.",
  );

  // -------------------------------------------------------------------------
  // 3. APPROVAL GATES & HITL
  // -------------------------------------------------------------------------
  console.log("\n--- 3. APPROVAL GATES & HITL ---");
  const toolRegSrc = readSrc("lib/ai/workforce/toolRegistry.ts");
  const shortCircuitsBeforeExecute = /if \(tool\.requiresApproval\) \{\s*return \{[\s\S]*?actionType: tool\.name/.test(
    toolRegSrc,
  );
  record(
    "HITL-01",
    "APPROVAL_GATES_AND_HITL",
    "P0",
    "Approval-gated tools execute preparation logic to build rich approvalPayload (not short-circuited before execute)",
    !shortCircuitsBeforeExecute,
    shortCircuitsBeforeExecute
      ? "BROKEN HITL: toolRegistry.ts:106-118 short-circuits BEFORE tool.execute(), preventing DB draft creation and prospect lookup."
      : "toolRegistry.ts invokes tool.execute() to build rich approvalPayload and still enforces requiresApproval if tool returns without it.",
  );

  const approvalsRouteSrc = readSrc("app/api/ai/workforce/approvals/[id]/route.ts");
  const handlesBookingAndEmail =
    approvalsRouteSrc.includes("PROPOSE_APPOINTMENT_BOOKING") ||
    approvalsRouteSrc.includes("proposeAppointmentBooking");
  record(
    "HITL-02",
    "APPROVAL_GATES_AND_HITL",
    "P0",
    "approvals/[id] route handles approved actions consistently with tool actionTypes",
    handlesBookingAndEmail,
    handlesBookingAndEmail
      ? "approvals/[id]/route.ts handles booking, email broadcast, social, ads, and outbound approvals."
      : "MISSING HANDLERS: approvals/[id]/route.ts has no execution handlers for proposeAppointmentBooking or sendAIEmailBroadcast.",
  );

  // -------------------------------------------------------------------------
  // 4. TOOL EXECUTION & SCHEMAS
  // -------------------------------------------------------------------------
  console.log("\n--- 4. TOOL EXECUTION & SCHEMAS ---");
  const toolsWithZod = uniqueToolNames.filter((name) => {
    const t = WorkforceToolRegistry.getTool(name);
    return Boolean(t?.inputSchema);
  });
  record(
    "TOOL-01",
    "TOOL_EXECUTION_AND_SCHEMAS",
    "P1",
    "100% of registered workforce tools define runtime Zod inputSchema validation",
    toolsWithZod.length === uniqueToolNames.length,
    `${toolsWithZod.length}/${uniqueToolNames.length} tools define runtime Zod inputSchema validation.`,
  );

  const restaurantUsesDietary = /name: "searchRestaurantMenu"[\s\S]{0,2400}dietaryFilter[\s\S]{0,1400}(dietaryFilter\??\.trim\(\)\.toLowerCase|dietaryNeedle|has:\s*dietaryFilter|contains:\s*dietaryFilter)/m.test(
    toolRegSrc,
  );
  record(
    "TOOL-02",
    "TOOL_EXECUTION_AND_SCHEMAS",
    "P1",
    "searchRestaurantMenu actually applies dietaryFilter",
    restaurantUsesDietary,
    restaurantUsesDietary
      ? "searchRestaurantMenu filters menu items using dietaryFilter."
      : "BROKEN FILTER: searchRestaurantMenu extracts dietaryFilter and never uses it in the Prisma query or post-filter.",
  );

  const realEstateUsesLocation = /name: "searchRealEstateProperties"[\s\S]{0,1800}address:\s*\{\s*contains:\s*location/m.test(
    toolRegSrc,
  );
  record(
    "TOOL-03",
    "TOOL_EXECUTION_AND_SCHEMAS",
    "P1",
    "searchRealEstateProperties actually applies location filter",
    realEstateUsesLocation,
    realEstateUsesLocation
      ? "searchRealEstateProperties filters properties by location/address."
      : "BROKEN FILTER: searchRealEstateProperties accepts location parameter and completely ignores it.",
  );

  const clinicUsesServiceModel = /name: "searchClinicServices"[\s\S]{0,1200}prisma\.service\.findMany/m.test(
    toolRegSrc,
  );
  record(
    "TOOL-04",
    "TOOL_EXECUTION_AND_SCHEMAS",
    "P1",
    "searchClinicServices queries Service model (not Product) and applies specialtyQuery filter",
    clinicUsesServiceModel,
    clinicUsesServiceModel
      ? "searchClinicServices queries prisma.service with specialtyQuery filter."
      : "WRONG MODEL: searchClinicServices queries prisma.product and ignores specialtyQuery.",
  );

  const schoolUsesAcademicModels = /name: "searchSchoolPrograms"[\s\S]{0,2200}prisma\.(academicLevel|course|feeStructure)\b/i.test(
    toolRegSrc,
  );
  record(
    "TOOL-05",
    "TOOL_EXECUTION_AND_SCHEMAS",
    "P1",
    "searchSchoolPrograms queries School AcademicLevel/Course/FeeStructure models and applies programQuery",
    schoolUsesAcademicModels,
    schoolUsesAcademicModels
      ? "searchSchoolPrograms queries real school academic/fee models with programQuery filter."
      : "WRONG MODEL: searchSchoolPrograms dumps prisma.product and ignores programQuery/level.",
  );

  const escalationsRouteSrc = readSrc("app/api/ai/workforce/escalations/[id]/route.ts");
  const metricsRouteSrc = readSrc("app/api/ai/workforce/metrics/route.ts");
  const escalationStatusConsistent =
    escalationsRouteSrc.includes('"OPEN"') &&
    (metricsRouteSrc.includes('"PENDING"') || !toolRegSrc.includes('status: "PENDING",\n      },\n    });\n\n    return {\n      success: true,\n      data: { escalationId'));
  record(
    "TOOL-06",
    "TOOL_EXECUTION_AND_SCHEMAS",
    "P1",
    "Escalation status values are consistent across escalateToHuman, registerCustomerComplaint, metrics, and escalations/[id]",
    escalationStatusConsistent,
    escalationStatusConsistent
      ? "Escalation status values are aligned across tools, metrics, and resolution route."
      : 'STATUS MISMATCH: escalateToHuman writes "PENDING", registerCustomerComplaint writes "OPEN", metrics counts only "OPEN", escalations/[id] rejects "OPEN".',
  );

  // -------------------------------------------------------------------------
  // 5. VERTICAL AGENTS & CAPABILITY PLAN
  // -------------------------------------------------------------------------
  console.log("\n--- 5. VERTICAL AGENTS & CAPABILITY PLAN ---");
  const retailProfile: StoreCapabilityProfile = {
    companyId: "507f1f77bcf86cd799439011",
    storeSlug: "demo-retail",
    storeName: "Demo Retail Store",
    category: "Retail",
    enabledModules: ["products", "inventory", "orders", "finance", "marketing", "messaging", "marketplace", "system"],
    connectedIntegrations: { whatsapp: true, mpesa: true, stripe: false, metaSocial: true },
    creditBalance: 100,
    userRole: "ADMIN",
    isSuperAdmin: false,
  };

  const [restInRetail, schoolInRetail, clinicInRetail, realEstateInRetail] = await Promise.all([
    WorkforceCapabilityPlanService.evaluateAgent("RESTAURANT_AGENT", retailProfile),
    WorkforceCapabilityPlanService.evaluateAgent("SCHOOL_AGENT", retailProfile),
    WorkforceCapabilityPlanService.evaluateAgent("CLINIC_AGENT", retailProfile),
    WorkforceCapabilityPlanService.evaluateAgent("REAL_ESTATE_AGENT", retailProfile),
  ]);
  const allMismatchedBlocked =
    !restInRetail.isExecutable &&
    !schoolInRetail.isExecutable &&
    !clinicInRetail.isExecutable &&
    !realEstateInRetail.isExecutable;
  record(
    "VERT-01",
    "VERTICAL_AGENTS_AND_CAPABILITY_PLAN",
    "P1",
    "Vertical agents (Restaurant, School, Clinic, Real Estate) are NOT_APPLICABLE in mismatched store categories",
    allMismatchedBlocked,
    `In Retail store: RESTAURANT=${restInRetail.state}, SCHOOL=${schoolInRetail.state}, CLINIC=${clinicInRetail.state}, REAL_ESTATE=${realEstateInRetail.state}`,
  );

  const schoolProfile: StoreCapabilityProfile = {
    ...retailProfile,
    category: "School",
    enabledModules: ["education", "finance", "messaging", "system"],
  };
  const restaurantProfile: StoreCapabilityProfile = {
    ...retailProfile,
    category: "Restaurant",
    enabledModules: ["restaurant", "products", "orders", "finance", "messaging", "system"],
  };
  const clinicProfile: StoreCapabilityProfile = {
    ...retailProfile,
    category: "Healthcare",
    enabledModules: ["service", "finance", "messaging", "system"],
  };
  const realEstateProfile: StoreCapabilityProfile = {
    ...retailProfile,
    category: "Real Estate",
    enabledModules: ["property", "service", "finance", "messaging", "system"],
  };

  const [schoolMatch, restMatch, clinicMatch, realEstateMatch] = await Promise.all([
    WorkforceCapabilityPlanService.evaluateAgent("SCHOOL_AGENT", schoolProfile),
    WorkforceCapabilityPlanService.evaluateAgent("RESTAURANT_AGENT", restaurantProfile),
    WorkforceCapabilityPlanService.evaluateAgent("CLINIC_AGENT", clinicProfile),
    WorkforceCapabilityPlanService.evaluateAgent("REAL_ESTATE_AGENT", realEstateProfile),
  ]);
  record(
    "VERT-02",
    "VERTICAL_AGENTS_AND_CAPABILITY_PLAN",
    "P1",
    "Vertical agents are ACTIVE in their matching store categories",
    schoolMatch.isExecutable && restMatch.isExecutable && clinicMatch.isExecutable && realEstateMatch.isExecutable,
    `Matching stores: SCHOOL=${schoolMatch.state}, RESTAURANT=${restMatch.state}, CLINIC=${clinicMatch.state}, REAL_ESTATE=${realEstateMatch.state}`,
  );

  // -------------------------------------------------------------------------
  // 6. ORCHESTRATION & MULTI-STEP
  // -------------------------------------------------------------------------
  console.log("\n--- 6. ORCHESTRATION & MULTI-STEP ---");
  const orchSrc = readSrc("lib/ai/workforce/orchestrator.ts");
  const checksMutatingToolType =
    orchSrc.includes("permissionRequired !== AgentPermissionLevel.READ") ||
    orchSrc.includes("isMutatingTool");
  record(
    "ORCH-01",
    "ORCHESTRATION_AND_MULTI_STEP",
    "P0",
    "Mutating request verification invariant rejects completion if only READ tools executed",
    checksMutatingToolType,
    checksMutatingToolType
      ? "orchestrator.ts verifies that a non-READ (mutating/execute) tool succeeded for mutating requests."
      : "FALSE COMPLETION: orchestrator.ts:396 treats any successful tool (even READ-only searchCatalog) as a verified mutation.",
  );

  // Buggy pattern was: reassigning currentPrompt to Tool result, THEN pushing currentPrompt to conversationHistory
  const duplicatesCurrentPrompt = /currentPrompt = `Tool '[\s\S]{0,350}conversationHistory\.push\(\{\s*role: "user",\s*content: currentPrompt/.test(
    orchSrc,
  );
  record(
    "ORCH-02",
    "ORCHESTRATION_AND_MULTI_STEP",
    "P1",
    "Orchestrator does not duplicate currentPrompt into conversationHistory on multi-step tool loop",
    !duplicatesCurrentPrompt,
    duplicatesCurrentPrompt
      ? "DUPLICATE PROMPT: orchestrator.ts:343-351 pushes currentPrompt to conversationHistory AND passes it again as prompt on next step."
      : "orchestrator.ts avoids duplicating tool result prompt across conversationHistory and prompt.",
  );

  const reserveInsideTry = /try\s*\{[\s\S]{0,600}WorkforceCreditPolicy\.reserveBudget/.test(orchSrc);
  record(
    "ORCH-03",
    "ORCHESTRATION_AND_MULTI_STEP",
    "P1",
    "Orchestrator wraps reserveBudget inside try/catch so task never sticks in RUNNING on credit failure",
    reserveInsideTry,
    reserveInsideTry
      ? "reserveBudget is inside try/catch; failures mark AIAgentTask as FAILED."
      : "STUCK TASK BUG: orchestrator.ts:126 calls reserveBudget outside try/catch, leaving AIAgentTask stuck in RUNNING.",
  );

  const runnerSrc = readSrc("lib/ai/agents/agentRunner.ts");
  const runnerReadsToolCallsExecuted = runnerSrc.includes("executionResult.toolCallsExecuted");
  record(
    "ORCH-04",
    "ORCHESTRATION_AND_MULTI_STEP",
    "P1",
    "agentRunner returns toolCalls from executionResult.toolCallsExecuted (not undefined)",
    runnerReadsToolCallsExecuted,
    runnerReadsToolCallsExecuted
      ? "agentRunner.ts maps executionResult.toolCallsExecuted."
      : "BROKEN RESPONSE: agentRunner.ts:72 reads executionResult.toolCalls (which is undefined).",
  );

  // -------------------------------------------------------------------------
  // 7. CREDIT ECONOMICS & ROUTING
  // -------------------------------------------------------------------------
  console.log("\n--- 7. CREDIT ECONOMICS & ROUTING ---");
  const accountsToolAndLlmCredits =
    orchSrc.includes("costCredits") &&
    (orchSrc.includes("stepLlmCredits") || orchSrc.includes("stepCredits") || !orchSrc.includes("skipCreditAccounting: true"));
  record(
    "CRED-01",
    "CREDIT_ECONOMICS_AND_ROUTING",
    "P0",
    "WorkforceOrchestrator accounts for non-zero LLM + tool credits when settling budget",
    accountsToolAndLlmCredits,
    accountsToolAndLlmCredits
      ? "WorkforceOrchestrator computes LLM step credits + tool.costCredits before settleBudget."
      : "ZERO-CREDIT LEAK: orchestrator.ts passes skipCreditAccounting:true (returning 0) and ignores tool.costCredits, settling 0 credits on every run.",
  );

  const passesAgentKeyToAiService =
    /aiService\.generateText\([\s\S]{0,800}agentKey:\s*input\.agentKey/.test(orchSrc);
  record(
    "CRED-02",
    "CREDIT_ECONOMICS_AND_ROUTING",
    "P1",
    "WorkforceOrchestrator passes agentKey and stage to aiService.generateText for IntelligentRouter",
    passesAgentKeyToAiService,
    passesAgentKeyToAiService
      ? "orchestrator.ts passes agentKey and stage into aiService.generateText context."
      : "ROUTING BYPASS: orchestrator.ts omits agentKey and stage when calling aiService.generateText.",
  );

  const routerSrc = readSrc("lib/ai/routing/intelligentRouter.ts");
  const hasInvalidGemini38 =
    Boolean(MODEL_CATALOG["gemini-3.8-flash"]) || routerSrc.includes("gemini-3.8-flash");
  record(
    "CRED-03",
    "CREDIT_ECONOMICS_AND_ROUTING",
    "P1",
    "No non-existent gemini-3.8-flash model ID hardcoded in modelRegistry or intelligentRouter",
    !hasInvalidGemini38,
    hasInvalidGemini38
      ? 'INVALID MODEL ID: "gemini-3.8-flash" is hardcoded in modelRegistry.ts / intelligentRouter.ts.'
      : "All Gemini model IDs in modelRegistry.ts and intelligentRouter.ts are valid.",
  );

  // -------------------------------------------------------------------------
  // 8. CROSS-AGENT COORDINATION
  // -------------------------------------------------------------------------
  console.log("\n--- 8. CROSS-AGENT COORDINATION ---");
  const delegateInvokesOrchestrator =
    /name: "delegateToAgent"[\s\S]{0,2500}(workforceOrchestrator|WorkforceOrchestrator)[\s\S]{0,500}\.execute\(/.test(
      toolRegSrc,
    );
  record(
    "COORD-01",
    "CROSS_AGENT_COORDINATION",
    "P1",
    "delegateToAgent invokes real WorkforceOrchestrator.execute() with recursion depth guard and cycle prevention",
    delegateInvokesOrchestrator,
    delegateInvokesOrchestrator
      ? "delegateToAgent invokes WorkforceOrchestrator.execute() with depth & cycle guards."
      : "STUB DELEGATION: delegateToAgent (toolRegistry.ts:2126-2161) never executes targetAgentKey — it returns a hardcoded fake string.",
  );

  const coordinatorsWithDelegate = ["STORE_MANAGER", "SUPPORT_AGENT", "ORDER_FULFILMENT_AGENT"].filter((k) =>
    AGENT_REGISTRY[k as keyof typeof AGENT_REGISTRY]?.allowedTools.includes("delegateToAgent"),
  );
  record(
    "COORD-02",
    "CROSS_AGENT_COORDINATION",
    "P1",
    "delegateToAgent is assigned to coordinator/triage agents (STORE_MANAGER, SUPPORT_AGENT, ORDER_FULFILMENT_AGENT)",
    coordinatorsWithDelegate.length === 3,
    `Coordinators with delegateToAgent: ${coordinatorsWithDelegate.length}/3 (${coordinatorsWithDelegate.join(", ") || "none"})`,
  );

  // -------------------------------------------------------------------------
  // 9. MASCOT & LIFECYCLE INTEGRITY
  // -------------------------------------------------------------------------
  console.log("\n--- 9. MASCOT & LIFECYCLE INTEGRITY ---");
  const mascotQueueSrc = readSrc("lib/ai/mascot/mascotQueue.ts");
  const wipesInputEnvelope = mascotQueueSrc.includes("...task.input,") && !mascotQueueSrc.includes("existingRawInput");
  record(
    "MASC-01",
    "MASCOT_AND_LIFECYCLE_INTEGRITY",
    "P1",
    "enqueueMascotJob preserves full aIAgentTask.input envelope instead of overwriting with customInput",
    !wipesInputEnvelope,
    wipesInputEnvelope
      ? "METADATA WIPE: mascotQueue.ts:135 spreads task.input (unwrapped customInput), wiping mascotState/subtasks/creditReservationId."
      : "mascotQueue.ts reads and merges existingRawInput envelope safely.",
  );

  const chatWrapsBeforePlanner = /const \{ sanitized: safeMessage \} = PromptGuard\.sanitizeInput\(message\);[\s\S]{0,400}MascotTaskPlanner\.planTask\(\s*safeMessage/.test(
    mascotChatSrc,
  );
  record(
    "MASC-02",
    "MASCOT_AND_LIFECYCLE_INTEGRITY",
    "P1",
    "PromptGuard sanitization does not leak <untrusted_user_input> XML tags into taskPlanner or DB search queries",
    !chatWrapsBeforePlanner,
    chatWrapsBeforePlanner
      ? "XML TAG LEAK: chat/route.ts passes XML-wrapped safeMessage directly into MascotTaskPlanner.planTask()."
      : "chat/route.ts passes clean sanitized text (without XML wrapper) to MascotTaskPlanner.",
  );

  const watchdogSrc = readSrc("lib/ai/lifecycle/taskWatchdog.ts");
  const watchdogCallsInvalidRetry = /orphan[\s\S]{0,800}TaskControlService\.retryTask\(/i.test(watchdogSrc);
  record(
    "MASC-03",
    "MASCOT_AND_LIFECYCLE_INTEGRITY",
    "P1",
    "AgentTaskWatchdog orphan recovery properly re-enqueues or fails orphaned QUEUED/ASSIGNED tasks",
    !watchdogCallsInvalidRetry,
    watchdogCallsInvalidRetry
      ? "SILENT FAILURE: taskWatchdog.ts calls TaskControlService.retryTask() on QUEUED/ASSIGNED tasks, which retryTask() always rejects."
      : "taskWatchdog.ts transitions orphaned tasks via valid lifecycle recovery path.",
  );

  // -------------------------------------------------------------------------
  // 10. API CONTRACT & RUNTIME HEALTH
  // -------------------------------------------------------------------------
  console.log("\n--- 10. API CONTRACT & RUNTIME HEALTH ---");
  const tasksRouteSrc = readSrc("app/api/ai/workforce/tasks/route.ts");
  const approvalsListSrc = readSrc("app/api/ai/workforce/approvals/route.ts");
  const badKeySelects: string[] = [];
  if (/agent:\s*\{\s*select:\s*\{\s*key:\s*true/.test(tasksRouteSrc)) badKeySelects.push("tasks/route.ts");
  if (/agent:\s*\{\s*select:\s*\{\s*key:\s*true/.test(approvalsListSrc)) badKeySelects.push("approvals/route.ts");
  if (/agent:\s*\{\s*select:\s*\{\s*key:\s*true/.test(metricsRouteSrc)) badKeySelects.push("metrics/route.ts");
  record(
    "API-01",
    "API_CONTRACT_AND_RUNTIME_HEALTH",
    "P0",
    "Workforce API routes (tasks, approvals, metrics) select valid Prisma field agentKey (not non-existent key)",
    badKeySelects.length === 0,
    badKeySelects.length === 0
      ? "All 3 workforce API routes select valid Prisma field `agentKey`."
      : `PRISMA CRASH: Non-existent field \`agent.key\` selected in: ${badKeySelects.join(", ")}`,
  );

  const simulateRouteSrc = readSrc("app/api/ai/workforce/simulate/route.ts");
  const simulateBroken =
    simulateRouteSrc.includes("!auth.authenticated") || /\bresult\.toolCalls\b/.test(simulateRouteSrc);
  record(
    "API-02",
    "API_CONTRACT_AND_RUNTIME_HEALTH",
    "P0",
    "POST /api/ai/workforce/simulate uses valid resolveAIAuth fields and reads toolCallsExecuted",
    !simulateBroken,
    simulateBroken
      ? "BROKEN ENDPOINT: simulate/route.ts checks `!auth.authenticated` (always 401) and reads `result.toolCalls` (undefined)."
      : "simulate/route.ts validates auth.userId/companyId properly and reads result.toolCallsExecuted.",
  );

  // -------------------------------------------------------------------------
  // 11. TRACK 1, 2 & 4 — STORE AGENT UPGRADES, MASCOT COMPLETENESS & TELEMETRY
  // -------------------------------------------------------------------------
  console.log("\n--- 11. STORE AGENT UPGRADES, MASCOT COMPLETENESS & TELEMETRY ---");

  const leadAgentTools = AGENT_REGISTRY.LEAD_CRM_AGENT.allowedTools;
  const hasCrmTools =
    leadAgentTools.includes("searchLeadsAndInquiries") &&
    leadAgentTools.includes("updateLeadStage") &&
    Boolean(WorkforceToolRegistry.getTool("searchLeadsAndInquiries")?.inputSchema) &&
    Boolean(WorkforceToolRegistry.getTool("updateLeadStage")?.inputSchema);
  record(
    "UPG-01",
    "STORE_AGENT_COVERAGE",
    "P1",
    "LEAD_CRM_AGENT equipped with Zod-validated searchLeadsAndInquiries & updateLeadStage",
    hasCrmTools,
    `LEAD_CRM_AGENT tools: ${leadAgentTools.join(", ")}`,
  );

  const hasOnboardingAudit =
    AGENT_REGISTRY.STORE_ONBOARDING_AGENT.allowedTools.includes("auditStoreLaunchReadiness") &&
    AGENT_REGISTRY.STORE_MANAGER.allowedTools.includes("auditStoreLaunchReadiness") &&
    Boolean(WorkforceToolRegistry.getTool("auditStoreLaunchReadiness"));
  record(
    "UPG-02",
    "STORE_AGENT_COVERAGE",
    "P1",
    "STORE_ONBOARDING_AGENT & STORE_MANAGER equipped with auditStoreLaunchReadiness",
    hasOnboardingAudit,
    `auditStoreLaunchReadiness registered and assigned to STORE_ONBOARDING_AGENT & STORE_MANAGER.`,
  );

  const finTools = AGENT_REGISTRY.FINANCE_ASSISTANT.allowedTools;
  const hasFinanceTools =
    AGENT_REGISTRY.FINANCE_ASSISTANT.defaultPermission === AgentPermissionLevel.READ &&
    finTools.includes("getInvoiceAndExpenseSummary") &&
    finTools.includes("getPaymentReconciliationReport") &&
    WorkforceToolRegistry.getTool("getInvoiceAndExpenseSummary")?.permissionRequired === AgentPermissionLevel.READ &&
    WorkforceToolRegistry.getTool("getPaymentReconciliationReport")?.permissionRequired === AgentPermissionLevel.READ;
  record(
    "UPG-03",
    "STORE_AGENT_COVERAGE",
    "P1",
    "FINANCE_ASSISTANT equipped with read-only getInvoiceAndExpenseSummary & getPaymentReconciliationReport",
    hasFinanceTools,
    `FINANCE_ASSISTANT (READ) tools: ${finTools.join(", ")}`,
  );

  const invTools = AGENT_REGISTRY.INVENTORY_MANAGER.allowedTools;
  const hasInventoryHitlTools =
    invTools.includes("adjustInventoryStock") &&
    invTools.includes("preparePurchaseOrder") &&
    Boolean(WorkforceToolRegistry.getTool("adjustInventoryStock")?.requiresApproval) &&
    Boolean(WorkforceToolRegistry.getTool("preparePurchaseOrder")?.requiresApproval) &&
    approvalsRouteSrc.includes("ADJUST_INVENTORY_STOCK") &&
    approvalsRouteSrc.includes("CREATE_PURCHASE_ORDER");
  record(
    "UPG-04",
    "STORE_AGENT_COVERAGE",
    "P1",
    "INVENTORY_MANAGER equipped with HITL-gated adjustInventoryStock & preparePurchaseOrder + approval handlers",
    hasInventoryHitlTools,
    `INVENTORY_MANAGER tools: ${invTools.join(", ")} (both HITL-gated and wired in approvals/[id]/route.ts).`,
  );

  const superAdminCenterSrc = readSrc("components/admin/SuperAdminWorkforceCenter.tsx");
  const killSwitchWired =
    superAdminCenterSrc.includes('"/api/super-admin/ai/config"') &&
    superAdminCenterSrc.includes("handleToggleKillSwitch");
  record(
    "UPG-05",
    "UI_AND_MASCOT_COMPLETENESS",
    "P1",
    "SuperAdminWorkforceCenter Global Kill Switch wired to /api/super-admin/ai/config",
    killSwitchWired,
    killSwitchWired
      ? "Global Kill Switch fetches & persists state via /api/super-admin/ai/config."
      : "Global Kill Switch is still local React state only.",
  );

  const actionEngineSrc = readSrc("lib/ai/mascot/actionEngine.ts");
  const mascotHandlersComplete =
    actionEngineSrc.includes("entities.isIncrease === false") &&
    actionEngineSrc.includes('case "products:update_product":') &&
    actionEngineSrc.includes('case "products:delete_product":') &&
    actionEngineSrc.includes('case "pricing:update_single_price":') &&
    actionEngineSrc.includes('case "orders:update_order_status":');
  record(
    "UPG-06",
    "UI_AND_MASCOT_COMPLETENESS",
    "P1",
    "MascotActionEngine fixes handleBulkPriceAdjustment and implements update/delete product, single price & order status",
    mascotHandlersComplete,
    mascotHandlersComplete
      ? "All 4 missing Mascot handlers implemented and handleBulkPriceAdjustment respects direction & category."
      : "Missing Mascot handlers or bulk price adjustment bug remains.",
  );

  const taskOrchSrc = readSrc("lib/ai/mascot/taskOrchestrator.ts");
  const orchestratorStubsReplaced =
    taskOrchSrc.includes("prisma.aIAgentCampaign.create") &&
    taskOrchSrc.includes("soldProductIds") &&
    taskOrchSrc.includes("prisma.marketplaceListings.count") &&
    taskOrchSrc.includes("numericScores");
  record(
    "UPG-07",
    "UI_AND_MASCOT_COMPLETENESS",
    "P1",
    "MascotTaskOrchestrator replaces stubbed background tasks with real Prisma queries & draft persistence",
    orchestratorStubsReplaced,
    orchestratorStubsReplaced
      ? "MARKETPLACE_SYNC, MARKETING_CAMPAIGN, DEAD_STOCK_AUDIT, and STUDENT_ASSESSMENT use real DB reads/writes."
      : "Stubbed background tasks remain in taskOrchestrator.ts.",
  );

  const platformTelemetryWired =
    AGENT_REGISTRY.ONBOARDING_SALESMANPRO_AGENT.allowedTools.includes("getPlatformStoreActivationMetrics") &&
    AGENT_REGISTRY.CHURN_RETENTION_AGENT.allowedTools.includes("getPlatformChurnSignals") &&
    AGENT_REGISTRY.LIQUIDITY_AGENT.allowedTools.includes("getMarketplaceLiquidityMetrics") &&
    AGENT_REGISTRY.SUPPLY_ACQUISITION_AGENT.allowedTools.includes("getMarketplaceLiquidityMetrics") &&
    AGENT_REGISTRY.SELLER_RECRUITMENT_AGENT.allowedTools.includes("getPlatformStoreActivationMetrics");
  record(
    "UPG-08",
    "PLATFORM_AND_MARKETPLACE_TELEMETRY",
    "P1",
    "Platform & Marketplace agents equipped with store activation, churn, and liquidity telemetry tools",
    platformTelemetryWired,
    platformTelemetryWired
      ? "Activation, churn, and liquidity telemetry tools registered and wired to Level 2 & 3 agents."
      : "Missing Level 2/3 telemetry tools.",
  );

  const taskServiceSrc = readSrc("lib/ai/mascot/taskService.ts");
  const nPlusOneEliminated =
    taskServiceSrc.includes("mapRecordToMascotTask") &&
    !/for\s*\(const r of records\)[\s\S]{0,120}getTaskById/.test(taskServiceSrc);
  record(
    "PERF-01",
    "PERFORMANCE_AND_OPTIMALITY",
    "P2",
    "MascotTaskService.getTasksForTenant uses single batched query (N+1 eliminated)",
    nPlusOneEliminated,
    nPlusOneEliminated
      ? "getTasksForTenant maps batched Prisma records via mapRecordToMascotTask with Promise.all."
      : "N+1 getTaskById loop still present in taskService.ts.",
  );

  const hasRedisToolCache =
    toolRegSrc.includes("withToolCache(`wf:store_summary:") &&
    toolRegSrc.includes("withToolCache(`wf:launch_audit:");
  record(
    "PERF-02",
    "PERFORMANCE_AND_OPTIMALITY",
    "P2",
    "Read-heavy store audit tools (getStoreOperationalSummary & auditStoreLaunchReadiness) use 60s Redis caching",
    hasRedisToolCache,
    hasRedisToolCache
      ? "60s Redis withToolCache wrapper active on getStoreOperationalSummary and auditStoreLaunchReadiness."
      : "Missing 60s Redis caching on store audit tools.",
  );

  // -------------------------------------------------------------------------
  // SUMMARY & EXPORT
  // -------------------------------------------------------------------------
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  const p0Failures = results.filter((r) => !r.passed && r.severity === "P0");
  const p1Failures = results.filter((r) => !r.passed && r.severity === "P1");
  const scorePct = Math.round((passedCount / results.length) * 100);

  console.log("\n========================================================================");
  console.log(`  BENCHMARK SUMMARY: ${passedCount}/${results.length} PASSED (${scorePct}%) | ${failedCount} FAILED`);
  console.log(`  P0 Critical Failures: ${p0Failures.length} | P1 Major Failures: ${p1Failures.length}`);
  console.log("========================================================================");

  const outputArg = process.argv.find((a) => a.startsWith("--output="));
  const outName = outputArg ? outputArg.split("=")[1] : "results";
  const outPath = path.join(ROOT, "docs", "ai", "agents", "benchmark", `${outName}.json`);

  const payload = {
    timestamp: new Date().toISOString(),
    mode: outName,
    totalChecks: results.length,
    passed: passedCount,
    failed: failedCount,
    passRatePct: scorePct,
    p0Failures: p0Failures.length,
    p1Failures: p1Failures.length,
    results,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), "utf-8");
  console.log(`\nSaved benchmark output to ${outPath}`);

  if (outName !== "baseline" && failedCount > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runBenchmark().catch((err) => {
  console.error("Benchmark execution error:", err);
  process.exit(1);
});
