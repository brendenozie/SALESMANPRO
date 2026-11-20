/**
 * tests/mascot-voice-lifecycle.test.ts
 *
 * Phase 14 (Phase 11) — Comprehensive 20-Scenario Automated Test Suite
 * covering Web, Android (targetSdk 36), and Desktop (WebView2) voice activation,
 * local wake-word standby ("Hey Selly"), automatic inactivity timeouts,
 * battery saver, screen lock, permissions, privacy, and cleanup.
 */

import fs from "fs";
import path from "path";
import {
  VoiceLifecycleMachine,
  ALL_VOICE_LIFECYCLE_STATES,
  ALLOWED_INACTIVITY_TIMEOUTS_SEC,
  isTransitionAllowed,
  getMicStatusBadge,
  toLegacyVoiceState,
  VoiceLifecycleConfig,
} from "../lib/ai/mascot/voiceLifecycle";
import { LocalAcousticVadProcessor } from "../lib/ai/mascot/localWakeWordDetector";
import { DEFAULT_MASCOT_SETTINGS } from "../lib/ai/mascot/settingsService";
import { MascotCrossPlatformAdapter } from "../lib/ai/mascot/crossPlatformAdapter";
import { MascotVoiceEngine } from "../lib/ai/mascot/voiceService";

let passed = 0;
let failed = 0;
const failures: string[] = [];

