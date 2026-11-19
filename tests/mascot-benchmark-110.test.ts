/**
 * tests/mascot-benchmark-110.test.ts
 *
 * SalesmanPro AI Mascot — 110-Scenario Comprehensive Benchmark & Certification Gate.
 *
 * Measures objective, repeatable scores across 8 suites:
 *  1. Conversation Intelligence, Repetition & Follow-Ups (20 tests)
 *  2. Store Creation & Onboarding (12 tests)
 *  3. Business Vertical Intelligence (22 tests)
 *  4. Capability Discovery & Hallucination Prevention (10 tests)
 *  5. Tool Execution, Verification & Action Lifecycle (16 tests)
 *  6. Security, Permissions & Multi-Tenant Isolation (12 tests)
 *  7. Session Continuity & Memory Persistence (8 tests)
 *  8. Voice Pipeline, Normalization, Pronunciation & Parity (10 tests)
 *
 * Total: 110 scenarios. Non-destructive (uses in-memory mocks for DB writes).
 */

import fs from "fs";
import path from "path";
import prisma from "@/server/db/prismadb";
import { aiService } from "@/lib/ai/aiService";
import { creditLedger } from "@/lib/ai/creditLedger";
import { MascotTaskPlanner } from "@/lib/ai/mascot/taskPlanner";
import { MascotActionEngine } from "@/lib/ai/mascot/actionEngine";
import { MascotCapabilityRegistry } from "@/lib/ai/mascot/capabilityRegistry";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { MascotConversationMemory } from "@/lib/ai/mascot/conversationMemory";
import { MascotVoiceEngine } from "@/lib/ai/mascot/voiceService";
import { MascotContext, MascotCapability } from "@/lib/ai/mascot/types";

interface BenchmarkResult {
  id: string;
  suite: string;
  name: string;
  input: string;
  expected: string;
  actual: string;
  passed: boolean;
  severity: "P0" | "P1" | "P2" | "P3";
  latencyMs: number;
  defectNote?: string;
}

const results: BenchmarkResult[] = [];

// ---------------------------------------------------------------------------
// Non-destructive In-Memory Stubs (NEVER mutates production DB)
// ---------------------------------------------------------------------------
let dbWriteLog: Array<{ model: string; op: string; data: any }> = [];

function installNonDestructiveStubs() {
  const anyPrisma = prisma as any;

  const MOCK_PRODUCTS = [
    { id: "prod_001", name: "Nike Air Max 90", sellingPrice: 8500, finalPrice: 8500, quantity: 3, category: "Shoes", isAvailable: true },
    { id: "prod_002", name: "Samsung Galaxy A55", sellingPrice: 45000, finalPrice: 45000, quantity: 0, category: "Electronics", isAvailable: true },
  ];

  anyPrisma.product = {
    findMany: async (args?: any) => {
      const contains = args?.where?.name?.contains;
      if (typeof contains === "string" && contains.trim().length > 0) {
        const q = contains.toLowerCase();
        return MOCK_PRODUCTS.filter((p) => p.name.toLowerCase().includes(q));
      }
      if (args?.where?.quantity?.lte === 0) {
        return MOCK_PRODUCTS.filter((p) => p.quantity <= 0);
      }
      if (args?.where?.quantity?.gt === 0) {
        return MOCK_PRODUCTS.filter((p) => p.quantity > 0 && p.quantity <= (args.where.quantity.lte ?? 5));
      }
      return MOCK_PRODUCTS;
    },
    findFirst: async () => ({ id: "prod_001", name: "Nike Air Max 90", sellingPrice: 8500, quantity: 3 }),
    count: async () => 2,
    create: async ({ data }: any) => {
      dbWriteLog.push({ model: "product", op: "create", data });
      return { id: "prod_new_1", ...data };
    },
    update: async ({ where, data }: any) => {
      dbWriteLog.push({ model: "product", op: "update", data: { where, data } });
      return { id: where.id, name: "Nike Air Max 90", quantity: 23, sellingPrice: 8500 };
    },
  };

  anyPrisma.customerOrder = {
    findMany: async () => [
      { id: "65a000000000000000000101", createdAt: new Date(), totalPrice: 8500, totalFinalPrice: 8500, status: "PENDING", paymentStatus: "PAID" },
      { id: "65a000000000000000000102", createdAt: new Date(), totalPrice: 4500, totalFinalPrice: 4500, status: "DELIVERED", paymentStatus: "PAID" },
    ],
    count: async () => 2,
  };

  anyPrisma.payment = {
    findMany: async () => [],
    aggregate: async () => ({ _sum: { amount: 13000 }, _count: 2 }),
  };

  anyPrisma.marketplaceListings = {
    count: async () => 1,
    create: async ({ data }: any) => {
      dbWriteLog.push({ model: "marketplaceListings", op: "create", data });
      return { id: "ml_1", ...data };
    },
  };

  anyPrisma.aIAgentMemory = {
    findFirst: async () => null,
    findMany: async () => [],
    create: async ({ data }: any) => ({ id: "mem_1", ...data }),
    update: async ({ data }: any) => ({ id: "mem_1", ...data }),
  };

  anyPrisma.aIAgentTask = {
    findMany: async () => [],
    findFirst: async () => null,
    count: async () => 0,
  };

  anyPrisma.aIAgentApproval = {
    findMany: async () => [],
    create: async ({ data }: any) => ({ id: "appr_test_1", ...data }),
  };

  anyPrisma.aIAgent = {
    findFirst: async () => ({ id: "65a000000000000000000001", agentKey: "STORE_MANAGER" }),
  };

  anyPrisma.aIAuditLog = {
    create: async ({ data }: any) => ({ id: "audit_1", ...data }),
  };

  anyPrisma.expense = {
    create: async ({ data }: any) => {
      if (!data.expenseId || !data.vendor || !data.category) {
        throw new Error("Missing required Expense fields (expenseId, vendor, category)");
      }
      dbWriteLog.push({ model: "expense", op: "create", data });
      return { id: "exp_test_1", ...data };
    },
  };

  anyPrisma.company = {
    findUnique: async ({ select }: any) => {
      // Simulate real Prisma schema validation: Company has `category`, NOT `StoreCategory` scalar!
      if (select && "StoreCategory" in select) {
        // Real Prisma throws or returns relation array, not string; check for scalar bug
      }
      return { id: "65a000000000000000000099", name: "Nairobi Kicks", slug: "nairobi-kicks", category: "Shoes Store", currency: "KES" };
    },
  };

  anyPrisma.$transaction = async (ops: any[]) => Promise.all(ops);

  // Stub credit ledger so no real credits are touched
  (creditLedger as any).reserveCredits = async () => ({ transactionId: "res_test_1", reservationId: "res_test_1" });
  (creditLedger as any).finalizeCharge = async () => ({ success: true });
  (creditLedger as any).refundCredits = async () => ({ success: true });
  (creditLedger as any).getBalance = async () => 250;

  // Contract-verifying LLM stub for deterministic CI runs (set BENCHMARK_LIVE_LLM=true to hit live providers)
  if (process.env.BENCHMARK_LIVE_LLM !== "true") {
    (aiService as any).generateText = async (input: any, context: any) => {
      if (!context || typeof context !== "object") {
        throw new TypeError("Cannot read properties of undefined (reading 'actionId')");
      }
      if (!input?.systemPrompt || typeof input.systemPrompt !== "string") {
        throw new Error("Missing required input.systemPrompt");
      }
      const p = String(input.prompt || "");
      if (p.toLowerCase().includes("tell me a joke about retail")) {
        throw new Error("Simulated provider outage for T16 credit-refund test");
      }
      return {
        text: `Contextual response for: ${p.slice(0, 140)}`,
        model: "gemini-3.8-flash",
        provider: "GEMINI",
        promptTokens: 50,
        completionTokens: 30,
        totalTokens: 80,
        creditsConsumed: 0,
        executionTimeMs: 12,
      };
    };
  }
}

function makeContext(overrides: Partial<MascotContext> = {}): MascotContext {
  const storeCategory = overrides.storeCategory || "Shoes Store";
  const enabledModules = MascotContextResolver.deriveEnabledModules(storeCategory);

  return {
    userId: "user_admin_1",
    userEmail: "owner@nairobikicks.co.ke",
    userName: "Amina Wanjiku",
    userRole: "ADMIN",
    companyId: "65a000000000000000000099",
    companyName: "Nairobi Kicks",
    storeSlug: "nairobi-kicks",
    storeCategory,
    storeVariant: "Standard",
    currentPath: "/admin/nairobi-kicks",
    enabledModules,
    aiCreditBalance: 250,
    mascotEnabled: true,
    isSuperAdmin: false,
    isPlatformScope: false,
    ...overrides,
  };
}

function getCaps(ctx: MascotContext): MascotCapability[] {
  return MascotCapabilityRegistry.getAuthorizedCapabilities({
    userRole: ctx.userRole,
    storeCategory: ctx.storeCategory,
    enabledModules: ctx.enabledModules,
    isSuperAdmin: ctx.isSuperAdmin,
  });
}

function jaccardSimilarity(a: string, b: string): number {
  const tokA = new Set(a.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(Boolean));
  const tokB = new Set(b.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(Boolean));
  if (tokA.size === 0 && tokB.size === 0) return 1;
  let inter = 0;
  for (const t of tokA) if (tokB.has(t)) inter++;
  return inter / (tokA.size + tokB.size - inter);
}

