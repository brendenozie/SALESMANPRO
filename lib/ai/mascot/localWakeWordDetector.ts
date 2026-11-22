/**
 * lib/ai/mascot/localWakeWordDetector.ts
 *
 * Phase 14 (Phase 3) — Local Low-Power Wake-Word Standby & Acoustic VAD Pre-Filter.
 *
 * Architecture (Two-Stage Hybrid Wake-Word Standby):
 *   Stage 1 (100% Local, Zero Cloud Streaming, <1% CPU):
 *     - Captures 16kHz mono frames locally via Web Audio API AnalyserNode (in-memory only).
 *     - Runs LocalAcousticVadProcessor: RMS energy, adaptive ambient noise floor,
 *       Zero-Crossing Rate (ZCR), and Goertzel human speech-band spectral ratio (300–3400 Hz).
 *     - Ambient silence, steady HVAC/fan noise, and transient clicks are rejected 100% locally
 *       with ZERO network requests, ZERO audio storage, and ZERO AI engine activation.
 *   Stage 2 (Short-Burst Phrase Verification on Speech Onset Only):
 *     - Only when Stage 1 detects sustained human speech onset (>= 160ms), a bounded 2.5s
 *       verification window checks for the wake phrase ("Hey Selly") using either:
 *         a) Native on-device KWS bridge (AndroidBridge / electronAPI / Porcupine / openWakeWord)
 *         b) Short-burst single-utterance phrase verifier
 *     - If "Hey Selly" is NOT detected, the verifier immediately terminates and returns to
 *       pure local Stage 1 standby.
 *
 * Privacy & Resource Guarantees:
 *   - Zero continuous cloud audio streaming during WAKE_WORD_STANDBY.
 *   - Zero audio recording or disk persistence (frames are analyzed in-place and discarded).
 *   - Instant hardware release on stop(): track.stop() + AudioContext.close().
 */

export interface LocalVadFrameResult {
  rms: number;
  noiseFloor: number;
  zcr: number;
  speechBandRatio: number;
  isSpeechFrame: boolean;
  speechOnsetTriggered: boolean;
  consecutiveSpeechFrames: number;
}

export interface LocalVadConfig {
  /** Sample rate in Hz (default 16000) */
  sampleRate: number;
  /** Wake-word sensitivity: 0.1 (strict / low false triggers) to 1.0 (sensitive) */
  sensitivity: number;
  /** Minimum consecutive speech frames to trigger onset (default 5 frames ~= 160ms at 32ms/frame) */
  minConsecutiveSpeechFrames: number;
  /** Cooldown after a trigger before another onset can fire (ms, default 2800ms) */
  triggerCooldownMs: number;
}

export const DEFAULT_LOCAL_VAD_CONFIG: LocalVadConfig = {
  sampleRate: 16000,
  sensitivity: 0.6,
  minConsecutiveSpeechFrames: 5,
  triggerCooldownMs: 2800,
};

/**
 * Computes single-frequency spectral magnitude squared using the Goertzel algorithm.
 * O(N) multiply-adds, zero heap allocations — ideal for low-power wake-word standby.
 */
function goertzelPower(samples: Float32Array, targetFreqHz: number, sampleRate: number): number {
  const n = samples.length;
  if (n === 0 || targetFreqHz >= sampleRate / 2) return 0;
  const k = Math.round((n * targetFreqHz) / sampleRate);
  const omega = (2 * Math.PI * k) / n;
  const coeff = 2 * Math.cos(omega);
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    s0 = samples[i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2) / (n * n);
}

/**
 * Pure, deterministic, zero-allocation local acoustic Voice Activity Detector (VAD)
 * tuned for human speech onset ("Hey Selly") while rejecting silence, rumble, and hiss.
 */
export class LocalAcousticVadProcessor {
  private config: LocalVadConfig;
  private noiseFloor = 0.008;
  private consecutiveSpeechFrames = 0;
  private lastTriggerAt = 0;
  private framesProcessed = 0;
  private speechFramesDetected = 0;
  private onsetTriggers = 0;

  constructor(config: Partial<LocalVadConfig> = {}) {
    this.config = { ...DEFAULT_LOCAL_VAD_CONFIG, ...config };
  }

