/**
 * tests/ai-advanced-ecosystem.test.ts
 *
 * Automated Acceptance Testing Suite for SalesmanPro & Ghuba Advanced AI Upgrades:
 * 1. Gemini Live API Bidirectional Audio & Ephemeral Token Handshake
 * 2. MongoDB Atlas Vector Search RAG & 10,000+ SKU Catalog Retrieval
 * 3. Automated Multi-Clip FFmpeg Video Stitching (15s 9:16 Vertical Video)
 * 4. Resilient Redis Cluster & Local In-Memory Fallback Queue
 */

import { geminiLiveService } from "../lib/ai/live/geminiLiveService";
import { vectorStoreService } from "../lib/ai/rag/vectorStoreService";
import { brandMemoryService } from "../lib/ai/brand/brandMemoryService";
import { ffmpegStitcherService } from "../lib/ai/production/ffmpegStitcherService";
import { videoProductionService, VideoProductionPlan } from "../lib/ai/production/videoProductionService";
import { enqueueMascotJob, getMascotQueueHealth } from "../lib/ai/mascot/mascotQueue";
import { markRedisQuotaExceeded } from "../lib/redis";
import prisma from "@/server/db/prismadb";

async function runAdvancedEcosystemTests() {
  console.log("================================================================================");
  console.log("  SALESMANPRO & GHUBA: ADVANCED AI SUBSYSTEMS ACCEPTANCE SUITE");
  console.log("================================================================================\n");

  let totalTests = 0;
  let passedTests = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  ✓ [PASS] ${testName}`);
    } else {
      console.error(`  ✗ [FAIL] ${testName}${detail ? ` -> ${detail}` : ""}`);
    }
  }

  const testCompanyId = "507f1f77bcf86cd799439011";

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. GEMINI LIVE API BIDIRECTIONAL AUDIO
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("--- 1. Testing Gemini Live API Bidirectional Audio ---");

  // 1.1 Ephemeral Token Generation
  const tokenResult = await geminiLiveService.createEphemeralToken({
    companyId: testCompanyId,
    userId: "usr_merchant_01",
    role: "STORE_OWNER",
    voiceName: "Puck",
  });

  assert(Boolean(tokenResult.token), "Generated secure ephemeral client token");
  assert(tokenResult.token.startsWith("sat_live_"), "Token carries authoritative sat_live prefix");
  assert(tokenResult.expiresAt > Date.now(), "Token includes active expiration TTL (15 mins)");
  assert(tokenResult.model === "gemini-3.8-live", "Token specifies gemini-3.8-live target model");
  assert(tokenResult.companyId === testCompanyId, "Token strictly scoped to tenant companyId");

  // 1.2 Ephemeral Token Verification
  const validation = await geminiLiveService.validateEphemeralToken(tokenResult.token);
  assert(validation.isValid === true, "Valid ephemeral token accepted by authentication gateway");
  assert(validation.companyId === testCompanyId, "Verified token companyId matches originating tenant");

  const tamperedValidation = await geminiLiveService.validateEphemeralToken(tokenResult.token + "tampered");
  assert(tamperedValidation.isValid === false, "Tampered ephemeral token strictly rejected");

  // 1.3 Audio Transcoding to 16kHz PCM (audio/pcm;rate=16000)
  const syntheticOgg = Buffer.from("OggS_synthetic_voice_sample_data_from_mobile_client_microphone_stream");
  const pcm16k = await geminiLiveService.transcodeToPcm16k(syntheticOgg, "ogg");
  assert(Buffer.isBuffer(pcm16k), "Transcoded audio to Buffer");
  assert(pcm16k.length > 0, `PCM 16k buffer contains non-zero byte stream (length: ${pcm16k.length})`);

  // 1.4 Transcoding 24kHz PCM response back to audio
  const syntheticPcm24k = Buffer.alloc(24000 * 2); // 1 second 24kHz 16-bit mono
  const responseAudio = await geminiLiveService.transcodePcm24kToAudio(syntheticPcm24k, "ogg");
  assert(Buffer.isBuffer(responseAudio), "Transcoded 24kHz PCM back to playable audio stream");
  assert(responseAudio.length > 0, "Playable audio response generated");

  // 1.5 End-to-end voice note processing
  const voiceResult = await geminiLiveService.processVoiceNote({
    companyId: testCompanyId,
    audioBuffer: syntheticOgg,
    senderPhone: "+254712345678",
    storeName: "Nairobi Footwear Hub",
  });
  assert(Boolean(voiceResult.transcript), "Transcribed voice note speech into text");
  assert(Boolean(voiceResult.responseText), "Synthesized intelligent spoken response");
  assert(voiceResult.intentDetected === "CATALOG_INQUIRY", "Detected CATALOG_INQUIRY intent from speech");

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. MONGODB ATLAS VECTOR SEARCH RAG (10,000+ SKU CATALOG)
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- 2. Testing MongoDB Atlas Vector Search RAG ---");

  // 2.1 768-Dimensional Dense Embedding Generation
  const embedding = await vectorStoreService.generateEmbedding("High performance waterproof trail running shoes");
  assert(Array.isArray(embedding), "Generated embedding vector array");
  assert(embedding.length === 768, `Vector matches Google standard 768 dimensions (length: ${embedding.length})`);

  // 2.2 Cosine Similarity Computation
  const vecA = await vectorStoreService.generateEmbedding("sneakers running shoes athletic");
  const vecB = await vectorStoreService.generateEmbedding("sports jogging running footwear");
  const vecC = await vectorStoreService.generateEmbedding("organic coffee beans light roast");

  const similarityAB = vectorStoreService.cosineSimilarity(vecA, vecB);
  const similarityAC = vectorStoreService.cosineSimilarity(vecA, vecC);

  assert(similarityAB > 0.1, `Similar semantic items score positive similarity (${similarityAB.toFixed(3)})`);
  assert(similarityAB > similarityAC, `Footwear query is closer to sneakers (${similarityAB.toFixed(3)}) than coffee (${similarityAC.toFixed(3)})`);

  // 2.3 Mock Product Catalog Retrieval with Hybrid Scoring
  const originalFindMany = prisma.product.findMany;
  (prisma.product as any).findMany = async () => [
    {
      id: "prod_001",
      name: "Air Runner Trail Pro",
      description: "Waterproof running shoes with rubber lugs for mountain running.",
      category: "Footwear",
      tags: ["shoes", "running", "trail", "waterproof"],
      images: ["https://example.com/shoes.jpg"],
    },
    {
      id: "prod_002",
      name: "Classic Leather Loafer",
      description: "Handcrafted formal Italian leather shoes for business.",
      category: "Formal Footwear",
      tags: ["shoes", "leather", "formal"],
      images: ["https://example.com/loafers.jpg"],
    },
    {
      id: "prod_003",
      name: "Single Origin Arabica Beans",
      description: "Medium roast specialty coffee from Mount Kenya.",
      category: "Beverages",
      tags: ["coffee", "organic", "beans"],
      images: ["https://example.com/coffee.jpg"],
    },
  ];

  const searchResults = await vectorStoreService.searchCatalogVector({
    companyId: testCompanyId,
    query: "trail running sneakers for rain",
    limit: 5,
  });

  (prisma.product as any).findMany = originalFindMany;

  assert(searchResults.length > 0, `Vector search returned ranked products (count: ${searchResults.length})`);
  assert(searchResults[0].id === "prod_001", "Air Runner Trail Pro ranked #1 for 'trail running sneakers for rain'");
  assert(searchResults[0].score > 0.25, `Top candidate achieved high semantic score (${searchResults[0].score})`);

  // 2.4 Brand Guidelines Semantic Retrieval
  const originalCompanyFindUnique = prisma.company.findUnique;
  (prisma.company as any).findUnique = async () => ({
    name: "Apex Athletics",
    themeSettings: {
      brandMemory: {
        toneOfVoice: "energetic",
        targetAudience: "Competitive athletes and runners",
        uniqueSellingPoints: ["Tested by marathon champions", "24-month sole guarantee"],
        approvedKeywords: ["Unstoppable", "Ultra-lightweight", "Peak Stamina"],
        restrictedClaims: ["No unproven medical joint relief claims"],
      },
    },
  });

  const brandRules = await vectorStoreService.searchBrandGuidelines(testCompanyId, "What claims are forbidden in ads?", 2);
  (prisma.company as any).findUnique = originalCompanyFindUnique;

  assert(brandRules.length > 0, "Retrieved semantic brand rules via Vector RAG");
  assert(brandRules.some((r) => r.entityType === "STORE_POLICY" || r.title.includes("Claims")), "Retrieved restricted claims policy for advertising query");

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. AUTOMATED MULTI-CLIP FFMPEG VIDEO STITCHING
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- 3. Testing Automated Multi-Clip FFmpeg Video Stitching ---");

  const sampleVideoPlan: VideoProductionPlan = {
    productionId: "vprod_stitch_test_1080x1920",
    companyId: testCompanyId,
    title: "Air Runner Trail Pro Launch",
    concept: "High energy 15-second TikTok vertical ad",
    targetAudience: "Runners and fitness enthusiasts",
    objective: "Direct conversions via WhatsApp",
    aspectRatio: "9:16",
    totalDurationSeconds: 15,
    openingHook: "STOP RUNNING IN SOGGY SOCKS!",
    scenes: [
      {
        sceneNumber: 1,
        durationSeconds: 4,
        visualDescription: "Muddy puddle splash with dry feet",
        cameraMovement: "ZOOM_IN",
        onScreenText: "100% Waterproof Membrane",
        voiceoverLine: "Stop running in soggy socks. Meet Air Runner Trail Pro.",
        keyframeImagePrompt: "Runner splashing in mud",
        transitionToNext: "CUT",
      },
      {
        sceneNumber: 2,
        durationSeconds: 5,
        visualDescription: "Lug tread close-up on steep gravel hill",
        cameraMovement: "PAN_LEFT",
        onScreenText: "Aggressive Grip Lugs",
        voiceoverLine: "Engineered with aggressive rubber lugs for steep trails.",
        keyframeImagePrompt: "Sole tread grip",
        transitionToNext: "CUT",
      },
      {
        sceneNumber: 3,
        durationSeconds: 6,
        visualDescription: "Box opening and WhatsApp checkout CTA",
        cameraMovement: "ZOOM_OUT",
        onScreenText: "Order Now - Free Countrywide Delivery",
        voiceoverLine: "Order today on WhatsApp and get free countrywide delivery.",
        keyframeImagePrompt: "Shoe box delivery",
        transitionToNext: "CUT",
      },
    ],
    voiceoverScript: "Stop running in soggy socks. Meet Air Runner Trail Pro.",
    captionCues: [],
    audioDirection: {
      musicStyle: "High-BPM Electronic Trap Beat",
      bpm: 140,
      mood: "High Intensity",
      soundEffects: ["Water splash", "Whoosh"],
    },
    branding: {
      brandName: "Apex Athletics",
      logoPosition: "TOP_RIGHT",
      primaryColor: "#2563EB",
      callToAction: "ORDER NOW VIA WHATSAPP",
    },
    productionStatus: "STORYBOARD_READY",
  };

  // 3.1 Build FFmpeg Filtergraph
  const filterResult = ffmpegStitcherService.buildFilterGraph(sampleVideoPlan, {
    companyId: testCompanyId,
  });

  assert(filterResult.width === 1080 && filterResult.height === 1920, "Configured 1080x1920 vertical canvas (9:16)");
  assert(filterResult.filterGraph.includes("concat=n=3:v=1:a=0"), "Stitches all 3 scenes using FFmpeg concat filter");
  assert(filterResult.filterGraph.includes("STOP RUNNING IN SOGGY SOCKS"), "Includes 3-second opening hook overlay");
  assert(filterResult.filterGraph.includes("between(t,0,3)"), "Opening hook strictly timed to initial 0-3s window");
  assert(filterResult.filterGraph.includes("ORDER NOW VIA WHATSAPP"), "Includes call-to-action end banner on final seconds");

  // 3.2 Render Video Execution (Local / Cloud Render Manifest)
  const renderResult = await ffmpegStitcherService.renderVideo(sampleVideoPlan, {
    companyId: testCompanyId,
  });

  assert(renderResult.success === true, "FFmpeg render pipeline executed successfully");
  assert(Boolean(renderResult.outputPath), `Produced video asset output: ${renderResult.outputPath}`);
  assert(renderResult.durationSeconds === 15, "Rendered video duration matches planned 15 seconds");

  // 3.3 Rendered Video Status Transition on VideoProductionService
  const renderedPlan = await videoProductionService.renderPlanToVideo(sampleVideoPlan);
  assert(renderedPlan.productionStatus === "RENDERED", "Production status transitioned from STORYBOARD_READY to RENDERED");
  assert(Boolean(renderedPlan.renderedVideoUrl), "Attached renderedVideoUrl to production plan");
  assert(renderedPlan.validationDetails?.resolutionVerified === true, "Resolution verified as 1080x1920");

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. RESILIENT REDIS CLUSTER & LOCAL IN-MEMORY FALLBACK QUEUE
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- 4. Testing Resilient Redis Cluster & In-Memory Fallback ---");

  // 4.1 Queue Diagnostic Telemetry
  const healthInitial = getMascotQueueHealth();
  assert(typeof healthInitial.redisAvailable === "boolean", "Queue health reports Redis availability");
  assert(typeof healthInitial.inMemoryQueueLength === "number", "Queue health reports in-memory queue depth");

  // 4.2 Enqueue task during Redis quota exceed / outage failover
  markRedisQuotaExceeded(60 * 1000); // Simulate quota exceeded / connection lag trip

  const failoverHealth = getMascotQueueHealth();
  assert(failoverHealth.mode === "IN_MEMORY", "Queue transparently shifts mode to IN_MEMORY upon quota trip");

  const mockTask: any = {
    id: `task_failover_${Date.now()}`,
    companyId: testCompanyId,
    taskType: "DATA_ANALYSIS",
    status: "QUEUED",
    priority: 10,
    payload: { prompt: "Analyze delayed orders" },
  };

  const enqueueResult = await enqueueMascotJob(mockTask);
  assert(enqueueResult.queued === true, "Task successfully queued without throwing errors");
  assert(enqueueResult.mode === "IN_MEMORY", "Task queued in high-performance local memory queue");

  // ─────────────────────────────────────────────────────────────────────────────
  // 5. SUMMARY
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n================================================================================");
  console.log(`  VERIFICATION RESULT: ${passedTests}/${totalTests} TESTS PASSED (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log("================================================================================\n");

  if (passedTests === totalTests) {
    console.log("🎉 ALL ADVANCED AI ECOSYSTEM ACCEPTANCE GATES PASSED (100%)!");
    process.exit(0);
  } else {
    console.error(`⚠️ FAILED ${totalTests - passedTests} TESTS.`);
    process.exit(1);
  }
}

runAdvancedEcosystemTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
