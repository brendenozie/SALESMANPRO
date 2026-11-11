/**
 * tests/ai-mascot-voice-intelligence.test.ts
 *
 * Comprehensive Verification Suite for SalesmanPro AI Mascot:
 * Voice Activation, Multi-Turn Intelligence, 3-Layer Memory, Universal Tool Engine,
 * Task Lifecycle Integration, Multi-Tenancy, and Cross-Platform Execution.
 */

import { MascotVoiceEngine } from "../lib/ai/mascot/voiceService";
import { MascotConversationMemory } from "../lib/ai/mascot/conversationMemory";
import { MascotTaskPlanner } from "../lib/ai/mascot/taskPlanner";
import { MASCOT_CAPABILITY_REGISTRY } from "../lib/ai/mascot/capabilityRegistry";
import { MascotCrossPlatformAdapter } from "../lib/ai/mascot/crossPlatformAdapter";
import { DEFAULT_MASCOT_SETTINGS } from "../lib/ai/mascot/settingsService";
import { MascotContext, MascotCapability } from "../lib/ai/mascot/types";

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
  console.log("  SALESMANPRO AI MASCOT VOICE, INTELLIGENCE & TOOL ENGINE TEST SUITE ");
  console.log("=====================================================================\n");

  // -------------------------------------------------------------------------
  // 1. DYNAMIC WAKE-WORD DETECTION & COMMAND PARSING
  // -------------------------------------------------------------------------
  console.log("[Group 1] Dynamic Wake-Word Detection & Greeting Extraction");
  const testSettings = {
    name: "Selly",
    wakePhrases: ["hey selly", "hi selly", "okay selly", "selly", "hey mascot"],
    language: "en-US",
  };

  const match1 = MascotVoiceEngine.evaluateWakeWord("Hey Selly", testSettings);
  assert(match1.matched && match1.phraseMatched === "hey selly", "Matches exact wake phrase 'Hey Selly'");

  const match2 = MascotVoiceEngine.evaluateWakeWord("Hey Selly how many orders do I have today?", testSettings);
  assert(
    match2.matched && match2.commandSnippet === "how many orders do i have today",
    "Separates wake phrase and trailing command in same breath ('how many orders do i have today')"
  );

  const match3 = MascotVoiceEngine.evaluateWakeWord("Okay Selly show me low stock items", testSettings);
  assert(
    match3.matched && match3.commandSnippet === "show me low stock items",
    "Matches alternate phrase 'Okay Selly' with command extraction"
  );

  // Phonetic Speech-to-Text Fallbacks (Chrome mishearing 'Selly' as 'Sally' or 'Celly')
  const matchPhonetic1 = MascotVoiceEngine.evaluateWakeWord("Hey Sally", testSettings);
  assert(matchPhonetic1.matched, "Recognizes phonetic transcription variant 'Hey Sally'");

  const matchPhonetic2 = MascotVoiceEngine.evaluateWakeWord("Sally what are my sales today?", testSettings);
  assert(
    matchPhonetic2.matched && matchPhonetic2.commandSnippet === "what are my sales today",
    "Recognizes phonetic variant 'Sally' with trailing command extraction"
  );

  const matchPhonetic3 = MascotVoiceEngine.evaluateWakeWord("Okay Celly show me inventory", testSettings);
  assert(
    matchPhonetic3.matched && matchPhonetic3.commandSnippet === "show me inventory",
    "Recognizes phonetic variant 'Okay Celly' with trailing command extraction"
  );

  const match4 = MascotVoiceEngine.evaluateWakeWord("Good morning everyone", testSettings);
  assert(!match4.matched, "Ignores unrelated speech ('Good morning everyone')");

  // Custom mascot name
  const customSettings = {
    name: "Juma",
    wakePhrases: ["hey juma", "hi juma", "juma"],
    language: "en-US",
  };
  const matchCustom = MascotVoiceEngine.evaluateWakeWord("Hey Juma update price of milk", customSettings);
  assert(
    matchCustom.matched && matchCustom.commandSnippet === "update price of milk",
    "Dynamically honors custom configured mascot name 'Juma'"
  );

  // Multilingual / Kiswahili wake words
  const swahiliSettings = {
    name: "Selly",
    wakePhrases: ["habari selly", "mambo selly", "hey selly"],
    language: "sw-KE",
  };
  const matchSwahili = MascotVoiceEngine.evaluateWakeWord("Habari Selly mauzo ya leo ni kiasi gani?", swahiliSettings);
  assert(
    matchSwahili.matched && matchSwahili.commandSnippet?.includes("mauzo ya leo"),
    "Recognizes Kiswahili wake phrase ('Habari Selly') and extracts Swahili command"
  );

  // -------------------------------------------------------------------------
  // 2. TEXT-TO-SPEECH NORMALIZATION & CLEANUP
  // -------------------------------------------------------------------------
  console.log("\n[Group 2] Multilingual Speech Normalization & Natural Pronunciation");
  const rawMarkdown = "You have **6 orders** pending for *KES 14,500*! Check [details](https://salesmanpro.com)";
  const cleanTTS = MascotVoiceEngine.cleanTextForSpeech(rawMarkdown);
  assert(!cleanTTS.includes("**") && !cleanTTS.includes("*"), "Strips markdown asterisks for smooth TTS playback");
  assert(!cleanTTS.includes("https://"), "Replaces web URLs with readable label");
  assert(cleanTTS.includes("14,500 shillings"), "Expands KES into natural 'shillings' pronunciation");

  const greetingEn = MascotVoiceEngine.getContextualGreeting("Selly", "en-US");
  assert(greetingEn.includes("Selly"), "Contextual English greeting includes mascot name");

  const greetingSw = MascotVoiceEngine.getContextualGreeting("Selly", "sw-KE");
  assert(greetingSw.includes("Habari") || greetingSw.includes("Naitwa Selly"), "Contextual Swahili greeting formats properly");

  // -------------------------------------------------------------------------
  // 3. 3-LAYER CONTEXTUAL MEMORY & PRONOUN RESOLUTION
  // -------------------------------------------------------------------------
  console.log("\n[Group 3] 3-Tier Multi-Tenant Contextual Memory & Pronoun Resolution");
  const tenantA = "comp_store_alpha_001";
  const tenantB = "comp_store_beta_002";
  const user1 = "usr_manager_01";

  // Turn 1: User asks for pending orders
  MascotConversationMemory.recordTurn({
    companyId: tenantA,
    userId: user1,
    role: "user",
    text: "Which orders haven't been delivered?",
  });

  // Turn 2: Mascot responds with 6 pending orders
  MascotConversationMemory.recordTurn({
    companyId: tenantA,
    userId: user1,
    role: "mascot",
    text: "You have 6 orders awaiting fulfillment.",
    intent: "check_pending_orders",
    resultData: {
      orders: [
        { id: "ord_101", customer: "Alice" },
        { id: "ord_102", customer: "Bob" },
        { id: "ord_103", customer: "Charlie" },
        { id: "ord_104", customer: "David" },
        { id: "ord_105", customer: "Eve" },
        { id: "ord_106", customer: "Frank" },
      ],
      pendingOrdersCount: 6,
    },
  });

  // Turn 3: User says: "Notify those customers"
  const resolved = MascotConversationMemory.resolveContextualReferences({
    companyId: tenantA,
    userId: user1,
    userPrompt: "Notify those customers",
  });

  assert(
    resolved.referencedEntity?.type === "orders",
    "Layer A Memory identifies entity type as 'orders'"
  );
  assert(
    resolved.referencedEntity?.ids?.length === 6,
    "Layer A Memory maps 'those customers' to the 6 pending orders from previous turn"
  );
  assert(
    resolved.resolvedPrompt.includes("Context: targeting customers of the 6 pending orders"),
    "Enriches user prompt with unambiguous context without guessing"
  );

  // Tenant Boundary Check: Tenant B must NEVER see Tenant A's conversational references
  const tenantBResolved = MascotConversationMemory.resolveContextualReferences({
    companyId: tenantB,
    userId: "usr_other_99",
    userPrompt: "Notify those customers",
  });
  assert(
    tenantBResolved.referencedEntity === undefined,
    "Strict Tenant Isolation: Tenant B cannot access Tenant A's conversational references"
  );

  // -------------------------------------------------------------------------
  // 4. TASK LIFECYCLE ASSISTANT COMMANDS
  // -------------------------------------------------------------------------
  console.log("\n[Group 4] Voice & Assistant Task Lifecycle Management");
  const dummyContext: MascotContext = {
    userId: "usr_test_01",
    userEmail: "test@example.com",
    userName: "Owner",
    userRole: "ADMIN",
    companyId: tenantA,
    companyName: "Alpha Store",
    storeSlug: "alpha-store",
    storeCategory: "general",
    currentPath: "/admin/alpha-store/dashboard",
    enabledModules: ["products", "orders", "inventory", "finance", "system"],
    aiCreditBalance: 50.0,
    mascotEnabled: true,
    isSuperAdmin: false,
    isPlatformScope: false,
  };

  const authorizedCaps = MASCOT_CAPABILITY_REGISTRY.filter((c) =>
    c.roles.includes("ADMIN")
  );

  const planActiveTasks = await MascotTaskPlanner.planTask(
    "Hey Selly, what tasks are you currently handling?",
    dummyContext,
    authorizedCaps
  );
  assert(planActiveTasks.intent === "query_active_tasks", "Parses 'what tasks are you currently handling?' into query_active_tasks");

  const planPause = await MascotTaskPlanner.planTask(
    "Pause the report",
    dummyContext,
    authorizedCaps
  );
  assert(planPause.intent === "pause_task", "Parses 'Pause the report' into pause_task");

  const planResume = await MascotTaskPlanner.planTask(
    "Resume the previous task",
    dummyContext,
    authorizedCaps
  );
  assert(planResume.intent === "resume_task", "Parses 'Resume the previous task' into resume_task");

  const planCancel = await MascotTaskPlanner.planTask(
    "Stop the current task",
    dummyContext,
    authorizedCaps
  );
  assert(planCancel.intent === "cancel_task", "Parses 'Stop the current task' into cancel_task");

  const planFailed = await MascotTaskPlanner.planTask(
    "Why did the task fail?",
    dummyContext,
    authorizedCaps
  );
  assert(planFailed.intent === "query_failed_tasks", "Parses 'Why did the task fail?' into query_failed_tasks");

  // -------------------------------------------------------------------------
  // 5. UNIVERSAL ACTION ENGINE & CAPABILITY REGISTRY COVERAGE
  // -------------------------------------------------------------------------
  console.log("\n[Group 5] Universal Tool Engine & Domain Capabilities Coverage");
  const domains = [
    "products",
    "inventory",
    "orders",
    "pricing",
    "finance",
    "marketing",
    "messaging",
    "website",
    "marketplace",
    "education",
    "system",
  ];

  domains.forEach((dom) => {
    const capsInDomain = MASCOT_CAPABILITY_REGISTRY.filter((c) => c.module === dom);
    assert(capsInDomain.length > 0, `Capability registry has registered tools for '${dom}' (${capsInDomain.length} tools)`);
  });

  // Human-in-the-Loop Risk Verification
  const sensitivePriceCap = MASCOT_CAPABILITY_REGISTRY.find((c) => c.id === "pricing:update_single_price");
  assert(sensitivePriceCap?.requiresApproval === true, "Sensitive price modifications require Human-in-the-Loop approval");

  const destructiveDelCap = MASCOT_CAPABILITY_REGISTRY.find((c) => c.id === "products:delete_product");
  assert(destructiveDelCap?.requiresApproval === true, "Destructive product deletion requires Human-in-the-Loop approval");

  // -------------------------------------------------------------------------
  // 6. CROSS-PLATFORM ADAPTER INVARIANTS
  // -------------------------------------------------------------------------
  console.log("\n[Group 6] Cross-Platform Runtime Adaptation");
  const webCaps = MascotCrossPlatformAdapter.getPlatformCapabilities();
  assert(webCaps.runtime === "WEB_DASHBOARD", "Default environment resolves to WEB_DASHBOARD");
  assert(webCaps.hasLocalWakeWord, "Local wake word supported in web runtime");
  assert(!webCaps.restrictedShoppingMode, "Web dashboard operates with full administrative tools");

  // -------------------------------------------------------------------------
  // FINAL RESULTS
  // -------------------------------------------------------------------------
  console.log("\n=====================================================================");
  console.log(`  TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log("=====================================================================");

  if (failed > 0) {
    console.error("\nFailures summary:");
    failures.forEach((f) => console.error(` - ${f}`));
    process.exit(1);
  } else {
    console.log("\n✨ All AI Mascot Voice, Intelligence & Universal Tool tests passed successfully!");
    process.exit(0);
  }
}

runTestSuite().catch((err) => {
  console.error("Test execution encountered fatal error:", err);
  process.exit(1);
});