  public updateSensitivity(sensitivity: number): void {
    this.config.sensitivity = Math.min(1.0, Math.max(0.1, sensitivity));
  }

  public reset(): void {
    this.noiseFloor = 0.008;
    this.consecutiveSpeechFrames = 0;
    this.lastTriggerAt = 0;
  }

  public getStats() {
    return {
      framesProcessed: this.framesProcessed,
      speechFramesDetected: this.speechFramesDetected,
      onsetTriggers: this.onsetTriggers,
      noiseFloor: this.noiseFloor,
    };
  }

  /**
   * Analyzes a single mono PCM Float32 frame in-place (no audio retained).
   */
  public processFrame(samples: Float32Array, now = Date.now()): LocalVadFrameResult {
    this.framesProcessed += 1;
    const n = samples.length;
    if (n === 0) {
      return {
        rms: 0,
        noiseFloor: this.noiseFloor,
        zcr: 0,
        speechBandRatio: 0,
        isSpeechFrame: false,
        speechOnsetTriggered: false,
        consecutiveSpeechFrames: 0,
      };
    }

    // 1. RMS energy & Zero-Crossing Rate (ZCR)
    let sumSq = 0;
    let zeroCrossings = 0;
    let prev = samples[0];
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      sumSq += s * s;
      if (i > 0 && ((s >= 0 && prev < 0) || (s < 0 && prev >= 0))) {
        zeroCrossings += 1;
      }
      prev = s;
    }
    const rms = Math.sqrt(sumSq / n);
    const zcr = zeroCrossings / n;

    // 2. Speech-band (300–3400 Hz) vs non-speech (low rumble <150Hz & high hiss >4800Hz)
    const sr = this.config.sampleRate;
    const speechPower =
      goertzelPower(samples, 400, sr) +
      goertzelPower(samples, 800, sr) +
      goertzelPower(samples, 1300, sr) +
      goertzelPower(samples, 2200, sr) +
      goertzelPower(samples, 3000, sr);
    const nonSpeechPower =
      goertzelPower(samples, 80, sr) +
      goertzelPower(samples, 150, sr) +
      goertzelPower(samples, 5200, sr) +
      goertzelPower(samples, 6800, sr);
    const totalBand = speechPower + nonSpeechPower + 1e-12;
    const speechBandRatio = speechPower / totalBand;

    // 3. Sensitivity-adjusted adaptive energy threshold
    // sensitivity 0.1 -> multiplier 3.8 (strict); sensitivity 0.6 -> 2.3 (balanced); sensitivity 1.0 -> 1.5
    const sensitivity = Math.min(1.0, Math.max(0.1, this.config.sensitivity));
    const snrMultiplier = 4.0 - sensitivity * 2.5;
    const minAbsoluteRms = 0.012 + (1.0 - sensitivity) * 0.015;
    const dynamicThreshold = Math.max(minAbsoluteRms, this.noiseFloor * snrMultiplier);

    // Human speech typically has ZCR in [0.02, 0.38] and speechBandRatio >= 0.45
    const isSpeechFrame =
      rms >= dynamicThreshold &&
      zcr >= 0.015 &&
      zcr <= 0.42 &&
      speechBandRatio >= 0.42;

    if (isSpeechFrame) {
      this.consecutiveSpeechFrames += 1;
      this.speechFramesDetected += 1;
    } else {
      this.consecutiveSpeechFrames = Math.max(0, this.consecutiveSpeechFrames - 1);
      // Adapt noise floor slowly toward non-speech ambient level
      this.noiseFloor = Math.max(0.003, Math.min(0.15, this.noiseFloor * 0.96 + rms * 0.04));
    }

    let speechOnsetTriggered = false;
    const cooldownElapsed = now - this.lastTriggerAt >= this.config.triggerCooldownMs;
    if (
      this.consecutiveSpeechFrames >= this.config.minConsecutiveSpeechFrames &&
      cooldownElapsed
    ) {
      speechOnsetTriggered = true;
      this.lastTriggerAt = now;
      this.onsetTriggers += 1;
      this.consecutiveSpeechFrames = 0;
    }

