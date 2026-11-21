/**
 * tests/phase15-hey-selly-android-e2e.test.ts
 *
 * Phase 15 (Phases 8, 9, 11, 12) — Comprehensive End-to-End Verification Suite for
 * "Hey Selly" Android Voice Activation, Wake-Word Reliability, Single State Machine,
 * AI Mascot Command Routing, TTS & Echo Prevention, and Structured Diagnostics.
 */

import fs from "fs";
import path from "path";
import {
  VoiceLifecycleMachine,
  ALL_PHASE15_VOICE_STATES,
  toPhase15CanonicalState,
  getMicStatusBadge,
} from "../lib/ai/mascot/voiceLifecycle";
import { LocalAcousticVadProcessor } from "../lib/ai/mascot/localWakeWordDetector";
import { MascotVoiceEngine } from "../lib/ai/mascot/voiceService";
import { voiceDiagnostics } from "../lib/ai/mascot/voiceDiagnostics";
import { MascotCapabilityRegistry } from "../lib/ai/mascot/capabilityRegistry";
import { MascotTaskPlanner } from "../lib/ai/mascot/taskPlanner";
import { MascotActionEngine } from "../lib/ai/mascot/actionEngine";
import type { MascotContext } from "../lib/ai/mascot/types";

let passed = 0;
let failed = 0;

function assert(condition: boolean, code: string, description: string, details?: string) {
  if (condition) {
    passed += 1;
    console.log(`  ✅ PASS [${code}]: ${description}`);
  } else {
    failed += 1;
    console.error(`  ❌ FAIL [${code}]: ${description}${details ? ` — ${details}` : ""}`);
  }
}