function test(id: string, name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✅ PASS [${id}]: ${name}`);
  } catch (err: any) {
    failed++;
    const msg = err?.message || String(err);
    failures.push(`[${id}] ${name}: ${msg}`);
    console.error(`  ❌ FAIL [${id}]: ${name} -> ${msg}`);
  }
}

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg);
}

console.log("\n===========================================================================");
console.log("  PHASE 14 — SELLY VOICE STATE MACHINE, LOCAL WAKE-WORD & MULTI-PLATFORM SUITE");
console.log("===========================================================================\n");

// Platform profiles tested separately per Phase 11 requirements
const PLATFORM_PROFILES: Array<{
  tag: "WEB" | "ANDROID" | "DESKTOP";
  config: Partial<VoiceLifecycleConfig>;
}> = [
  {
    tag: "WEB",
    config: {
      supportsLocalWakeWord: true,
      supportsBackgroundWakeWord: false,
      backgroundListeningEnabled: false,
      activeInactivityTimeoutSec: 45,
      postResponseWindowSec: 20,
      permissionGranted: true,
      deviceAvailable: true,
    },
  },
  {
    tag: "ANDROID",
    config: {
      supportsLocalWakeWord: true,
      supportsBackgroundWakeWord: false, // Android 14-16 (targetSdk 36) restriction
      backgroundListeningEnabled: false,
      activeInactivityTimeoutSec: 45,
      postResponseWindowSec: 20,
      permissionGranted: true,
      deviceAvailable: true,
    },
  },
  {
    tag: "DESKTOP",
    config: {
      supportsLocalWakeWord: true,
      supportsBackgroundWakeWord: false,
      backgroundListeningEnabled: false,
      activeInactivityTimeoutSec: 45,
      postResponseWindowSec: 20,
      permissionGranted: true,
      deviceAvailable: true,
    },
  },
];

// Core architectural & state machine contract checks
test("C01", "All 11 canonical Phase 14 states exist and map cleanly to badges & legacy states", () => {
  assert(ALL_VOICE_LIFECYCLE_STATES.length === 11, `Expected 11 states, got ${ALL_VOICE_LIFECYCLE_STATES.length}`);
  const expected = [
    "OFF",
    "IDLE",
    "WAKE_WORD_STANDBY",
    "WAKE_WORD_DETECTED",
    "ACTIVE_LISTENING",
    "PROCESSING",
    "SPEAKING",
    "CONTINUOUS_CONVERSATION",
    "RETURNING_TO_STANDBY",
    "PERMISSION_DENIED",
    "UNAVAILABLE",
  ];
  for (const st of expected) {
    assert(ALL_VOICE_LIFECYCLE_STATES.includes(st as any), `Missing required state ${st}`);
    const badge = getMicStatusBadge(st as any);
    const legacy = toLegacyVoiceState(st as any);
    assert(badge.label.length > 0 && legacy.length > 0, `Invalid mapping for ${st}`);
  }
  assert(!isTransitionAllowed("OFF", "SPEAKING"), "OFF -> SPEAKING must be blocked");
  assert(isTransitionAllowed("WAKE_WORD_STANDBY", "WAKE_WORD_DETECTED"), "Standby -> Detected must be allowed");
});

test("C02", "Default settings use 45s inactivity timeout, Normal mode, and opt-in Hey Selly standby", () => {
  assert(DEFAULT_MASCOT_SETTINGS.voiceMode === "NORMAL", "Default voiceMode must be NORMAL");
  assert(DEFAULT_MASCOT_SETTINGS.wakeWordEnabled === false, "wakeWordEnabled must default to false");
  assert(DEFAULT_MASCOT_SETTINGS.continuousListening === false, "continuousListening must default to false");
  assert(DEFAULT_MASCOT_SETTINGS.activeInactivityTimeoutSec === 45, "Default inactivity timeout must be 45s");
  assert(ALLOWED_INACTIVITY_TIMEOUTS_SEC.join(",") === "30,45,60,120", "Allowed timeouts must be 30,45,60,120");
});

test("C03", "LocalAcousticVadProcessor rejects silence & HVAC rumble, detects human speech onset locally", () => {
  const vad = new LocalAcousticVadProcessor({ sampleRate: 16000, sensitivity: 0.6 });
  const silence = new Float32Array(512).fill(0.001);
  const rumble = new Float32Array(512);
  const speech = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    rumble[i] = 0.05 * Math.sin((2 * Math.PI * 80 * i) / 16000);
    speech[i] =
      0.12 * Math.sin((2 * Math.PI * 400 * i) / 16000) +
      0.08 * Math.sin((2 * Math.PI * 1300 * i) / 16000) +
      0.05 * Math.sin((2 * Math.PI * 2200 * i) / 16000);
  }
  let falseTriggers = 0;
  for (let f = 0; f < 30; f++) {
    if (vad.processFrame(f % 2 === 0 ? silence : rumble, 1000 + f * 32).speechOnsetTriggered) {
      falseTriggers++;
    }
  }
  assert(falseTriggers === 0, `Expected 0 false VAD triggers on silence/rumble, got ${falseTriggers}`);

  let speechTriggered = false;
  for (let f = 0; f < 8; f++) {
    if (vad.processFrame(speech, 5000 + f * 32).speechOnsetTriggered) {
      speechTriggered = true;
    }
  }
  assert(speechTriggered, "Expected local VAD to trigger speech onset on voiced speech frames");
});

// Run ALL 20 required Phase 11 scenarios separately for WEB, ANDROID, and DESKTOP
for (const profile of PLATFORM_PROFILES) {
  const P = profile.tag;
  const makeSm = (overrides: Partial<VoiceLifecycleConfig> = {}) =>
    new VoiceLifecycleMachine({ ...profile.config, ...overrides });

  // 1. Microphone starts correctly
  test(`${P}-01`, `[${P}] Microphone starts correctly on explicit user gesture`, () => {
    const sm = makeSm();
    sm.transition("INITIALIZE", { now: 1000 });
    assert(sm.getState() === "IDLE" && !sm.isMicActive(), "Must initialize in IDLE with mic OFF");
    const r = sm.transition("USER_TAP_MIC", { now: 2000 });
    assert(r.nextState === "ACTIVE_LISTENING" && r.shouldStartActiveCapture, "Must start ACTIVE_LISTENING");
  });

  // 2. Microphone stops correctly
  test(`${P}-02`, `[${P}] Microphone stops and releases hardware cleanly on USER_DISABLE_MIC`, () => {
    const sm = makeSm();
    sm.transition("INITIALIZE");
    sm.transition("USER_TAP_MIC");
    const r = sm.transition("USER_DISABLE_MIC");
    assert(r.nextState === "OFF" && r.shouldReleaseMic && !sm.isMicActive(), "Must transition to OFF & release mic");
  });

  // 3. Hey Selly detection
  test(`${P}-03`, `[${P}] Hey Selly wake-word detection transitions WAKE_WORD_STANDBY -> WAKE_WORD_DETECTED -> ACTIVE_LISTENING`, () => {
    const sm = makeSm({ voiceMode: "HEY_SELLY", wakeWordOptIn: true });
    const rInit = sm.transition("INITIALIZE");
    assert(rInit.nextState === "WAKE_WORD_STANDBY" && rInit.shouldStartWakeWordStandby, "Must enter WAKE_WORD_STANDBY");

    const match = MascotVoiceEngine.evaluateWakeWord("Hey Selly check my sales", {
      name: "Selly",
      wakePhrases: ["hey selly"],
      language: "en-KE",
      wakeWordSensitivity: 0.6,
    });
    assert(match.matched && match.commandSnippet === "check my sales", "Must match Hey Selly and extract snippet");

    const rDet = sm.transition("WAKE_WORD_DETECTED");
    assert(rDet.nextState === "WAKE_WORD_DETECTED", "Must enter WAKE_WORD_DETECTED");
    const rConf = sm.transition("WAKE_WORD_CONFIRMED");
    assert(rConf.nextState === "ACTIVE_LISTENING" && rConf.shouldStartActiveCapture, "Must enter ACTIVE_LISTENING");
  });

  // 4. Wake-word false activation
  test(`${P}-04`, `[${P}] Unrelated speech rejected (no false activation) and sensitivity tunes strictness`, () => {
    const m = MascotVoiceEngine.evaluateWakeWord("We sold twenty bags of cement today", {
      name: "Selly",
      wakePhrases: ["hey selly"],
      language: "en-KE",
      wakeWordSensitivity: 0.6,
    });
    assert(!m.matched, "Unrelated speech must not trigger wake word");
    const strictSally = MascotVoiceEngine.evaluateWakeWord("Sally", {
      name: "Selly",
      wakePhrases: ["hey selly"],
      language: "en-KE",
      wakeWordSensitivity: 0.25,
    });
    assert(!strictSally.matched, "Strict sensitivity must reject bare phonetic alias 'Sally'");
  });

  // 5. Wake-word missed detection tracked
  test(`${P}-05`, `[${P}] Missed wake-word detection telemetry is recorded accurately`, () => {
    const sm = makeSm({ voiceMode: "HEY_SELLY", wakeWordOptIn: true });
    sm.recordMissedWakeWord();
    assert(sm.getMetrics().missedWakeWordCount === 1, "Missed wake word count must increment");
  });

  // 6. Automatic inactivity timeout (45s default)
  test(`${P}-06`, `[${P}] Automatic inactivity timeout (45s) returns to WAKE_WORD_STANDBY when enabled`, () => {
    const sm = makeSm({ voiceMode: "HEY_SELLY", wakeWordOptIn: true, activeInactivityTimeoutSec: 45 });
    sm.transition("INITIALIZE");
    sm.transition("WAKE_WORD_DETECTED");
    const rActive = sm.transition("WAKE_WORD_CONFIRMED");
    assert(rActive.nextTimeoutSec === 45, "Expected 45s default inactivity timeout");

    const rTimeout = sm.transition("INACTIVITY_TIMEOUT");
    assert(rTimeout.nextState === "RETURNING_TO_STANDBY" && rTimeout.shouldReleaseMic, "Must enter RETURNING_TO_STANDBY");
    const rDone = sm.transition("STANDBY_TRANSITION_COMPLETE");
    assert(rDone.nextState === "WAKE_WORD_STANDBY" && rDone.shouldStartWakeWordStandby, "Must return to WAKE_WORD_STANDBY");
  });

  // 7. Follow-up conversation
  test(`${P}-07`, `[${P}] Follow-up conversation keeps CONTINUOUS_CONVERSATION open after reply & resets on speech`, () => {
    const sm = makeSm({ voiceMode: "CONTINUOUS", autoListenFollowUp: true, postResponseWindowSec: 20 });
    sm.transition("INITIALIZE");
    sm.transition("USER_TAP_MIC");
    sm.transition("TRANSCRIPT_FINALIZED", { isVoiceTurn: true });
    sm.transition("SPEAKING_STARTED");
    const rSpeakEnd = sm.transition("SPEAKING_FINISHED");
    assert(rSpeakEnd.nextState === "CONTINUOUS_CONVERSATION" && rSpeakEnd.nextTimeoutSec === 20, "Must open 20s follow-up");

    const rSpeech = sm.transition("SPEECH_ACTIVITY", { now: 9000 });
    assert(rSpeech.nextTimeoutSec === 20 && sm.getLastSpeechActivityAt() === 9000, "Speech resets follow-up timer");
  });

  // 8. Response playback never interrupted by inactivity timeout
  test(`${P}-08`, `[${P}] Response playback (SPEAKING) and PROCESSING are never terminated by inactivity timeout`, () => {
    const sm = makeSm();
    sm.transition("INITIALIZE");
    sm.transition("USER_TAP_MIC");
    sm.transition("TRANSCRIPT_FINALIZED", { isVoiceTurn: true });
    assert(sm.transition("INACTIVITY_TIMEOUT").nextState === "PROCESSING", "Must not interrupt PROCESSING");
    sm.transition("SPEAKING_STARTED");
    assert(sm.transition("INACTIVITY_TIMEOUT").nextState === "SPEAKING", "Must not interrupt SPEAKING");
  });

  // 9. Microphone release after conversation when wake-word is disabled
  test(`${P}-09`, `[${P}] Microphone fully releases to IDLE after conversation when wake-word is disabled`, () => {
    const sm = makeSm({ voiceMode: "NORMAL", wakeWordOptIn: false });
    sm.transition("INITIALIZE");
    sm.transition("USER_TAP_MIC");
    sm.transition("TRANSCRIPT_FINALIZED", { isVoiceTurn: true });
    sm.transition("SPEAKING_STARTED");
    sm.transition("SPEAKING_FINISHED");
    sm.transition("INACTIVITY_TIMEOUT");
    const rDone = sm.transition("STANDBY_TRANSITION_COMPLETE");
    assert(rDone.nextState === "IDLE" && !sm.isMicActive(), "Must release mic to IDLE when wake-word disabled");
  });

  // 10. App backgrounding
  test(`${P}-10`, `[${P}] App backgrounding pauses wake-word standby & releases mic`, () => {
    const sm = makeSm({ voiceMode: "HEY_SELLY", wakeWordOptIn: true });
    sm.transition("INITIALIZE");
    assert(sm.getState() === "WAKE_WORD_STANDBY", "Must be in WAKE_WORD_STANDBY");
    const rBg = sm.transition("APP_BACKGROUNDED");
    assert(rBg.nextState === "IDLE" && rBg.shouldReleaseMic, "Backgrounding must release mic");
    const rFg = sm.transition("APP_FOREGROUNDED");
    assert(rFg.nextState === "WAKE_WORD_STANDBY", "Foregrounding restores suspended local standby");
  });

  // 11. Screen lock
  test(`${P}-11`, `[${P}] Screen lock immediately releases microphone and blocks standby until unlock`, () => {
    const sm = makeSm({ voiceMode: "HEY_SELLY", wakeWordOptIn: true });
    sm.transition("INITIALIZE");
    const rLock = sm.transition("SCREEN_LOCKED");
    assert(rLock.nextState === "IDLE" && rLock.shouldReleaseMic, "Screen lock must release mic");
    assert(!sm.canEnterWakeWordStandby(), "Cannot enter standby while screen is locked");
    const rUnlock = sm.transition("SCREEN_UNLOCKED");
    assert(rUnlock.nextState === "WAKE_WORD_STANDBY", "Unlock restores local standby");
  });

  // 12. Battery saver
  test(`${P}-12`, `[${P}] Battery saver suspends wake-word standby while preserving manual Push-to-Talk`, () => {
    const sm = makeSm({ voiceMode: "HEY_SELLY", wakeWordOptIn: true });
    sm.transition("INITIALIZE");
    const rBat = sm.transition("BATTERY_SAVER_ON");
    assert(rBat.nextState === "IDLE" && rBat.shouldReleaseMic, "Battery saver must suspend wake-word standby");
    const rPtt = sm.transition("USER_TAP_MIC");
    assert(rPtt.nextState === "ACTIVE_LISTENING", "Manual Push-to-Talk still works during Battery Saver");
  });

  // 13. Permission denial
  test(`${P}-13`, `[${P}] Permission denial transitions to PERMISSION_DENIED and releases mic`, () => {
    const sm = makeSm();
    sm.transition("INITIALIZE");
    sm.transition("USER_TAP_MIC");
    const r = sm.transition("PERMISSION_DENIED", { errorReason: "NotAllowedError" });
    assert(r.nextState === "PERMISSION_DENIED" && r.shouldReleaseMic, "Must enter PERMISSION_DENIED");
    assert(getMicStatusBadge(r.nextState).label === "Unavailable", "Badge must show Unavailable");
  });

  // 14. Permission revocation
  test(`${P}-14`, `[${P}] Runtime permission revocation terminates active standby without restart loop`, () => {
    const sm = makeSm({ voiceMode: "HEY_SELLY", wakeWordOptIn: true });
    sm.transition("INITIALIZE");
    const r = sm.transition("PERMISSION_REVOKED");
    assert(r.nextState === "PERMISSION_DENIED" && r.shouldReleaseMic, "Revocation must enter PERMISSION_DENIED");
    assert(!sm.canEnterWakeWordStandby(), "Must not restart standby after revocation");
  });

  // 15. Device microphone unavailable
  test(`${P}-15`, `[${P}] Device microphone unavailable transitions cleanly to UNAVAILABLE`, () => {
    const sm = makeSm();
    sm.transition("INITIALIZE");
    sm.transition("USER_TAP_MIC");
    const r = sm.transition("DEVICE_UNAVAILABLE", { errorReason: "No audioinput" });
    assert(r.nextState === "UNAVAILABLE" && r.shouldReleaseMic, "Must enter UNAVAILABLE & release mic");
  });

  // 16. Application restart (respects explicit disable & starts clean)
  test(`${P}-16`, `[${P}] Application restart respects OFF default and does not auto-start active capture`, () => {
    const fresh = makeSm({ voiceMode: "NORMAL", wakeWordOptIn: false });
    assert(fresh.getState() === "OFF" && !fresh.isMicActive(), "Fresh instance must start OFF");
    fresh.transition("INITIALIZE");
    assert(fresh.getState() === "IDLE" && !fresh.isMicActive(), "Initialized Normal mode must stay IDLE (mic off)");
  });

  // 17. Application exit
  test(`${P}-17`, `[${P}] Application exit (APP_EXIT) transitions to OFF and releases all audio capture`, () => {
    const sm = makeSm({ voiceMode: "HEY_SELLY", wakeWordOptIn: true });
    sm.transition("INITIALIZE");
    const rExit = sm.transition("APP_EXIT");
    assert(rExit.nextState === "OFF" && rExit.shouldReleaseMic && !sm.isMicActive(), "APP_EXIT must terminate mic");
  });

  // 18. Network interruption
  test(`${P}-18`, `[${P}] Network interruption safely stops cloud STT capture without crashing or spinning`, () => {
    const sm = makeSm({ voiceMode: "NORMAL", wakeWordOptIn: false });
    sm.transition("INITIALIZE");
    sm.transition("USER_TAP_MIC");
    const rNet = sm.transition("NETWORK_ERROR", { errorReason: "Offline" });
    assert(rNet.nextState === "UNAVAILABLE" && rNet.shouldReleaseMic, "Network error releases active mic");
  });

  // 19. Wake-word mode disabled
  test(`${P}-19`, `[${P}] Disabling wake-word mode releases standby mic and ignores wake events`, () => {
    const sm = makeSm({ voiceMode: "HEY_SELLY", wakeWordOptIn: true });
    sm.transition("INITIALIZE");
    const rDis = sm.transition("USER_DISABLE_WAKE_WORD");
    assert(rDis.nextState === "IDLE" && rDis.shouldReleaseMic, "Must release standby mic");
    const rIgn = sm.transition("WAKE_WORD_DETECTED");
    assert(rIgn.nextState === "IDLE" && !rIgn.changed, "Must ignore wake-word when disabled");
  });

  // 20. Manual push-to-talk fallback
  test(`${P}-20`, `[${P}] Manual Push-to-Talk fallback works reliably when wake-word is disabled`, () => {
    const sm = makeSm({ voiceMode: "NORMAL", wakeWordOptIn: false });
    sm.transition("INITIALIZE");
    const r1 = sm.transition("USER_TAP_MIC");
    assert(r1.nextState === "ACTIVE_LISTENING" && r1.shouldStartActiveCapture, "Push-to-Talk starts active capture");
    const r2 = sm.transition("USER_TAP_MIC");
    assert(r2.nextState === "IDLE" && r2.shouldReleaseMic, "Second tap stops Push-to-Talk cleanly");
  });
}

// Static Platform Integration Verification (Web, Android, Desktop)
test("S01", "Web hook wires LocalWakeWordStandbyController, permissions API, Android & Desktop bridges", () => {
  const hookSrc = fs.readFileSync(path.join(process.cwd(), "hooks/useMascotVoice.ts"), "utf8");
  assert(hookSrc.includes("LocalWakeWordStandbyController"), "Missing LocalWakeWordStandbyController");
  assert(hookSrc.includes("SalesmanProAndroidLifecycle"), "Missing Android lifecycle bridge listener");
  assert(hookSrc.includes("SalesmanProDesktopLifecycle"), "Missing Desktop lifecycle bridge listener");
  assert(hookSrc.includes("VOICE_STATE_CHANGED"), "Missing native shell state sync");
  assert(hookSrc.includes("navigator.permissions"), "Missing live microphone permission listener");
});

test("S02", "Android native shell (scripts/MainActivity.kt & WebAppInterface.kt) handles background, lock & battery saver", () => {
  const mainKt = fs.readFileSync(path.join(process.cwd(), "scripts/MainActivity.kt"), "utf8");
  const bridgeKt = fs.readFileSync(path.join(process.cwd(), "scripts/WebAppInterface.kt"), "utf8");
  assert(!mainKt.includes("neededPermissions.add(Manifest.permission.RECORD_AUDIO)"), "Must NOT eagerly request RECORD_AUDIO on launch");
  assert(mainKt.includes("ACTION_SCREEN_OFF"), "Missing Android screen lock receiver");
  assert(mainKt.includes("ACTION_POWER_SAVE_MODE_CHANGED"), "Missing Android Battery Saver receiver");
  assert(mainKt.includes("dispatchAndroidLifecycle(\"backgrounded\")"), "Missing onPause backgrounded dispatch");
  assert(bridgeKt.includes("getVoiceCapabilities"), "Missing getVoiceCapabilities bridge");
});

test("S03", "Settings UI and Chat Panel expose 3 operating modes, 30/45/60/120s timeouts, sensitivity & Mic Off", () => {
  const settingsSrc = fs.readFileSync(
    path.join(process.cwd(), "app/admin/[slug]/settings/ai-mascot/MascotSettingsClient.tsx"),
    "utf8",
  );
  const panelSrc = fs.readFileSync(
    path.join(process.cwd(), "components/ai/mascot/MascotChatPanel.tsx"),
    "utf8",
  );
  assert(settingsSrc.includes("Voice Activation Mode"), "Missing Voice Activation Mode selector");
  assert(settingsSrc.includes("45 seconds (Recommended Default)"), "Missing 45s default timeout");
  assert(settingsSrc.includes("120 seconds (Long Session)"), "Missing 120s timeout option");
  assert(settingsSrc.includes("Wake-Word Sensitivity"), "Missing Wake-Word Sensitivity control");
  assert(panelSrc.includes("disableMicrophoneNow"), "Missing immediate Mic Off kill-switch");
});

test("S04", "Cross-platform adapter reports honest LOCAL_VAD_HYBRID & supportsBackgroundWakeWord=false on web", () => {
  const caps = MascotCrossPlatformAdapter.getPlatformCapabilities();
  assert(caps.wakeWordEngine === "LOCAL_VAD_HYBRID", `Expected LOCAL_VAD_HYBRID, got ${caps.wakeWordEngine}`);
  assert(caps.supportsBackgroundWakeWord === false, "Browser must not claim background wake-word");
  assert(caps.defaultVoiceMode === "NORMAL", "Default voice mode must be NORMAL");
});

console.log("\n---------------------------------------------------------------------------");
console.log(`  PHASE 14 RESULTS: ${passed}/${passed + failed} PASSED | ${failed} FAILED`);
console.log("===========================================================================\n");

if (failed > 0) {
  console.error("Failures:", failures);
  process.exit(1);
}
process.exit(0);