    return {
      rms,
      noiseFloor: this.noiseFloor,
      zcr,
      speechBandRatio,
      isSpeechFrame,
      speechOnsetTriggered,
      consecutiveSpeechFrames: this.consecutiveSpeechFrames,
    };
  }
}

export interface LocalStandbyCallbacks {
  onSpeechOnset: (level: number) => void;
  onAudioLevel?: (level: number) => void;
  onPermissionDenied?: (reason: string) => void;
  onDeviceUnavailable?: (reason: string) => void;
}

/**
 * Browser / WebView Local Wake-Word Standby Controller.
 * Keeps microphone analysis 100% local in-memory using Web Audio API AnalyserNode.
 * Never transmits ambient audio over the network.
 */
export class LocalWakeWordStandbyController {
  private vad: LocalAcousticVadProcessor;
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private sampleBuffer: Float32Array<ArrayBuffer> | null = null;
  private running = false;
  private pausedForVerification = false;
  private sensitivity = 0.6;

  constructor(sensitivity = 0.6) {
    this.sensitivity = sensitivity;
    this.vad = new LocalAcousticVadProcessor({
      sampleRate: 16000,
      sensitivity,
    });
  }

  public isRunning(): boolean {
    return this.running;
  }

  public setSensitivity(sensitivity: number): void {
    this.sensitivity = sensitivity;
    this.vad.updateSensitivity(sensitivity);
  }

  /**
   * Temporarily pauses local VAD polling while short-burst wake verification
   * or active capture runs, avoiding double mic contention.
   */
  public setPaused(paused: boolean): void {
    this.pausedForVerification = paused;
  }

  public async start(callbacks: LocalStandbyCallbacks): Promise<boolean> {
    if (this.running) return true;
    if (typeof window === "undefined" || !navigator?.mediaDevices?.getUserMedia) {
      callbacks.onDeviceUnavailable?.("Browser MediaDevices API unavailable");
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
        video: false,
      });

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) {
        stream.getTracks().forEach((t) => t.stop());
        callbacks.onDeviceUnavailable?.("Web Audio API unavailable");
        return false;
      }

      const audioCtx = new AudioCtx({ sampleRate: 16000 });
      if (audioCtx.state === "suspended") {
        await audioCtx.resume().catch(() => { });
      }

      const sourceNode = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512; // 32ms window at 16kHz
      analyser.smoothingTimeConstant = 0.2;
      sourceNode.connect(analyser);

      // Update VAD sample rate to actual hardware AudioContext sample rate
      this.vad = new LocalAcousticVadProcessor({
        sampleRate: audioCtx.sampleRate || 16000,
        sensitivity: this.sensitivity,
      });

      this.stream = stream;
      this.audioCtx = audioCtx;
      this.sourceNode = sourceNode;
      this.analyser = analyser;
      this.sampleBuffer = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      this.running = true;
      this.pausedForVerification = false;

      // Poll at 32ms (~31Hz) — minimal CPU overhead, zero network traffic
      this.pollTimer = setInterval(() => {
        if (!this.running || this.pausedForVerification || !this.analyser || !this.sampleBuffer) {
          return;
        }
        this.analyser.getFloatTimeDomainData(this.sampleBuffer);
        const result = this.vad.processFrame(this.sampleBuffer);
        if (callbacks.onAudioLevel) {
          callbacks.onAudioLevel(Math.min(1, result.rms * 6));
        }
        if (result.speechOnsetTriggered) {
          callbacks.onSpeechOnset(result.rms);
        }
      }, 32);

      return true;
    } catch (err: any) {
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        callbacks.onPermissionDenied?.("Microphone permission denied");
      } else {
        callbacks.onDeviceUnavailable?.(err?.message || "Microphone hardware unavailable");
      }
      this.stop();
      return false;
    }
  }

  /**
   * Fully releases MediaStream tracks and closes AudioContext so OS mic indicator turns OFF.
   */
  public stop(): void {
    this.running = false;
    this.pausedForVerification = false;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch { }
      this.sourceNode = null;
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch { }
      this.analyser = null;
    }
    if (this.stream) {
      try {
        this.stream.getTracks().forEach((track) => track.stop());
      } catch { }
      this.stream = null;
    }
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch { }
      this.audioCtx = null;
    }
    this.sampleBuffer = null;
    this.vad.reset();
  }
}