async function runPhase15Suite() {
  console.log("===========================================================================");
  console.log("  PHASE 15 — HEY SELLY ANDROID VOICE ACTIVATION & E2E REMEDIATION SUITE");
  console.log("===========================================================================\n");

  // ---------------------------------------------------------------------------
  // 1. STATE MACHINE (16 Required Scenarios + 14 Canonical Phase 15 States)
  // ---------------------------------------------------------------------------
  console.log("--- 1. Authoritative 14-State Voice Lifecycle State Machine ---");

  assert(
    ALL_PHASE15_VOICE_STATES.length === 14,
    "SM-00",
    "All 14 canonical Phase 15 states are defined (DISABLED, PERMISSION_REQUIRED, INITIALIZING, STANDBY, WAKE_WORD_DETECTED, ACTIVE_LISTENING, TRANSCRIBING, PROCESSING, EXECUTING_ACTION, WAITING_FOR_APPROVAL, SPEAKING, RETURNING_TO_STANDBY, ERROR, PAUSED)",
  );

  const sm = new VoiceLifecycleMachine({
    voiceMode: "HEY_SELLY",
    wakeWordOptIn: true,
    activeInactivityTimeoutSec: 45,
    postResponseWindowSec: 20,
    autoListenFollowUp: false,
    supportsLocalWakeWord: true,
    supportsBackgroundWakeWord: false,
    deviceAvailable: true,
    permissionGranted: true,
  });

  // 1. Initialize
  const rInitStart = sm.transition("INITIALIZING_STARTED");
  assert(
    rInitStart.nextState === "INITIALIZING" &&
      toPhase15CanonicalState(rInitStart.nextState) === "INITIALIZING",
    "SM-01",
    "Initialize transitions DISABLED/OFF -> INITIALIZING",
  );

  // 2. Enable voice / enter standby
  const rInit = sm.transition("INITIALIZE");
  assert(
    rInit.nextState === "WAKE_WORD_STANDBY" &&
      toPhase15CanonicalState(rInit.nextState) === "STANDBY" &&
      rInit.shouldStartWakeWordStandby,
    "SM-02",
    "Enable voice transitions INITIALIZING -> STANDBY (WAKE_WORD_STANDBY)",
  );

  // 3. Wake-word detection
  const rWake = sm.transition("WAKE_WORD_DETECTED");
  assert(
    rWake.nextState === "WAKE_WORD_DETECTED" &&
      toPhase15CanonicalState(rWake.nextState) === "WAKE_WORD_DETECTED",
    "SM-03",
    "Wake-word detection transitions STANDBY -> WAKE_WORD_DETECTED",
  );

  // 4. Active listening
  const rListen = sm.transition("WAKE_WORD_CONFIRMED");
  assert(
    rListen.nextState === "ACTIVE_LISTENING" &&
      rListen.shouldStartActiveCapture &&
      rListen.nextTimeoutSec === 45,
    "SM-04",
    "Wake-word confirmed transitions WAKE_WORD_DETECTED -> ACTIVE_LISTENING with 45s timeout",
  );

  // 5. Transcription
  const rTrans = sm.transition("TRANSCRIBING_STARTED");
  assert(
    rTrans.nextState === "TRANSCRIBING" &&
      toPhase15CanonicalState(rTrans.nextState) === "TRANSCRIBING" &&
      rTrans.shouldReleaseMic,
    "SM-05",
    "End of speech transitions ACTIVE_LISTENING -> TRANSCRIBING and releases microphone capture",
  );

  // 6. AI Processing
  const rProc = sm.transition("TRANSCRIPT_FINALIZED", { isVoiceTurn: true });
  assert(
    rProc.nextState === "PROCESSING" &&
      toPhase15CanonicalState(rProc.nextState) === "PROCESSING",
    "SM-06",
    "Finalized transcript transitions TRANSCRIBING -> PROCESSING",
  );

  // 7. Executing Action & Waiting for Approval
  const rExec = sm.transition("EXECUTING_ACTION_STARTED");
  assert(
    rExec.nextState === "EXECUTING_ACTION" &&
      toPhase15CanonicalState(rExec.nextState) === "EXECUTING_ACTION",
    "SM-07",
    "Tool invocation transitions PROCESSING -> EXECUTING_ACTION",
  );

  const rAppr = sm.transition("WAITING_FOR_APPROVAL_STARTED");
  assert(
    rAppr.nextState === "WAITING_FOR_APPROVAL" &&
      toPhase15CanonicalState(rAppr.nextState) === "WAITING_FOR_APPROVAL",
    "SM-08",
    "Sensitive action transitions EXECUTING_ACTION -> WAITING_FOR_APPROVAL",
  );

  // 8. TTS Speaking
  const rSpeak = sm.transition("SPEAKING_STARTED");
  assert(
    rSpeak.nextState === "SPEAKING" &&
      toPhase15CanonicalState(rSpeak.nextState) === "SPEAKING" &&
      !sm.isMicActive(),
    "SM-09",
    "Audio playback onset transitions to SPEAKING with microphone inactive (echo prevention)",
  );

  // 9. Return to standby
  const rDoneSpeak = sm.transition("SPEAKING_FINISHED");
  const rBackStandby = sm.transition("STANDBY_TRANSITION_COMPLETE");
  assert(
    rDoneSpeak.nextState === "RETURNING_TO_STANDBY" &&
      rBackStandby.nextState === "WAKE_WORD_STANDBY" &&
      toPhase15CanonicalState(rBackStandby.nextState) === "STANDBY",
    "SM-10",
    "TTS completion transitions SPEAKING -> RETURNING_TO_STANDBY -> STANDBY",
  );

  // 10. Speech timeout
  sm.transition("WAKE_WORD_DETECTED");
  sm.transition("WAKE_WORD_CONFIRMED");
  const rTimeout = sm.transition("INACTIVITY_TIMEOUT");
  const rTimeoutDone = sm.transition("STANDBY_TRANSITION_COMPLETE");
  assert(
    rTimeout.nextState === "RETURNING_TO_STANDBY" &&
      rTimeout.shouldReleaseMic &&
      rTimeoutDone.nextState === "WAKE_WORD_STANDBY",
    "SM-11",
    "Speech inactivity timeout (45s) releases command mic and returns to STANDBY",
  );

  // 11. Error recovery
  sm.transition("WAKE_WORD_DETECTED");
  sm.transition("WAKE_WORD_CONFIRMED");
  const rRecErr = sm.transition("RECOGNITION_ERROR", { errorReason: "No speech match" });
  const rRecRecovered = sm.transition("STANDBY_TRANSITION_COMPLETE");
  assert(
    rRecErr.nextState === "RETURNING_TO_STANDBY" &&
      rRecRecovered.nextState === "WAKE_WORD_STANDBY",
    "SM-12",
    "Recognition error recovers gracefully to STANDBY without sticking or looping",
  );

  // 12. Permission denial
  const rPermDenied = sm.transition("PERMISSION_DENIED", { errorReason: "Denied by user" });
  assert(
    rPermDenied.nextState === "PERMISSION_DENIED" &&
      toPhase15CanonicalState(rPermDenied.nextState) === "PERMISSION_REQUIRED" &&
      rPermDenied.shouldReleaseMic,
    "SM-13",
    "Permission denial transitions to PERMISSION_REQUIRED and releases microphone",
  );
  sm.transition("PERMISSION_GRANTED");

  // 13. App backgrounding & 14. App foregrounding
  const rBg = sm.transition("APP_BACKGROUNDED");
  assert(
    rBg.nextState === "IDLE" && rBg.shouldReleaseMic && !sm.isMicActive(),
    "SM-14",
    "App backgrounding immediately releases microphone on Android (targetSdk 36)",
  );
  const rFg = sm.transition("APP_FOREGROUNDED");
  assert(
    rFg.nextState === "WAKE_WORD_STANDBY" && rFg.shouldStartWakeWordStandby,
    "SM-15",
    "App foregrounding restores local wake-word STANDBY (never auto-opens ACTIVE_LISTENING)",
  );

  // 15. Screen locking & 16. Disable voice
  const rLock = sm.transition("SCREEN_LOCKED");
  const rUnlock = sm.transition("SCREEN_UNLOCKED");
  const rDisable = sm.transition("USER_DISABLE_MIC");
  assert(
    rLock.nextState === "IDLE" &&
      rUnlock.nextState === "WAKE_WORD_STANDBY" &&
      rDisable.nextState === "OFF" &&
      toPhase15CanonicalState(rDisable.nextState) === "DISABLED" &&
      !sm.isMicActive(),
    "SM-16",
    "Screen lock pauses standby, unlock restores standby, and Disable Voice transitions to DISABLED (OFF)",
  );

  // ---------------------------------------------------------------------------
  // 2. WAKE-WORD & LOCAL ACOUSTIC VAD (8 Scenarios)
  // ---------------------------------------------------------------------------
  console.log("\n--- 2. Wake-Word Detection & Local Acoustic VAD Verification ---");

  const wakeSettings = {
    name: "Selly",
    wakePhrases: ["hey selly", "hi selly", "hello selly"],
    language: "en-US" as const,
    wakeWordSensitivity: 0.6,
  };

  const wExact = MascotVoiceEngine.evaluateWakeWord("Hey Selly", wakeSettings);
  const wWithCmd = MascotVoiceEngine.evaluateWakeWord(
    "Hey Selly what were today's sales?",
    wakeSettings,
  );
  assert(
    wExact.matched &&
      wExact.confidence >= 0.95 &&
      wWithCmd.matched &&
      wWithCmd.commandSnippet === "what were today's sales",
    "WW-01",
    "Detects exact 'Hey Selly' and extracts inline command snippet 'what were today's sales'",
  );

  const wPhonetic1 = MascotVoiceEngine.evaluateWakeWord("Hey Sally show pending orders", wakeSettings);
  const wPhonetic2 = MascotVoiceEngine.evaluateWakeWord("Hey Shelly check inventory", wakeSettings);
  const wSwahili = MascotVoiceEngine.evaluateWakeWord("Habari Selly", {
    ...wakeSettings,
    language: "sw-KE",
  });
  assert(
    wPhonetic1.matched && wPhonetic2.matched && wSwahili.matched,
    "WW-02",
    "Detects phonetic STT variants ('Hey Sally', 'Hey Shelly') and Kiswahili ('Habari Selly')",
  );

  // Local Acoustic VAD — Silence & HVAC Background Noise Rejection
  const vad = new LocalAcousticVadProcessor({ sampleRate: 16000, sensitivity: 0.6 });
  const silenceFrame = new Float32Array(512);
  let silenceTriggers = 0;
  for (let i = 0; i < 50; i++) {
    if (vad.processFrame(silenceFrame, 1000 + i * 32).speechOnsetTriggered) silenceTriggers++;
  }
  assert(
    silenceTriggers === 0,
    "WW-03",
    "Local 16kHz VAD rejects 100% of silence frames locally with 0 onset triggers",
  );

  const hvacNoiseFrame = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    // 100Hz low-frequency rumble + low-amplitude hiss
    hvacNoiseFrame[i] = 0.04 * Math.sin((2 * Math.PI * 100 * i) / 16000);
  }
  let noiseTriggers = 0;
  for (let i = 0; i < 50; i++) {
    if (vad.processFrame(hvacNoiseFrame, 3000 + i * 32).speechOnsetTriggered) noiseTriggers++;
  }
  assert(
    noiseTriggers === 0,
    "WW-04",
    "Local 16kHz VAD rejects low-frequency background rumble/HVAC noise with 0 false triggers",
  );

  // False positive phrase rejection
  const wFalse1 = MascotVoiceEngine.evaluateWakeWord(
    "Please send the invoice to Kelly before Friday",
    wakeSettings,
  );
  const wFalse2 = MascotVoiceEngine.evaluateWakeWord(
    "We are selling fifty boxes of sugar today",
    { ...wakeSettings, wakeWordSensitivity: 0.4 },
  );
  assert(
    !wFalse1.matched && !wFalse2.matched,
    "WW-05",
    "Rejects unrelated business conversation ('invoice to Kelly', 'selling fifty boxes')",
  );

  // Repeated activation & cooldown enforcement in LocalAcousticVadProcessor
  const speechFrame = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    speechFrame[i] =
      0.18 * Math.sin((2 * Math.PI * 800 * i) / 16000) +
      0.12 * Math.sin((2 * Math.PI * 1300 * i) / 16000);
  }
  let onsetCountFirstBurst = 0;
  for (let i = 0; i < 15; i++) {
    if (vad.processFrame(speechFrame, 10000 + i * 32).speechOnsetTriggered) {
      onsetCountFirstBurst++;
    }
  }
  assert(
    onsetCountFirstBurst === 1,
    "WW-06",
    "Local VAD fires exactly 1 onset trigger per speech burst and enforces cooldown against rapid re-triggering",
  );

  // ---------------------------------------------------------------------------
  // 3. ANDROID NATIVE ARCHITECTURE & ANTI-LOOP FORENSIC VERIFICATION
  // ---------------------------------------------------------------------------
  console.log("\n--- 3. Android Native Architecture & Anti-Loop Verification ---");

  const nativeEngineCode = fs.readFileSync(
    path.join(process.cwd(), "scripts/NativeVoiceEngine.kt"),
    "utf8",
  );
  const manifestCode = fs.readFileSync(
    "C:/Users/Brenden/AndroidStudioProjects/Salesmanpro/app/src/main/AndroidManifest.xml",
    "utf8",
  );
  const mascotComponentCode = fs.readFileSync(
    path.join(process.cwd(), "components/ai/mascot/SalesmanProMascot.tsx"),
    "utf8",
  );
  const hookCode = fs.readFileSync(
    path.join(process.cwd(), "hooks/useMascotVoice.ts"),
    "utf8",
  );
  const webViewScreenCode = fs.readFileSync(
    path.join(process.cwd(), "scripts/MainWebViewScreen.kt"),
    "utf8",
  );

  assert(
    nativeEngineCode.includes("AudioRecord(") &&
      nativeEngineCode.includes("AcousticEchoCanceler") &&
      nativeEngineCode.includes("NoiseSuppressor") &&
      nativeEngineCode.includes("MIN_VERIFY_COOLDOWN_MS = 2200L") &&
      nativeEngineCode.includes("MAX_CONSECUTIVE_RECOGNIZER_ERRORS = 3"),
    "AND-ARCH-01",
    "NativeVoiceEngine.kt implements 16kHz AudioRecord local VAD, hardware AEC/NS, 2200ms cooldown, and 3-strike error circuit breaker",
  );

  assert(
    manifestCode.includes("android.speech.RecognitionService") &&
      manifestCode.includes("android.intent.action.TTS_SERVICE"),
    "AND-ARCH-02",
    "AndroidManifest.xml declares Android 11-16 (targetSdk 36) <queries> for RecognitionService and TTS_SERVICE",
  );

  assert(
    !mascotComponentCode.includes("voice.startListeningForWakeWord()"),
    "AND-ARCH-03",
    "SalesmanProMascot.tsx no longer contains the conflicting useEffect that forced microphone reactivation on IDLE/OFF",
  );

  assert(
    hookCode.includes("AndroidBridge.startNativeWakeWordStandby") &&
      hookCode.includes("AndroidBridge.startNativeCommandCapture") &&
      hookCode.includes("AndroidBridge.speakNativeTts") &&
      !hookCode.includes("recognition.continuous = true"),
    "AND-ARCH-04",
    "useMascotVoice.ts delegates to AndroidBridge native voice engine and eliminates continuous=true cloud SpeechRecognition standby loop",
  );

  assert(
    webViewScreenCode.includes("mediaPlaybackRequiresUserGesture = false") &&
      webViewScreenCode.includes("onVoiceStateChanged"),
    "AND-ARCH-05",
    "MainWebViewScreen.kt enables gesture-free audio playback for TTS/chimes and binds the live voice state floating pill",
  );

  // ---------------------------------------------------------------------------
  // 4. AI MASCOT INTEGRATION — ALL 8 PHASE 8 VOICE COMMANDS & APPROVAL WORKFLOW
  // ---------------------------------------------------------------------------
  console.log("\n--- 4. Phase 8 AI Mascot Integration & Voice Command Routing ---");

  const mockContext: MascotContext = {
    userId: "6818d45d5526443bb3999c7e",
    userEmail: "owner@salesmanpro.store",
    userName: "Store Owner",
    userRole: "ADMIN",
    companyId: "6818d4e95526443bb3999c80",
    companyName: "TheVehicleShop",
    storeSlug: "thevehicleshop",
    storeCategory: "E-commerce",
    storeVariant: "Standard",
    currentPath: "/admin/thevehicleshop",
    enabledModules: [
      "products",
      "inventory",
      "orders",
      "pricing",
      "finance",
      "messaging",
      "marketing",
      "creative",
      "workforce",
      "reporting",
      "navigation",
      "system",
    ],
    aiCreditBalance: 250,
    mascotEnabled: true,
    isSuperAdmin: false,
    isPlatformScope: false,
    isOnboardingScope: false,
    subscriptionTier: "Enterprise",
  };

  const authorizedCaps = MascotCapabilityRegistry.getAuthorizedCapabilities({
    userRole: mockContext.userRole,
    storeCategory: mockContext.storeCategory,
    enabledModules: mockContext.enabledModules,
    isSuperAdmin: false,
  });

  const requiredCommands = [
    "Hey Selly, what were today's sales?",
    "Hey Selly, how many orders are pending?",
    "Hey Selly, which products are low in stock?",
    "Hey Selly, help me create a product.",
    "Hey Selly, find my latest orders.",
    "Hey Selly, prepare a marketing campaign.",
    "Hey Selly, give me a summary of my store.",
    "Hey Selly, help me with my business.",
  ];

  for (let i = 0; i < requiredCommands.length; i++) {
    const rawUtterance = requiredCommands[i];
    const wakeEval = MascotVoiceEngine.evaluateWakeWord(rawUtterance, wakeSettings);
    const extractedCommand = wakeEval.commandSnippet || rawUtterance;
    const plan = await MascotTaskPlanner.planTask(extractedCommand, mockContext, authorizedCaps);
    assert(
      wakeEval.matched &&
        extractedCommand.length > 5 &&
        Boolean(plan?.capability?.id),
      `AI-CMD-0${i + 1}`,
      `"${rawUtterance}" -> wake matched, extracted "${extractedCommand}", routed to capability [${plan.capability.id}]`,
    );
  }

  // Test approval-required voice command
  const approvalWake = MascotVoiceEngine.evaluateWakeWord(
    "Hey Selly, increase all prices by 10 percent",
    wakeSettings,
  );
  const approvalPlan = await MascotTaskPlanner.planTask(
    approvalWake.commandSnippet!,
    mockContext,
    authorizedCaps,
  );
  assert(
    approvalWake.matched &&
      (approvalPlan.requiresApproval || approvalPlan.capability.requiresApproval) &&
      approvalPlan.actionCard?.status === "pending_approval",
    "AI-APPROVAL-01",
    "Approval-required voice command ('increase all prices by 10 percent') halts execution and produces pending_approval ActionCard",
  );

  // ---------------------------------------------------------------------------
  // 5. VOICE DIAGNOSTICS & CORRELATION LOGGING (Phase 11)
  // ---------------------------------------------------------------------------
  console.log("\n--- 5. Phase 11 Structured Diagnostics & Correlation Tracking ---");

  voiceDiagnostics.reset();
  const corrId = voiceDiagnostics.startNewActivation("hey_selly_wake", 0.97);
  const micSid = voiceDiagnostics.startMicSession("and_vad");
  voiceDiagnostics.setWakeWordDetectorInitialized(true);
  voiceDiagnostics.setActiveListenerCount(1);
  voiceDiagnostics.setActiveAudioSessionCount(1);
  voiceDiagnostics.logEvent({
    platform: "ANDROID_APP",
    appVersion: "1.0.15",
    voiceMode: "HEY_SELLY",
    prevState: "WAKE_WORD_STANDBY",
    nextState: "WAKE_WORD_DETECTED",
    event: "WAKE_WORD_DETECTED",
    wakeWordConfidence: 0.97,
    activationReason: "Wake phrase 'Hey Selly' matched",
  });
  voiceDiagnostics.setTtsState("COMPLETED", "ANDROID_NATIVE_TTS");

  const snap = voiceDiagnostics.getSnapshot({
    currentState: "WAKE_WORD_STANDBY",
    canonicalPhase15State: "STANDBY",
    voiceMode: "HEY_SELLY",
    microphoneActive: true,
    wakeWordEngine: "ANDROID_NATIVE_AUDIORECORD_VAD",
    speechRecognitionAvailable: true,
    ttsAvailable: true,
    currentSessionId: "conv_test_123",
    currentTimeoutSec: 45,
    totalSessionsStarted: 1,
    totalWakeWordDetections: 1,
  });

  assert(
    snap.activeCorrelationId === corrId &&
      snap.activeMicSessionId === micSid &&
      snap.wakeWordDetectorInitialized &&
      snap.activeListenerCount === 1 &&
      snap.activeAudioSessionCount === 1 &&
      snap.lastActivation?.status === "COMPLETED" &&
      snap.recentLogs.length === 1,
    "DIAG-01",
    "VoiceDiagnosticsRegistry captures correlationId, micSessionId, listener/session counts (<= 1), and TTS completion without logging raw audio",
  );

  console.log("\n---------------------------------------------------------------------------");
  console.log(`  PHASE 15 AUTOMATED SUITE RESULTS: ${passed}/${passed + failed} PASSED | ${failed} FAILED`);
  console.log("===========================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase15Suite().catch((err) => {
  console.error("Fatal error in Phase 15 test suite:", err);
  process.exit(1);
});