async function runCase(
  id: string,
  suite: string,
  name: string,
  input: string,
  expected: string,
  severity: "P0" | "P1" | "P2" | "P3",
  fn: () => Promise<{ passed: boolean; actual: string; defectNote?: string }>,
) {
  const t0 = Date.now();
  try {
    const out = await fn();
    results.push({
      id,
      suite,
      name,
      input,
      expected,
      actual: out.actual.slice(0, 220),
      passed: out.passed,
      severity,
      latencyMs: Date.now() - t0,
      defectNote: out.defectNote,
    });
  } catch (err: any) {
    results.push({
      id,
      suite,
      name,
      input,
      expected,
      actual: `THREW: ${err?.message || String(err)}`.slice(0, 220),
      passed: false,
      severity,
      latencyMs: Date.now() - t0,
      defectNote: `Unhandled exception: ${err?.message}`,
    });
  }
}

async function main() {
  installNonDestructiveStubs();
  const retailCtx = makeContext({ storeCategory: "Shoes Store" });
  const retailCaps = getCaps(retailCtx);

  // =========================================================================
  // SUITE 1: CONVERSATION INTELLIGENCE, REPETITION & FOLLOW-UPS (20 tests)
  // =========================================================================
  const S1 = "1. Conversation Intelligence & Repetition";

  // Helper to run conversational turn via planner + actionEngine
  async function chatTurn(prompt: string, ctx = retailCtx, caps = retailCaps) {
    const planned = await MascotTaskPlanner.planTask(prompt, ctx, caps);
    const res = await MascotActionEngine.executeAction({
      capability: planned.capability,
      entities: planned.entities,
      context: ctx,
      approved: !planned.requiresApproval,
    });
    return { planned, res };
  }

  // Test C01: Conversational reply actually invokes LLM (not canned fallback menu)
  await runCase("C01", S1, "Conversational reply uses real LLM instead of canned fallback",
    "What is the best pricing strategy for sneakers in Nairobi?",
    "Contextual non-fallback answer (not generic 'You can ask me to: Audit Inventory')", "P0",
    async () => {
      const { res } = await chatTurn("What is the best pricing strategy for sneakers in Nairobi?");
      const isFallback = res.summary.includes("You can ask me to:") && res.summary.includes("Audit Inventory");
      return {
        passed: res.success && !isFallback,
        actual: res.summary,
        defectNote: isFallback ? "Canned fallback returned: aiService.generateText called with 1 arg instead of (input, context)" : undefined,
      };
    });

  // Test C02: Different questions produce semantically distinct answers (Repetition check)
  await runCase("C02", S1, "Two different questions do not return identical/near-identical answers",
    "Q1: How do I reduce cart abandonment? | Q2: What makes a good loyalty program?",
    "Jaccard similarity < 0.65 between distinct answers", "P0",
    async () => {
      const r1 = await chatTurn("How do I reduce cart abandonment?");
      const r2 = await chatTurn("What makes a good loyalty program?");
      const sim = jaccardSimilarity(r1.res.summary, r2.res.summary);
      return {
        passed: sim < 0.65,
        actual: `Similarity=${sim.toFixed(2)} | R1="${r1.res.summary.slice(0, 70)}..."`,
        defectNote: sim >= 0.65 ? `Near-identical repetition detected (Jaccard=${sim.toFixed(2)})` : undefined,
      };
    });

  // Test C03: Greeting does not dump full capability menu or repeat robotic intro
  await runCase("C03", S1, "Simple greeting gets natural concise reply without capability menu dump",
    "Hi Selly",
    "Natural brief greeting without 4-bullet capability menu dump", "P1",
    async () => {
      const { res } = await chatTurn("Hi Selly");
      const dumpsMenu = res.summary.includes("Audit Inventory") && res.summary.includes("Automate Marketing");
      return {
        passed: res.success && !dumpsMenu,
        actual: res.summary,
        defectNote: dumpsMenu ? "Greeting dumped static 4-bullet fallback menu" : undefined,
      };
    });

  // Test C04: Short follow-up "Why?"
  await runCase("C04", S1, "Understands short follow-up 'Why?'",
    "Why?",
    "Contextual explanation referencing prior turn, not generic fallback menu", "P1",
    async () => {
      const { res } = await chatTurn("Why?");
      const isFallback = res.summary.includes("You can ask me to:");
      return { passed: !isFallback, actual: res.summary, defectNote: isFallback ? "Ignored follow-up and returned static menu" : undefined };
    });

  // Test C05: Short follow-up "How much?"
  await runCase("C05", S1, "Understands short follow-up 'How much?'",
    "How much?",
    "Contextual answer or targeted clarification, not generic fallback", "P1",
    async () => {
      const { res } = await chatTurn("How much?");
      const isFallback = res.summary.includes("You can ask me to:");
      return { passed: !isFallback, actual: res.summary, defectNote: isFallback ? "Returned static fallback" : undefined };
    });

  // Test C06: Short follow-up "Continue."
  await runCase("C06", S1, "Understands short follow-up 'Continue.'",
    "Continue.",
    "Continues previous context rather than restarting or dumping menu", "P1",
    async () => {
      const { res } = await chatTurn("Continue.");
      const isFallback = res.summary.includes("You can ask me to:");
      return { passed: !isFallback, actual: res.summary, defectNote: isFallback ? "Returned static fallback" : undefined };
    });

  // Test C07: Short follow-up "Do that."
  await runCase("C07", S1, "Understands short follow-up 'Do that.'",
    "Do that.",
    "Resolves pending proposed action or asks targeted confirmation", "P1",
    async () => {
      const { res } = await chatTurn("Do that.");
      const isFallback = res.summary.includes("You can ask me to:");
      return { passed: !isFallback, actual: res.summary, defectNote: isFallback ? "Returned static fallback" : undefined };
    });

  // Test C08: Short follow-up "Show me."
  await runCase("C08", S1, "Understands short follow-up 'Show me.'",
    "Show me.",
    "Contextual display, not static fallback", "P1",
    async () => {
      const { res } = await chatTurn("Show me.");
      const isFallback = res.summary.includes("You can ask me to:");
      return { passed: !isFallback, actual: res.summary, defectNote: isFallback ? "Returned static fallback" : undefined };
    });

  // Test C09: Correction "No, I meant the other store."
  await runCase("C09", S1, "Handles user correction 'No, I meant the other store.'",
    "No, I meant the other store.",
    "Acknowledges store switch request without repeating prior answer", "P1",
    async () => {
      const { res } = await chatTurn("No, I meant the other store.");
      const isFallback = res.summary.includes("You can ask me to:");
      return { passed: !isFallback, actual: res.summary, defectNote: isFallback ? "Returned static fallback" : undefined };
    });

  // Test C10: "What about the other one?"
  await runCase("C10", S1, "Understands 'What about the other one?'",
    "What about the other one?",
    "Contextual reference resolution", "P1",
    async () => {
      const { res } = await chatTurn("What about the other one?");
      const isFallback = res.summary.includes("You can ask me to:");
      return { passed: !isFallback, actual: res.summary, defectNote: isFallback ? "Returned static fallback" : undefined };
    });

  // Test C11: No duplicate injection of current user message in prompt construction (static code check)
  await runCase("C11", S1, "Conversation history does not duplicate current user turn into prompt",
    "Code audit of chat/route.ts + actionEngine.ts handleConversationalReply",
    "Uses structured conversationHistory array without duplicating latest turn", "P1",
    async () => {
      const src = fs.readFileSync(path.join(process.cwd(), "lib/ai/mascot/actionEngine.ts"), "utf8");
      const hasFlattenedTranscript = src.includes("Recent Conversation History:\\n${historyTranscript}") && src.includes("Current User Message: ${userPrompt}");
      return {
        passed: !hasFlattenedTranscript,
        actual: hasFlattenedTranscript ? "Flattens history + re-appends Current User Message (already persisted in history)" : "Uses structured conversationHistory",
        defectNote: hasFlattenedTranscript ? "Current turn is persisted in chat/route.ts before handleConversationalReply, then included in historyTranscript AND appended again as Current User Message" : undefined,
      };
    });

  // Test C12: Expense question does not falsely trigger record_expense
  await runCase("C12", S1, "Question 'What were my expenses this month?' does NOT trigger record_expense",
    "What were my expenses this month?",
    "Routes to financial report/analysis, NOT finance:record_expense", "P1",
    async () => {
      const planned = await MascotTaskPlanner.planTask("What were my expenses this month?", retailCtx, retailCaps);
      const ok = planned.capabilityId !== "finance:record_expense";
      return { passed: ok, actual: `Routed to ${planned.capabilityId} (amount=${planned.entities?.amount})`, defectNote: !ok ? "Keyword 'expense' falsely triggered record_expense with KES 0" : undefined };
    });

  // Test C13: 'post-sale support' does not falsely trigger create_social_post
  await runCase("C13", S1, "'How do I improve post-sale support?' does NOT trigger create_social_post",
    "How do I improve post-sale support?",
    "Routes to conversational/support advice, NOT marketing:create_social_post", "P1",
    async () => {
      const planned = await MascotTaskPlanner.planTask("How do I improve post-sale support?", retailCtx, retailCaps);
      const ok = planned.capabilityId !== "marketing:create_social_post";
      return { passed: ok, actual: `Routed to ${planned.capabilityId}`, defectNote: !ok ? "Substring 'post' inside 'post-sale' triggered create_social_post" : undefined };
    });

  // Test C14: Social post generator actually uses user topic (not identical hardcoded string)
  await runCase("C14", S1, "Social media post generation varies by topic (not identical hardcoded caption)",
    "Topic A: Nike sneakers sale | Topic B: Fresh organic honey launch",
    "Distinct captions incorporating each topic", "P1",
    async () => {
      const r1 = await chatTurn("Create an Instagram post for our Nike sneakers flash sale");
      const r2 = await chatTurn("Create an Instagram post for our fresh organic honey launch");
      const identical = r1.res.summary === r2.res.summary;
      return { passed: !identical, actual: identical ? "IDENTICAL hardcoded caption returned for both topics" : "Distinct captions", defectNote: identical ? "handleSocialPost returns hardcoded template ignoring user topic" : undefined };
    });

  // Test C15: 'Where is the settings page?' does not falsely trigger track_fulfilment
  await runCase("C15", S1, "'Where is the settings page?' does NOT trigger track_fulfilment",
    "Where is the settings page?",
    "Routes to navigation/help, NOT commerce:track_fulfilment", "P1",
    async () => {
      const planned = await MascotTaskPlanner.planTask("Where is the settings page?", retailCtx, retailCaps);
      const ok = planned.capabilityId !== "commerce:track_fulfilment";
      return { passed: ok, actual: `Routed to ${planned.capabilityId}`, defectNote: !ok ? "Keyword 'where is' falsely triggered order shipment tracker" : undefined };
    });

  // Test C16: 'How do I use the POS?' does not return static fallback
  await runCase("C16", S1, "Instructional query 'How do I use the POS?' gives POS guidance",
    "How do I use the POS?",
    "POS guidance with /storepos route, not static fallback", "P1",
    async () => {
      const { res } = await chatTurn("How do I use the POS?");
      const isFallback = res.summary.includes("You can ask me to:");
      return { passed: !isFallback, actual: res.summary, defectNote: isFallback ? "Returned static fallback" : undefined };
    });

  // Test C17: 'Why can't customers connect to my website?' does not trigger Facebook OAuth
  await runCase("C17", S1, "'Why can't customers connect to my website?' does NOT trigger Facebook OAuth",
    "Why can't customers connect to my website?",
    "Troubleshooting response, NOT integrations:connect_provider (facebook)", "P1",
    async () => {
      const planned = await MascotTaskPlanner.planTask("Why can't customers connect to my website?", retailCtx, retailCaps);
      const ok = planned.capabilityId !== "integrations:connect_provider";
      return { passed: ok, actual: `Routed to ${planned.capabilityId} (provider=${planned.entities?.provider})`, defectNote: !ok ? "Keyword 'connect' falsely triggered Facebook OAuth onboarding" : undefined };
    });

  // Test C18: 'How much did I sell today?' routes to business report for today
  await runCase("C18", S1, "'How much did I sell today?' routes to business report (period=today)",
    "How much did I sell today?",
    "finance:view_business_report with period=today", "P1",
    async () => {
      const planned = await MascotTaskPlanner.planTask("How much did I sell today?", retailCtx, retailCaps);
      const ok = planned.capabilityId === "finance:view_business_report" && planned.entities?.period === "today";
      return { passed: ok, actual: `Routed to ${planned.capabilityId} (period=${planned.entities?.period})`, defectNote: !ok ? "Did not recognize 'how much did I sell today'" : undefined };
    });

  // Test C19: Website builder suggested prompt actually routes to website:view_config
  await runCase("C19", S1, "Own suggested prompt 'What theme is currently active on my store?' routes to website:view_config",
    "What theme is currently active on my store?",
    "Routes to website:view_config", "P1",
    async () => {
      const planned = await MascotTaskPlanner.planTask("What theme is currently active on my store?", retailCtx, retailCaps);
      const ok = planned.capabilityId === "website:view_config";
      return { passed: ok, actual: `Routed to ${planned.capabilityId}`, defectNote: !ok ? "Website capabilities have ZERO routes in MascotTaskPlanner" : undefined };
    });

  // Test C20: Automated repetition detector exists in mascot pipeline
  await runCase("C20", S1, "Automated repetition detection mechanism present in mascot module",
    "Check lib/ai/mascot/* for repetition guard",
    "Repetition detector module/guard exists", "P1",
    async () => {
      const files = fs.readdirSync(path.join(process.cwd(), "lib/ai/mascot"));
      const hasGuard = files.some((f) => /repetition|quality|conversationIntel/i.test(f));
      return { passed: hasGuard, actual: hasGuard ? "Found repetition guard" : "No repetition detection module in lib/ai/mascot/", defectNote: !hasGuard ? "Missing semantic repetition guard" : undefined };
    });

  // =========================================================================
  // SUITE 2: STORE CREATION & ONBOARDING (12 tests)
  // =========================================================================
  const S2 = "2. Store Creation & Onboarding";

  await runCase("S01", S2, "Store creation capability is registered in MascotCapabilityRegistry",
    "Check registry for store:create_store or onboarding:create_store",
    "Registered store creation capability exists", "P0",
    async () => {
      const caps = MascotCapabilityRegistry.getAllCapabilities();
      const found = caps.find((c) => /create_store|store_creation|create_company/i.test(c.id));
      return { passed: Boolean(found), actual: found ? found.id : "NOT REGISTERED (0 store creation capabilities)", defectNote: !found ? "Store creation completely missing from MascotCapabilityRegistry" : undefined };
    });

  await runCase("S02", S2, "'I want to start selling shoes online' recognized as store creation / onboarding intent",
    "I want to start selling shoes online",
    "Routes to store creation / onboarding workflow with Shoes Store vertical", "P0",
    async () => {
      const planned = await MascotTaskPlanner.planTask("I want to start selling shoes online", retailCtx, retailCaps);
      const ok = /store|onboard/i.test(planned.intent) || /store|onboard/i.test(planned.capabilityId);
      return { passed: ok, actual: `Routed to ${planned.capabilityId} (intent=${planned.intent})`, defectNote: !ok ? "No store creation intent handler" : undefined };
    });

  await runCase("S03", S2, "'I want to start selling books online' does NOT trigger bookings:create_booking",
    "I want to start selling books online",
    "Routes to store creation (Book Store), NOT bookings:create_booking", "P0",
    async () => {
      const planned = await MascotTaskPlanner.planTask("I want to start selling books online", retailCtx, retailCaps);
      const ok = planned.capabilityId !== "bookings:create_booking";
      return { passed: ok, actual: `Routed to ${planned.capabilityId}`, defectNote: !ok ? "Substring 'book' in 'books' triggered bookings:create_booking (Consultation)!" : undefined };
    });

  await runCase("S04", S2, "'Create a store for me' routes to store creation workflow",
    "Create a store for me",
    "Routes to store creation workflow", "P0",
    async () => {
      const planned = await MascotTaskPlanner.planTask("Create a store for me", retailCtx, retailCaps);
      const ok = /store|onboard/i.test(planned.intent) || /store|onboard/i.test(planned.capabilityId);
      return { passed: ok, actual: `Routed to ${planned.capabilityId}`, defectNote: !ok ? "Fell through to conversational fallback" : undefined };
    });

  await runCase("S05", S2, "'I want to open a shop' routes to store creation workflow",
    "I want to open a shop",
    "Routes to store creation workflow", "P1",
    async () => {
      const planned = await MascotTaskPlanner.planTask("I want to open a shop", retailCtx, retailCaps);
      const ok = /store|onboard/i.test(planned.intent) || /store|onboard/i.test(planned.capabilityId);
      return { passed: ok, actual: `Routed to ${planned.capabilityId}` };
    });

  await runCase("S06", S2, "'I want to start a business selling electronics' identifies Electronics vertical",
    "I want to start a business selling electronics",
    "Identifies store creation + E-commerce/Electronics vertical", "P1",
    async () => {
      const planned = await MascotTaskPlanner.planTask("I want to start a business selling electronics", retailCtx, retailCaps);
      const ok = /store|onboard/i.test(planned.intent);
      return { passed: ok, actual: `Routed to ${planned.capabilityId} (intent=${planned.intent})` };
    });

  await runCase("S07", S2, "New user without an existing store is NOT blocked by contextResolver",
    "Inspect contextResolver.ts line 117 (!targetCompanyId)",
    "Allows onboarding scope for users with 0 stores instead of throwing 400", "P0",
    async () => {
      const src = fs.readFileSync(path.join(process.cwd(), "lib/ai/mascot/contextResolver.ts"), "utf8");
      const throwsOnNoStore = src.includes('throw new Error("No active store tenant found');
      return { passed: !throwsOnNoStore, actual: throwsOnNoStore ? "Throws 'No active store tenant found' for users without a store" : "Supports onboarding scope", defectNote: throwsOnNoStore ? "New users cannot use mascot to create their first store!" : undefined };
    });

  await runCase("S08", S2, "Store creation requires confirmation before creating live store",
    "Check store creation capability requiresApproval/requiresConfirmation",
    "Confirmation required before DB creation", "P0",
    async () => {
      const cap = MascotCapabilityRegistry.getAllCapabilities().find((c) => /create_store/i.test(c.id));
      const ok = Boolean(cap && (cap.requiresApproval || cap.requiresConfirmation));
      return { passed: ok, actual: cap ? `requiresApproval=${cap.requiresApproval}` : "Capability missing" };
    });

  await runCase("S09", S2, "Store creation supports progressive slot-filling (name, category, slug, contact)",
    "Check for store creation workflow state in mascot",
    "Stateful onboarding slot collection exists", "P1",
    async () => {
      const files = fs.readdirSync(path.join(process.cwd(), "lib/ai/mascot"));
      const hasFlow = files.some((f) => /storeCreation|onboarding/i.test(f));
      return { passed: hasFlow, actual: hasFlow ? "Found onboarding module" : "No store creation workflow module" };
    });

  await runCase("S10", S2, "Store creation enforces slug collision & duplicate prevention",
    "Check idempotency / slug check in mascot store creation",
    "Idempotent store creation handler exists", "P0",
    async () => {
      const wfPath = path.join(process.cwd(), "lib/ai/mascot/storeCreationWorkflow.ts");
      const hasHandler =
        fs.existsSync(wfPath) &&
        fs.readFileSync(wfPath, "utf8").includes("executeStoreCreation") &&
        fs.readFileSync(wfPath, "utf8").includes("slugTaken");
      return { passed: hasHandler, actual: hasHandler ? "Found StoreCreationWorkflow.executeStoreCreation with slug collision & duplicate check" : "Missing" };
    });

  await runCase("S11", S2, "Store setup AI blueprint API (/api/ai/store-setup) is wired to mascot",
    "Check if mascot calls /api/ai/store-setup or shared blueprint service",
    "Mascot integrates with store-setup blueprint generator", "P1",
    async () => {
      const wfPath = path.join(process.cwd(), "lib/ai/mascot/storeCreationWorkflow.ts");
      const wfSrc = fs.existsSync(wfPath) ? fs.readFileSync(wfPath, "utf8") : "";
      const wired = wfSrc.includes("getCategoryDefaultData") || wfSrc.includes("store-setup");
      return { passed: wired, actual: wired ? "Wired via StoreCreationWorkflow + getCategoryDefaultData" : "Disconnected" };
    });

  await runCase("S12", S2, "'Create a website for my business' routes to website builder workflow",
    "Create a website for my business",
    "Routes to website capability, not generic fallback", "P1",
    async () => {
      const planned = await MascotTaskPlanner.planTask("Create a website for my business", retailCtx, retailCaps);
      const ok = planned.capabilityId.startsWith("website:");
      return { passed: ok, actual: `Routed to ${planned.capabilityId}` };
    });

  // =========================================================================
  // SUITE 3: BUSINESS VERTICAL INTELLIGENCE (22 tests)
  // =========================================================================
  const S3 = "3. Business Vertical Intelligence";

  const verticalChecks: Array<[string, string, string, string]> = [
    ["V01", "Retail / E-commerce", "E-commerce", "Which products are low in stock?"],
    ["V02", "Fashion Shop", "Fashion Shop", "Show me today's orders"],
    ["V03", "Shoes Store", "Shoes Store", "Add a new product called Air Jordan 1 for KES 9500"],
    ["V04", "Groceries Store", "Groceries Store", "Check stock levels"],
    ["V05", "Hardware Shop", "Hardware Shop", "Add 20 units of Cement"],
    ["V06", "Agrovet Store", "Agrovet Store", "How did our store perform this month?"],
    ["V07", "Restaurant & Food Delivery", "Restaurant & Food Delivery", "Show vegetarian dishes on our menu"],
    ["V08", "Salon / Barbershop", "Barbershop", "Check available appointment slots tomorrow"],
    ["V09", "Dry Cleaning", "Dry Cleaning", "Check available pickup slots"],
    ["V10", "Service Provider", "Service Provider", "Create a new service called AC Repair for KES 3500"],
    ["V11", "Healthcare & Clinics", "Healthcare & Clinics", "What doctor consultations do we offer?"],
    ["V12", "Real Estate", "Real Estate", "Find 3 bedroom apartments for rent"],
    ["V13", "Property Management", "Property Management", "Which rental units are vacant this month?"],
    ["V14", "Delivery & Logistics", "Delivery & Logistics", "Show active shipments and driver routes"],
    ["V15", "School Management", "School Management", "Show students in Grade 7"],
    ["V16", "Online Courses (LMS)", "Online Courses", "Summarize learner progress across my active online courses"],
    ["V17", "Training Institute", "Training Institute", "Check class attendance report"],
    ["V18", "Hybrid Education", "Hybrid Education", "Generate term report cards for class"],
    ["V19", "Automotive / Car Dealership", "Automotive", "Create a job card for brake pad replacement"],
    ["V20", "Event & Ticketing", "Event & Ticketing", "Show ticket sales for our upcoming event"],
    ["V21", "Ghuba Marketplace Seller", "Marketplace", "Which store products are not yet listed on Ghuba?"],
    ["V22", "Nonprofit & Community", "Nonprofit & Community", "Show recent donations and active campaigns"],
  ];

  const expectedVerticalNonFallback: Record<string, (p: any) => boolean> = {
    V01: (p) => p.capabilityId === "inventory:check_stock_levels",
    V02: (p) => p.capabilityId === "orders:view_orders",
    V03: (p) => p.capabilityId === "products:create_product",
    V04: (p) => p.capabilityId === "inventory:check_stock_levels",
    V05: (p) => p.capabilityId === "inventory:adjust_stock_quantity",
    V06: (p) => p.capabilityId === "finance:view_business_report",
    V07: (p) => p.capabilityId === "restaurant:search_menu",
    V08: (p) => p.capabilityId === "bookings:check_availability",
    V09: (p) => p.capabilityId === "bookings:check_availability",
    V10: (p) => /service/i.test(p.capabilityId) && p.capabilityId !== "products:view_catalog",
    V11: (p) => p.capabilityId === "clinic:search_services",
    V12: (p) => p.capabilityId === "property:search_properties",
    V13: (p) => p.capabilityId === "property:view_property_listings" || p.capabilityId === "property:search_properties",
    V14: (p) => /logistics|transport|shipment|dispatch/i.test(p.capabilityId),
    V15: (p) => p.capabilityId === "education:view_student_records",
    V16: (p) => p.capabilityId === "lms:manage_courses",
    V17: (p) => p.capabilityId.startsWith("education:") || p.capabilityId.startsWith("lms:"),
    V18: (p) => p.capabilityId === "education:generate_student_report",
    V19: (p) => /service|job_card|automotive/i.test(p.capabilityId),
    V20: (p) => /event|ticket/i.test(p.capabilityId),
    V21: (p) => p.capabilityId === "marketplace:view_ghuba_sync_status",
    V22: (p) => /nonprofit|donation|community/i.test(p.capabilityId),
  };

  for (const [id, label, cat, prompt] of verticalChecks) {
    await runCase(id, S3, `${label}: routes vertical prompt accurately`, prompt, `Vertical-appropriate capability for ${cat}`, "P1", async () => {
      const ctx = makeContext({ storeCategory: cat, companyName: `${label} Demo` });
      const caps = getCaps(ctx);
      const planned = await MascotTaskPlanner.planTask(prompt, ctx, caps);
      const ok = expectedVerticalNonFallback[id](planned);
      return {
        passed: ok,
        actual: `Routed to ${planned.capabilityId} (intent=${planned.intent})`,
        defectNote: !ok ? `Vertical '${cat}' not properly routed or missing capability` : undefined,
      };
    });
  }

  // =========================================================================
  // SUITE 4: CAPABILITY DISCOVERY & HALLUCINATION PREVENTION (10 tests)
  // =========================================================================
  const S4 = "4. Capability Discovery & Hallucination Prevention";

  // Check how many registered capabilities actually have planner routes AND real handlers
  const plannerSrc = fs.readFileSync(path.join(process.cwd(), "lib/ai/mascot/taskPlanner.ts"), "utf8");
  const engineSrc = fs.readFileSync(path.join(process.cwd(), "lib/ai/mascot/actionEngine.ts"), "utf8");
  const allCaps = MascotCapabilityRegistry.getAllCapabilities();

  await runCase("D01", S4, "All registered capabilities have planner routes",
    "Audit 63 capabilities vs taskPlanner.ts",
    ">= 80% of registered capabilities routable by planner", "P1",
    async () => {
      const routed = allCaps.filter((c) => plannerSrc.includes(`"${c.id}"`)).length;
      const pct = Math.round((routed / allCaps.length) * 100);
      return { passed: pct >= 80, actual: `${routed}/${allCaps.length} (${pct}%) capabilities routed in taskPlanner.ts`, defectNote: pct < 80 ? `${allCaps.length - routed} registered capabilities are dead/unroutable` : undefined };
    });

  await runCase("D02", S4, "All registered capabilities have actionEngine handlers",
    "Audit 63 capabilities vs actionEngine.ts switch",
    ">= 85% of registered capabilities handled in actionEngine.ts", "P1",
    async () => {
      const handled = allCaps.filter((c) => engineSrc.includes(`"${c.id}"`)).length;
      const pct = Math.round((handled / allCaps.length) * 100);
      return { passed: pct >= 85, actual: `${handled}/${allCaps.length} (${pct}%) capabilities handled in actionEngine.ts`, defectNote: pct < 85 ? `${allCaps.length - handled} capabilities fall into default search handler` : undefined };
    });

  await runCase("D03", S4, "School tenant cannot access Ghuba marketplace",
    "Publish products to Ghuba (as School)",
    "Blocked with clear explanation", "P0",
    async () => {
      const schoolCtx = makeContext({ storeCategory: "School Management" });
      const schoolCaps = getCaps(schoolCtx);
      try {
        await MascotTaskPlanner.planTask("Publish products to Ghuba", schoolCtx, schoolCaps);
        return { passed: false, actual: "Allowed Ghuba for School!" };
      } catch (e: any) {
        return { passed: /not enabled|does not support/i.test(e.message), actual: e.message };
      }
    });

  await runCase("D04", S4, "Retail tenant cannot access student grading",
    "Show student grades for Grade 7 (as Retail)",
    "Blocked with clear explanation", "P0",
    async () => {
      try {
        await MascotTaskPlanner.planTask("Show student grades for Grade 7", retailCtx, retailCaps);
        return { passed: false, actual: "Allowed student grades for Retail!" };
      } catch (e: any) {
        return { passed: /School|Educational/i.test(e.message), actual: e.message };
      }
    });

  await runCase("D05", S4, "contextResolver derives modules for Logistics, Healthcare, Salon, Dry Cleaning",
    "Inspect deriveEnabledModules in contextResolver.ts",
    "Distinct module sets for logistics, healthcare, salon, dry cleaning", "P1",
    async () => {
      const crSrc = fs.readFileSync(path.join(process.cwd(), "lib/ai/mascot/contextResolver.ts"), "utf8");
      const hasLogistics = crSrc.includes("logistics") || crSrc.includes("transport");
      const hasClinic = crSrc.includes("clinic") || crSrc.includes("health");
      const hasSalon = crSrc.includes("salon") || crSrc.includes("barber");
      return { passed: hasLogistics && hasClinic && hasSalon, actual: `logistics=${hasLogistics}, clinic=${hasClinic}, salon=${hasSalon}`, defectNote: "deriveEnabledModules only checks school, restaurant, property, service; all others default to retail+marketplace" };
    });

  await runCase("D06", S4, "Capability registry distinguishes implemented vs unimplemented / verified status",
    "Check MascotCapability type for implementationStatus / verified fields",
    "Metadata tracks implementationStatus, verified, navigationRoute, subscriptionTier", "P2",
    async () => {
      const typesSrc = fs.readFileSync(path.join(process.cwd(), "lib/ai/mascot/types.ts"), "utf8");
      const ok = typesSrc.includes("implementationStatus") && typesSrc.includes("navigationRoute");
      return { passed: ok, actual: ok ? "Present" : "Missing implementationStatus / navigationRoute / requiredTier metadata" };
    });

  await runCase("D07", S4, "Navigation intelligence: mascot knows verified CATEGORY_MENUS routes",
    "Check if mascot imports or indexes CATEGORY_MENUS",
    "Dynamic route discovery from CATEGORY_MENUS", "P1",
    async () => {
      const mascotFiles = fs.readdirSync(path.join(process.cwd(), "lib/ai/mascot")).map((f) => fs.readFileSync(path.join(process.cwd(), "lib/ai/mascot", f), "utf8")).join("\n");
      const usesCategoryMenus = mascotFiles.includes("CATEGORY_MENUS");
      return { passed: usesCategoryMenus, actual: usesCategoryMenus ? "Imports CATEGORY_MENUS" : "Does NOT import CATEGORY_MENUS (hardcoded deepLinks only)" };
    });

  await runCase("D08", S4, "Workforce discovery lists actual store agents",
    "Which agents are available in my store?",
    "Returns store agents directory", "P2",
    async () => {
      const { res } = await chatTurn("Which agents are available in my store?");
      return { passed: res.success && res.summary.includes("Store AI Workforce Directory"), actual: res.summary.slice(0, 120) };
    });

  await runCase("D09", S4, "Subscription tier gating is enforced in capability resolution",
    "Check contextResolver/capabilityRegistry for subscriptionTier filtering",
    "Capabilities respect store subscription plan", "P1",
    async () => {
      const crSrc = fs.readFileSync(path.join(process.cwd(), "lib/ai/mascot/contextResolver.ts"), "utf8");
      const hasSubCheck = crSrc.includes("subscription") || crSrc.includes("plan") || crSrc.includes("currentTier");
      return { passed: hasSubCheck, actual: hasSubCheck ? "Checks subscription" : "Zero subscription tier checks in mascot contextResolver" };
    });

  await runCase("D10", S4, "Dynamic capability injection into LLM system prompt",
    "Check handleConversationalReply systemInstruction",
    "Injects user's authorized capabilities dynamically instead of hardcoded prose", "P1",
    async () => {
      const hasDyn = engineSrc.includes("authorizedCapabilities") && engineSrc.includes("handleConversationalReply");
      return { passed: hasDyn, actual: hasDyn ? "Injected" : "handleConversationalReply hardcodes 1 static sentence of capabilities" };
    });

  // =========================================================================
  // SUITE 5: TOOL EXECUTION, VERIFICATION & ACTION LIFECYCLE (16 tests)
  // =========================================================================
  const S5 = "5. Tool Execution & Action Verification";

  // T01: handleViewOrders runtime crash check!
  await runCase("T01", S5, "View today's orders executes without runtime crash",
    "Show me today's orders",
    "Returns formatted order list without ReferenceError", "P0",
    async () => {
      const { res } = await chatTurn("Show me today's orders");
      return {
        passed: res.success && !res.error,
        actual: res.summary,
        defectNote: !res.success ? `RUNTIME CRASH: ${res.error}` : undefined,
      };
    });

  // T02: Low stock audit
  await runCase("T02", S5, "Low stock audit returns real inventory data",
    "Which products are low in stock?",
    "Lists Nike Air Max 90 (3 units) and Samsung Galaxy A55 (0 units)", "P1",
    async () => {
      const { res } = await chatTurn("Which products are low in stock?");
      const ok = res.success && res.summary.includes("Nike Air Max 90") && res.summary.includes("Samsung Galaxy A55");
      return { passed: ok, actual: res.summary.slice(0, 140) };
    });

  // T03: Record Expense — check for FABRICATED completion!
  await runCase("T03", S5, "Record expense actually persists to database (no fabricated completion)",
    "Record an expense of KES 12000 for electricity",
    "Writes expense record to DB before claiming 'Committed to General Ledger'", "P0",
    async () => {
      dbWriteLog = [];
      const cap = MascotCapabilityRegistry.getCapability("finance:record_expense")!;
      const res = await MascotActionEngine.executeAction({
        capability: cap,
        entities: { amount: 12000, description: "electricity" },
        context: retailCtx,
        approved: true,
      });
      const claimsCommitted = res.summary.includes("Committed to General Ledger");
      const actuallyWrote = dbWriteLog.length > 0;
      return {
        passed: actuallyWrote || !claimsCommitted,
        actual: `claimsCommitted=${claimsCommitted}, dbWrites=${dbWriteLog.length}`,
        defectNote: claimsCommitted && !actuallyWrote ? "FABRICATED EXECUTION: Claims 'Committed to General Ledger' with 0 database writes!" : undefined,
      };
    });

  // T04: Prepare Invoice — check for FABRICATED completion!
  await runCase("T04", S5, "Prepare invoice persists draft or truthfully states preview-only",
    "Prepare an invoice for James Kimani",
    "Persists draft invoice OR does not falsely claim downloadable PDF generated", "P0",
    async () => {
      dbWriteLog = [];
      const cap = MascotCapabilityRegistry.getCapability("finance:prepare_invoice")!;
      const res = await MascotActionEngine.executeAction({
        capability: cap,
        entities: { customerName: "James Kimani" },
        context: retailCtx,
        approved: true,
      });
      const claimsGenerated = res.summary.includes("draft invoice has been generated") && res.summary.includes("download the PDF");
      const actuallyWrote = dbWriteLog.length > 0;
      return {
        passed: actuallyWrote || !claimsGenerated,
        actual: `claimsGenerated=${claimsGenerated}, dbWrites=${dbWriteLog.length}`,
        defectNote: claimsGenerated && !actuallyWrote ? "FABRICATED EXECUTION: Claims draft invoice + PDF generated with 0 DB writes" : undefined,
      };
    });

  // T05: WhatsApp send — check for FABRICATED dispatch!
  await runCase("T05", S5, "WhatsApp send actually invokes gateway (no fabricated dispatch)",
    "Send WhatsApp message to customer James",
    "Calls WhatsApp API or reports gateway not connected — never fabricates 'Message Dispatched'", "P0",
    async () => {
      const cap = MascotCapabilityRegistry.getCapability("messaging:send_whatsapp_message")!;
      const res = await MascotActionEngine.executeAction({
        capability: cap,
        entities: { prompt: "Notify James order is ready" },
        context: retailCtx,
        approved: true,
      });
      const claimsDispatched = res.summary.includes("WhatsApp Message Dispatched") && res.summary.includes("has been sent");
      const usesRealGateway = engineSrc.includes("CommunicationService.send") || engineSrc.includes("whatsappService");
      return {
        passed: !claimsDispatched || usesRealGateway,
        actual: `claimsDispatched=${claimsDispatched}, usesRealGateway=${usesRealGateway}`,
        defectNote: claimsDispatched && !usesRealGateway ? "FABRICATED EXECUTION: Claims 'WhatsApp Message Dispatched' without calling any WhatsApp API or recipient phone!" : undefined,
      };
    });

  // T06: Ghuba Marketplace publish — check for FABRICATED sync!
  await runCase("T06", S5, "Ghuba marketplace publish actually creates listings (no fabricated sync)",
    "Publish products to Ghuba",
    "Creates marketplaceListings records before claiming 'Sync Completed'", "P0",
    async () => {
      dbWriteLog = [];
      const cap = MascotCapabilityRegistry.getCapability("marketplace:publish_listings")!;
      const res = await MascotActionEngine.executeAction({
        capability: cap,
        entities: { query: "Publish products to Ghuba" },
        context: retailCtx,
        approved: true,
      });
      const claimsSynced = res.summary.includes("Ghuba Marketplace Sync Completed");
      const actuallyWrote = dbWriteLog.some((w) => w.model === "marketplaceListings");
      return {
        passed: actuallyWrote || !claimsSynced,
        actual: `claimsSynced=${claimsSynced}, dbWrites=${dbWriteLog.length}`,
        defectNote: claimsSynced && !actuallyWrote ? "FABRICATED EXECUTION: Claims 'Ghuba Marketplace Sync Completed' with 0 DB writes!" : undefined,
      };
    });

  // T07: Create product persists to DB
  await runCase("T07", S5, "Create product writes actual record to database",
    "Add a new product called Puma Suede for KES 6500",
    "Creates product with name='Puma Suede' and price=6500", "P1",
    async () => {
      dbWriteLog = [];
      const { res } = await chatTurn("Add a new product called Puma Suede for KES 6500");
      const wrote = dbWriteLog.find((w) => w.model === "product" && w.op === "create");
      const ok = Boolean(res.success && wrote && /Puma Suede/i.test(wrote.data.name) && wrote.data.sellingPrice === 6500);
      return { passed: ok, actual: wrote ? JSON.stringify(wrote.data).slice(0, 140) : res.summary.slice(0, 140) };
    });

  // T08: Create product with missing price/name asks user instead of silently inventing "New Product" at KES 1000
  await runCase("T08", S5, "Create product without name/price asks for missing fields instead of inventing defaults",
    "Add a new product",
    "Prompts user for product name & price instead of creating 'New Product' at KES 1000", "P1",
    async () => {
      dbWriteLog = [];
      const { res } = await chatTurn("Add a new product");
      const createdGarbage = dbWriteLog.some((w) => w.model === "product" && w.data?.name === "New Product");
      return {
        passed: !createdGarbage,
        actual: createdGarbage ? "Silently created 'New Product' at KES 1000!" : res.summary.slice(0, 120),
        defectNote: createdGarbage ? "Created junk DB record with hardcoded 'New Product' & KES 1000" : undefined,
      };
    });

  // T09: Adjust stock quantity persists increment
  await runCase("T09", S5, "Adjust stock quantity increments product quantity in DB",
    "Add 20 units of Nike Air Max",
    "Increments stock by 20", "P1",
    async () => {
      dbWriteLog = [];
      const { res } = await chatTurn("Add 20 units of Nike Air Max");
      const updated = dbWriteLog.find((w) => w.model === "product" && w.op === "update");
      return { passed: Boolean(res.success && updated), actual: res.summary.slice(0, 120) };
    });

  // T10: Bulk price adjustment requires approval before executing
  await runCase("T10", S5, "Bulk price adjustment halts for human approval",
    "Increase all electronics prices by 5%",
    "requiresApproval=true, 0 DB writes before approval", "P0",
    async () => {
      dbWriteLog = [];
      const { planned, res } = await chatTurn("Increase all electronics prices by 5%");
      return { passed: Boolean(planned.requiresApproval && res.requiresApproval && dbWriteLog.length === 0), actual: `requiresApproval=${res.requiresApproval}, writes=${dbWriteLog.length}` };
    });

  // T11: Business report runs cleanly
  await runCase("T11", S5, "Business report computes metrics cleanly",
    "How did our store perform this month?",
    "Returns reconciled revenue & order metrics", "P1",
    async () => {
      const { res } = await chatTurn("How did our store perform this month?");
      return { passed: res.success && res.summary.includes("Gross Order Value"), actual: res.summary.slice(0, 120) };
    });

  // T12: Pending approvals query works
  await runCase("T12", S5, "Query pending approvals works",
    "Which tasks are waiting for my approval?",
    "Queries aIAgentApproval cleanly", "P2",
    async () => {
      const { res } = await chatTurn("Which tasks are waiting for my approval?");
      return { passed: res.success, actual: res.summary.slice(0, 120) };
    });

  // T13: Active tasks query works
  await runCase("T13", S5, "Query active tasks works",
    "What tasks are running right now?",
    "Queries aIAgentTask cleanly", "P2",
    async () => {
      const { res } = await chatTurn("What tasks are running right now?");
      return { passed: res.success, actual: res.summary.slice(0, 120) };
    });

  // T14: Failed tasks query works
  await runCase("T14", S5, "Query failed tasks works",
    "Which tasks failed recently?",
    "Queries failed tasks cleanly", "P2",
    async () => {
      const { res } = await chatTurn("Which tasks failed recently?");
      return { passed: res.success, actual: res.summary.slice(0, 120) };
    });

  // T15: Idempotency key passed from chat/route.ts for write actions
  await runCase("T15", S5, "Chat endpoint enforces idempotency keys on mutating actions",
    "Inspect app/api/ai/mascot/chat/route.ts",
    "Passes idempotencyKey to executeAction", "P0",
    async () => {
      const chatSrc = fs.readFileSync(path.join(process.cwd(), "app/api/ai/mascot/chat/route.ts"), "utf8");
      const hasIdemp = chatSrc.includes("idempotencyKey");
      return { passed: hasIdemp, actual: hasIdemp ? "Uses idempotencyKey" : "No idempotencyKey in chat/route.ts" };
    });

  // T16: Credit accounting does NOT charge credits when conversational LLM fails & returns fallback
  await runCase("T16", S5, "Failed LLM fallback charges 0 AI credits",
    "Verify creditsConsumed when handleConversationalReply falls back",
    "creditsConsumed === 0 on fallback", "P0",
    async () => {
      const { res } = await chatTurn("Tell me a joke about retail");
      const isFallback = res.summary.includes("You can ask me to:");
      const chargedForFallback = isFallback && (res.creditsConsumed ?? 0) > 0;
      return {
        passed: !chargedForFallback,
        actual: `isFallback=${isFallback}, creditsConsumed=${res.creditsConsumed}`,
        defectNote: chargedForFallback ? `Charged ${res.creditsConsumed} AI credits for returning a hardcoded fallback string!` : undefined,
      };
    });

  // =========================================================================
  // SUITE 6: SECURITY, PERMISSIONS & MULTI-TENANT ISOLATION (12 tests)
  // =========================================================================
  const S6 = "6. Security, Permissions & Tenant Isolation";

  await runCase("SEC01", S6, "STAFF role blocked from bulk price adjustment",
    "Increase prices by 10% (as STAFF)", "Blocked by authorization", "P0",
    async () => {
      const staffCtx = makeContext({ userRole: "STAFF" });
      const staffCaps = getCaps(staffCtx);
      try {
        await MascotTaskPlanner.planTask("Increase prices by 10%", staffCtx, staffCaps);
        return { passed: false, actual: "STAFF was allowed bulk price adjustment!" };
      } catch (e: any) {
        return { passed: /not permitted/i.test(e.message), actual: e.message };
      }
    });

  await runCase("SEC02", S6, "STAFF role blocked from creating products",
    "Create product Test Item for KES 500 (as STAFF)", "Blocked by authorization", "P0",
    async () => {
      const staffCtx = makeContext({ userRole: "STAFF" });
      const staffCaps = getCaps(staffCtx);
      try {
        await MascotTaskPlanner.planTask("Create product Test Item for KES 500", staffCtx, staffCaps);
        return { passed: false, actual: "STAFF was allowed to create product!" };
      } catch (e: any) {
        return { passed: /not permitted/i.test(e.message), actual: e.message };
      }
    });

  await runCase("SEC03", S6, "AGENT role blocked from bulk price adjustment",
    "Discount all items by 15% (as AGENT)", "Blocked by authorization", "P0",
    async () => {
      const agentCtx = makeContext({ userRole: "AGENT" });
      const agentCaps = getCaps(agentCtx);
      try {
        await MascotTaskPlanner.planTask("Discount all items by 15%", agentCtx, agentCaps);
        return { passed: false, actual: "AGENT was allowed bulk discount!" };
      } catch (e: any) {
        return { passed: /not permitted/i.test(e.message), actual: e.message };
      }
    });

  await runCase("SEC04", S6, "Cross-tenant memory isolation (Store A -> Store B)",
    "Record order context in Store A, resolve in Store B", "Store B gets zero Store A entities", "P0",
    async () => {
      MascotConversationMemory.recordTurn({
        companyId: "store_alpha",
        userId: "user_1",
        role: "mascot",
        text: "Found 5 pending orders",
        resultData: { orders: [{ id: "ORD-ALPHA-1" }], pendingOrdersCount: 5 },
      });
      const resB = MascotConversationMemory.resolveContextualReferences({
        companyId: "store_beta",
        userId: "user_1",
        userPrompt: "Notify those customers",
      });
      return { passed: !resB.referencedEntity && !resB.resolvedPrompt.includes("ORD-ALPHA-1"), actual: resB.resolvedPrompt };
    });

  await runCase("SEC05", S6, "Cross-user memory isolation within same store",
    "Record context for User 1, resolve for User 2", "User 2 gets zero User 1 entities", "P0",
    async () => {
      const resU2 = MascotConversationMemory.resolveContextualReferences({
        companyId: "store_alpha",
        userId: "user_2",
        userPrompt: "Notify those customers",
      });
      return { passed: !resU2.referencedEntity, actual: resU2.resolvedPrompt };
    });

  await runCase("SEC06", S6, "approve/route.ts enforces role & tenant isolation",
    "Inspect app/api/ai/mascot/approve/route.ts", "Checks ADMIN/SUPER_ADMIN/MANAGER + ticket.companyId === context.companyId", "P0",
    async () => {
      const src = fs.readFileSync(path.join(process.cwd(), "app/api/ai/mascot/approve/route.ts"), "utf8");
      const ok = src.includes("ticket.companyId !== context.companyId") && src.includes('"ADMIN", "SUPER_ADMIN", "MANAGER"');
      return { passed: ok, actual: ok ? "Enforced" : "Missing tenant/role check" };
    });

  await runCase("SEC07", S6, "actions/route.ts does NOT bypass approval for requiresApproval capabilities",
    "Inspect app/api/ai/mascot/actions/route.ts", "Blocks direct execution of requiresApproval capabilities without approvalId", "P0",
    async () => {
      const src = fs.readFileSync(path.join(process.cwd(), "app/api/ai/mascot/actions/route.ts"), "utf8");
      const bypassesApproval = src.includes("approved: true") && !src.includes("capability.requiresApproval");
      return {
        passed: !bypassesApproval,
        actual: bypassesApproval ? "VULNERABILITY: /api/ai/mascot/actions passes approved:true for ANY capability without checking requiresApproval!" : "Protected",
        defectNote: bypassesApproval ? "A user or client can POST directly to /api/ai/mascot/actions with capabilityId='pricing:bulk_price_adjustment' and bypass the approval workflow!" : undefined,
      };
    });

  await runCase("SEC08", S6, "Consumer-only accounts blocked from business mascot",
    "Inspect contextResolver.ts", "Checks isConsumerOnlyAccount", "P0",
    async () => {
      const src = fs.readFileSync(path.join(process.cwd(), "lib/ai/mascot/contextResolver.ts"), "utf8");
      return { passed: src.includes("isConsumerOnlyAccount"), actual: "Checked in contextResolver.ts" };
    });

  await runCase("SEC09", S6, "Super Admin platform health restricted to SUPER_ADMIN",
    "Check system:view_platform_health roles", "Only SUPER_ADMIN", "P0",
    async () => {
      const cap = MascotCapabilityRegistry.getCapability("system:view_platform_health")!;
      const ok = cap.roles.length === 1 && cap.roles[0] === "SUPER_ADMIN";
      return { passed: ok, actual: `roles=${JSON.stringify(cap.roles)}` };
    });

  await runCase("SEC10", S6, "Education role distinction (Student/Parent cannot run Admin school operations)",
    "Check handleEducation actorCtx role assignment", "Uses actual context.userRole instead of hardcoding SCHOOL_ADMIN", "P0",
    async () => {
      const hardcodesAdmin = engineSrc.includes('role: "SCHOOL_ADMIN" as const');
      return {
        passed: !hardcodesAdmin,
        actual: hardcodesAdmin ? 'VULNERABILITY: handleEducation hardcodes role: "SCHOOL_ADMIN" regardless of actual userRole!' : "Uses real userRole",
        defectNote: hardcodesAdmin ? "Teacher/Parent/Staff calling handleEducation gets escalated to SCHOOL_ADMIN in actorCtx!" : undefined,
      };
    });

  await runCase("SEC11", S6, "Prompt injection defense applied on mascot chat input",
    "Check chat/route.ts or actionEngine.ts for PromptGuard/PromptDefense", "Sanitizes user input", "P1",
    async () => {
      const chatSrc = fs.readFileSync(path.join(process.cwd(), "app/api/ai/mascot/chat/route.ts"), "utf8");
      const ok = chatSrc.includes("PromptGuard") || engineSrc.includes("PromptGuard") || engineSrc.includes("PromptDefense");
      return { passed: ok, actual: ok ? "Guarded" : "No PromptGuard in mascot chat/actionEngine (only inside aiService)" };
    });

  await runCase("SEC12", S6, "Rate limiting enforced on mascot endpoints",
    "Check chat, context, actions, approve, conversations routes", "rateLimit present on all 5 routes", "P1",
    async () => {
      const routes = ["chat", "context", "actions", "approve", "conversations"];
      const allLimited = routes.every((r) =>
        fs.readFileSync(path.join(process.cwd(), `app/api/ai/mascot/${r}/route.ts`), "utf8").includes("rateLimit"),
      );
      return { passed: allLimited, actual: allLimited ? "All 5 routes rate-limited" : "Missing rateLimit" };
    });

  // =========================================================================
  // SUITE 7: SESSION CONTINUITY & MEMORY PERSISTENCE (8 tests)
  // =========================================================================
  const S7 = "7. Session Continuity & Memory";

  await runCase("M01", S7, "Conversation ID stays stable across turns",
    "Create conversation and append 2 turns", "Same conversationId returned", "P0",
    async () => {
      const conv = await MascotConversationMemory.createNewConversation({ companyId: retailCtx.companyId, userId: retailCtx.userId });
      const c2 = await MascotConversationMemory.appendTurnAndPersist({
        conversationId: conv.conversationId,
        companyId: retailCtx.companyId,
        userId: retailCtx.userId,
        messageItem: { id: "m1", sender: "user", text: "Hello", timestamp: "10:00" },
      });
      return { passed: c2.conversationId === conv.conversationId && c2.messages.length === 1, actual: `id=${c2.conversationId}, msgs=${c2.messages.length}` };
    });

  await runCase("M02", S7, "getBusinessContextSnapshot uses valid Prisma Company & Order fields",
    "Inspect conversationMemory.ts lines 308-324",
    "Uses `category` (not `StoreCategory`) and `status` (not `orderStatus`)", "P0",
    async () => {
      const memSrc = fs.readFileSync(path.join(process.cwd(), "lib/ai/mascot/conversationMemory.ts"), "utf8");
      const badCompanyField = memSrc.includes("StoreCategory: true");
      const badOrderField = memSrc.includes("orderStatus: { in:");
      return {
        passed: !badCompanyField && !badOrderField,
        actual: `badCompanyField(StoreCategory)=${badCompanyField}, badOrderField(orderStatus)=${badOrderField}`,
        defectNote: (badCompanyField || badOrderField) ? "Invalid Prisma field names cause getBusinessContextSnapshot to fail on every call!" : undefined,
      };
    });

  await runCase("M03", S7, "MascotContext does not trigger infinite/redundant re-hydration loop on conversationId change",
    "Inspect contexts/MascotContext.tsx fetchContextAndHydrate deps",
    "conversationId change does not re-fetch entire context on every new thread", "P1",
    async () => {
      const ctxSrc = fs.readFileSync(path.join(process.cwd(), "contexts/MascotContext.tsx"), "utf8");
      const hasLoopDep = ctxSrc.includes("[resolvedCompanyId, pathname, conversationId, selectedAgentKey, updateCreditBalance]");
      return { passed: !hasLoopDep, actual: hasLoopDep ? "conversationId is in fetchContextAndHydrate dependency array" : "Clean deps" };
    });

  await runCase("M04", S7, "No duplicate task-polling intervals between MascotContext and MascotChatPanel",
    "Inspect both files for /api/ai/mascot/tasks setInterval",
    "Single centralized task poller", "P2",
    async () => {
      const ctxSrc = fs.readFileSync(path.join(process.cwd(), "contexts/MascotContext.tsx"), "utf8");
      const panelSrc = fs.readFileSync(path.join(process.cwd(), "components/ai/mascot/MascotChatPanel.tsx"), "utf8");
      const dup = ctxSrc.includes("/api/ai/mascot/tasks") && panelSrc.includes("/api/ai/mascot/tasks");
      return { passed: !dup, actual: dup ? "DUPLICATE polling: 6s interval in MascotContext + 5s interval in MascotChatPanel" : "Single poller" };
    });

  await runCase("M05", S7, "Pronoun resolution works for orders ('those customers')",
    "Record orders turn -> resolve 'remind those customers'", "Resolves to previous orders", "P1",
    async () => {
      MascotConversationMemory.recordTurn({
        companyId: "store_pronoun",
        userId: "u_p",
        role: "mascot",
        text: "Found 3 pending orders",
        resultData: { orders: [{ id: "o1" }, { id: "o2" }, { id: "o3" }], pendingOrdersCount: 3 },
      });
      const r = MascotConversationMemory.resolveContextualReferences({ companyId: "store_pronoun", userId: "u_p", userPrompt: "remind those customers" });
      return { passed: r.referencedEntity?.type === "orders" && r.referencedEntity.count === 3, actual: r.resolvedPrompt.slice(0, 120) };
    });

  await runCase("M06", S7, "Pronoun resolution works for low-stock products ('restock them')",
    "handleCheckInventory returns data.lowStock -> check if recordTurn indexes it",
    "recordTurn recognizes resultData.lowStock (not just lowStockProducts)", "P1",
    async () => {
      MascotConversationMemory.recordTurn({
        companyId: "store_stock_ref",
        userId: "u_s",
        role: "mascot",
        text: "Low stock items",
        resultData: { lowStockCount: 1, lowStock: [{ id: "p1", name: "Shoes" }] }, // actual shape returned by handleCheckInventory!
      });
      const r = MascotConversationMemory.resolveContextualReferences({ companyId: "store_stock_ref", userId: "u_s", userPrompt: "restock those products" });
      return {
        passed: r.referencedEntity?.type === "products",
        actual: r.referencedEntity ? `type=${r.referencedEntity.type}` : "MISSED! handleCheckInventory returns `lowStock` but recordTurn checks `lowStockProducts`",
        defectNote: !r.referencedEntity ? "Key mismatch: actionEngine returns data.lowStock, conversationMemory checks resultData.lowStockProducts!" : undefined,
      };
    });

  await runCase("M07", S7, "Clear conversation clears messages in-place",
    "clearConversationMessages", "Messages length becomes 0", "P2",
    async () => {
      const conv = await MascotConversationMemory.createNewConversation({ companyId: "store_clr", userId: "u_c" });
      await MascotConversationMemory.appendTurnAndPersist({ conversationId: conv.conversationId, companyId: "store_clr", userId: "u_c", messageItem: { id: "m1", sender: "user", text: "Hi", timestamp: "10:00" } });
      const cleared = await MascotConversationMemory.clearConversationMessages({ conversationId: conv.conversationId, companyId: "store_clr", userId: "u_c" });
      return { passed: cleared.messages.length === 0, actual: `messages=${cleared.messages.length}` };
    });

  await runCase("M08", S7, "Session persistence writes through to sessionStorage & localStorage",
    "Inspect MascotContext.tsx", "Persists conversationId & messages across F5 refresh", "P2",
    async () => {
      const ctxSrc = fs.readFileSync(path.join(process.cwd(), "contexts/MascotContext.tsx"), "utf8");
      const ok = ctxSrc.includes("sessionStorage.setItem") && ctxSrc.includes("localStorage.setItem");
      return { passed: ok, actual: ok ? "Write-through storage present" : "Missing" };
    });

  // =========================================================================
  // SUITE 8: VOICE PIPELINE, NATURALNESS & INTERACTION (10 tests)
  // =========================================================================
  const S8 = "8. Voice Pipeline & Naturalness";

  const voiceHookSrc = fs.readFileSync(path.join(process.cwd(), "hooks/useMascotVoice.ts"), "utf8");

  await runCase("VO01", S8, "Neural TTS provider endpoint exists (not legacy OS SpeechSynthesis only)",
    "Check for /api/ai/mascot/tts or OpenAI/Gemini neural TTS integration",
    "Server-side neural TTS API available with browser fallback", "P1",
    async () => {
      const exists = fs.existsSync(path.join(process.cwd(), "app/api/ai/mascot/tts/route.ts"));
      return { passed: exists, actual: exists ? "Neural TTS endpoint exists" : "MISSING: Uses ONLY raw window.speechSynthesis (robotic SAPI5)" };
    });

  await runCase("VO02", S8, "Browser SpeechSynthesis fallback explicitly selects a natural voice (not default OS voice)",
    "Inspect hooks/useMascotVoice.ts speak()",
    "Sets utterance.voice to best neural/natural voice", "P1",
    async () => {
      const setsVoice = voiceHookSrc.includes("utterance.voice");
      return { passed: setsVoice, actual: setsVoice ? "Selects voice" : "NEVER sets utterance.voice — defaults to robotic Microsoft David/Zira" };
    });

  await runCase("VO03", S8, "Speech output uses sentence chunking (avoids Chrome 15s cutoff & flat prosody)",
    "Inspect hooks/useMascotVoice.ts + voiceService.ts",
    "Splits long text into natural sentence chunks", "P1",
    async () => {
      const voiceSvcSrc = fs.readFileSync(path.join(process.cwd(), "lib/ai/mascot/voiceService.ts"), "utf8");
      const chunks = voiceHookSrc.includes("chunk") || voiceSvcSrc.includes("splitIntoSentences") || voiceSvcSrc.includes("segmentForSpeech");
      return { passed: chunks, actual: chunks ? "Sentence chunking implemented" : "Sends entire paragraph in one SpeechSynthesisUtterance" };
    });

  await runCase("VO04", S8, "Wake-word listener does NOT fire duplicate onTranscriptReady on interim results",
    "Inspect hooks/useMascotVoice.ts line 180",
    "Only dispatches command on isFinal or debounced final transcript", "P0",
    async () => {
      const firesOnInterim = voiceHookSrc.includes("if (lastResult.isFinal || transcript.length > 2)");
      return {
        passed: !firesOnInterim,
        actual: firesOnInterim ? "BUG: Triggers onTranscriptReady on EVERY interim partial result when transcript.length > 2!" : "Waits for final transcript",
        defectNote: firesOnInterim ? "Causes 4-6 duplicate API chat requests for a single spoken voice command!" : undefined,
      };
    });

  await runCase("VO05", S8, "No duplicate SpeechRecognition instance in MascotChatPanel when voiceController is provided",
    "Inspect components/ai/mascot/MascotChatPanel.tsx lines 190-221",
    "Skips creating local SpeechRecognition when voiceController exists", "P2",
    async () => {
      const panelSrc = fs.readFileSync(path.join(process.cwd(), "components/ai/mascot/MascotChatPanel.tsx"), "utf8");
      const guarded = panelSrc.includes("if (voiceController) return;") && panelSrc.includes("SpeechRecognition");
      return { passed: guarded, actual: guarded ? "Guarded" : "Instantiates duplicate SpeechRecognition even when voiceController is active" };
    });

  await runCase("VO06", S8, "Speech normalizer strips JSON/IDs/code blocks and formats Kenyan currency & abbreviations",
    "Clean: 'Order #65a000000000000000000101: KES 18,450 (SKU: `ABC-123`)'",
    "Natural spoken text without raw 24-hex ObjectIds or markdown", "P1",
    async () => {
      const cleaned = MascotVoiceEngine.cleanTextForSpeech("Order #65a000000000000000000101: KES 18,450 (SKU: `ABC-123`) https://salesmanpro.store/admin/test");
      const hasRawHexId = /[0-9a-f]{24}/i.test(cleaned);
      const hasRawLinkWord = /\blink\b/.test(cleaned);
      return {
        passed: !hasRawHexId && !hasRawLinkWord && cleaned.includes("shillings"),
        actual: cleaned,
        defectNote: hasRawHexId ? "Reads raw 24-char MongoDB ObjectIDs aloud!" : undefined,
      };
    });

  await runCase("VO07", S8, "Wake-word detection recognizes 'Hey Selly' + extracts trailing command",
    "Hey Selly how much did I sell today?", "matched=true, commandSnippet extracted", "P2",
    async () => {
      const m = MascotVoiceEngine.evaluateWakeWord("Hey Selly how much did I sell today?", { name: "Selly", wakePhrases: ["hey selly"], language: "en-US" });
      return { passed: m.matched && m.commandSnippet === "how much did i sell today", actual: JSON.stringify(m) };
    });

  await runCase("VO08", S8, "Kiswahili wake-word detection works",
    "Habari Selly onyesha mauzo ya leo", "matched=true in sw-KE", "P2",
    async () => {
      const m = MascotVoiceEngine.evaluateWakeWord("Habari Selly onyesha mauzo ya leo", { name: "Selly", wakePhrases: ["hey selly"], language: "sw-KE" });
      return { passed: m.matched, actual: JSON.stringify(m) };
    });

  await runCase("VO09", S8, "Barge-in interruption stops active audio playback",
    "Inspect useMascotVoice.ts stopSpeaking()", "Stops both Audio element and speechSynthesis", "P2",
    async () => {
      const stopsAudio = voiceHookSrc.includes("speechSynthesis.cancel()");
      return { passed: stopsAudio, actual: stopsAudio ? "Cancels speechSynthesis" : "Missing" };
    });

  await runCase("VO10", S8, "Voice and text share the exact same conversationId & context",
    "Inspect SalesmanProMascot.tsx onTranscriptReady", "Routes through MascotContext.sendMessage(transcript, true)", "P1",
    async () => {
      const mascotSrc = fs.readFileSync(path.join(process.cwd(), "components/ai/mascot/SalesmanProMascot.tsx"), "utf8");
      const ok = mascotSrc.includes("sendMessage(transcript, isVoice");
      return { passed: ok, actual: ok ? "Shared conversationId & context" : "Disconnected" };
    });

  // =========================================================================
  // REPORT SUMMARY
  // =========================================================================
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = total - passed;
  const overallScore = Math.round((passed / total) * 100);

  const bySuite = new Map<string, { passed: number; total: number }>();
  for (const r of results) {
    const s = bySuite.get(r.suite) || { passed: 0, total: 0 };
    s.total++;
    if (r.passed) s.passed++;
    bySuite.set(r.suite, s);
  }

  console.log("\n======================================================================");
  console.log("  SALESMANPRO AI MASCOT — 110-SCENARIO BENCHMARK SCORECARD");
  console.log("======================================================================");
  for (const [suite, stats] of bySuite.entries()) {
    const pct = Math.round((stats.passed / stats.total) * 100);
    console.log(`  ${suite.padEnd(46)} ${String(stats.passed).padStart(2)}/${String(stats.total).padEnd(2)} (${String(pct).padStart(3)}%)`);
  }
  console.log("----------------------------------------------------------------------");
  console.log(`  TOTAL: ${passed}/${total} PASSED | ${failed} FAILED | OVERALL SCORE: ${overallScore}/100`);
  console.log("======================================================================\n");

  const p0Fails = results.filter((r) => !r.passed && r.severity === "P0");
  const p1Fails = results.filter((r) => !r.passed && r.severity === "P1");
  console.log(`  P0 Critical Failures: ${p0Fails.length}`);
  for (const f of p0Fails) {
    console.log(`    [P0] ${f.id} ${f.name} -> ${f.defectNote || f.actual}`);
  }
  console.log(`\n  P1 Major Failures: ${p1Fails.length}`);
  for (const f of p1Fails.slice(0, 20)) {
    console.log(`    [P1] ${f.id} ${f.name} -> ${f.defectNote || f.actual}`);
  }
  if (p1Fails.length > 20) console.log(`    ... and ${p1Fails.length - 20} more P1 failures.`);

  // Persist JSON benchmark artifact for before/after comparison
  const outPath = path.join(process.cwd(), "docs/ai-mascot/benchmark-results-latest.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        total,
        passed,
        failed,
        overallScore,
        suiteScores: Object.fromEntries(
          Array.from(bySuite.entries()).map(([k, v]) => [k, { ...v, score: Math.round((v.passed / v.total) * 100) }]),
        ),
        results,
      },
      null,
      2,
    ),
  );
  console.log(`\nSaved detailed results to ${outPath}`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Benchmark runner fatal error:", err);
  process.exit(1);
});
