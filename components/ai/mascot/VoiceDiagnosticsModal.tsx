"use client";

/**
 * components/ai/mascot/VoiceDiagnosticsModal.tsx
 *
 * Phase 15 (Phase 11) — Developer Voice Lifecycle & Wake-Word Diagnostic Panel.
 * Displays real-time state, microphone hardware status, wake-word detector initialization,
 * active listener/session counts, correlation logs, and last error recovery actions.
 */

import React from "react";
import { XMarkIcon, CpuChipIcon, CheckCircleIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import type { VoiceDiagnosticSnapshot } from "@/lib/ai/mascot/voiceDiagnostics";

interface VoiceDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  snapshot: VoiceDiagnosticSnapshot;
  onTestWakeWord?: () => void;
  onForceReleaseMic?: () => void;
}

export const VoiceDiagnosticsModal: React.FC<VoiceDiagnosticsModalProps> = ({
  isOpen,
  onClose,
  snapshot,
  onTestWakeWord,
  onForceReleaseMic,
}) => {
  if (!isOpen) return null;

  const statusItems = [
    { label: "Current Voice State", value: `${snapshot.canonicalPhase15State} (${snapshot.currentState})` },
    { label: "Operating Mode", value: snapshot.voiceMode },
    {
      label: "Microphone Active",
      value: snapshot.microphoneActive ? "ACTIVE" : "INACTIVE (Released)",
      ok: true,
    },
    {
      label: "Wake-Word Detector Initialized",
      value: snapshot.wakeWordDetectorInitialized ? `YES (${snapshot.wakeWordEngine})` : "NO (Off/Idle)",
      ok: snapshot.wakeWordDetectorInitialized,
    },
    {
      label: "Audio Capture Initialized",
      value: snapshot.audioCaptureInitialized ? `YES (${snapshot.activeMicSessionId || "active"})` : "NO",
      ok: snapshot.audioCaptureInitialized,
    },
    {
      label: "Speech Recognition Available",
      value: snapshot.speechRecognitionAvailable ? "AVAILABLE" : "UNAVAILABLE",
      ok: snapshot.speechRecognitionAvailable,
    },
    {
      label: "TTS Engine Available",
      value: snapshot.ttsAvailable ? `AVAILABLE (${snapshot.ttsEngine})` : "UNAVAILABLE",
      ok: snapshot.ttsAvailable,
    },
    {
      label: "AI Connectivity",
      value: snapshot.aiConnectivity,
      ok: snapshot.aiConnectivity === "ONLINE",
    },
    {
      label: "Current Session ID",
      value: snapshot.currentSessionId || "Not initialized",
    },
    {
      label: "Current Inactivity Timeout",
      value: `${snapshot.currentTimeoutSec}s`,
    },
    {
      label: "Active Listener Count",
      value: `${snapshot.activeListenerCount} (Target <= 1)`,
      ok: snapshot.activeListenerCount <= 1,
    },
    {
      label: "Active Audio Session Count",
      value: `${snapshot.activeAudioSessionCount} (Target <= 1)`,
      ok: snapshot.activeAudioSessionCount <= 1,
    },
  ];

  return (
    <div className="fixed inset-0 z-[100005] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 pointer-events-auto">
      <div className="w-full max-w-lg max-h-[85vh] flex flex-col bg-slate-900 text-slate-100 rounded-2xl border border-slate-700 shadow-2xl overflow-hidden text-xs">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CpuChipIcon className="w-4 h-4 text-indigo-400" />
            <span className="font-bold text-sm text-white">Selly Voice Lifecycle Diagnostics</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {/* Grid of 12 Required Telemetry Indicators */}
          <div className="grid grid-cols-2 gap-2">
            {statusItems.map((item, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/70 flex flex-col justify-between"
              >
                <span className="text-[10px] text-slate-400 font-medium">{item.label}</span>
                <span className="mt-1 font-bold text-slate-100 truncate flex items-center gap-1">
                  {item.ok === true && <CheckCircleIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                  {item.ok === false && <ExclamationTriangleIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  <span className="truncate">{item.value}</span>
                </span>
              </div>
            ))}
          </div>

          {/* Last Activation Summary */}
          <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-800/50 space-y-1">
            <div className="font-bold text-indigo-300">Last Voice Activation</div>
            {snapshot.lastActivation ? (
              <div className="text-[11px] text-slate-300 space-y-0.5">
                <div>Correlation ID: <code className="text-indigo-200">{snapshot.lastActivation.correlationId}</code></div>
                <div>Reason: {snapshot.lastActivation.reason} (Confidence: {(snapshot.lastActivation.confidence * 100).toFixed(0)}%)</div>
                <div>Status: <span className="font-bold">{snapshot.lastActivation.status}</span> {snapshot.lastActivation.WakeToResponseMs ? `(${snapshot.lastActivation.WakeToResponseMs} ms)` : ""}</div>
              </div>
            ) : (
              <div className="text-[11px] text-slate-400">No activation recorded in this session yet.</div>
            )}
          </div>

          {/* Last Error & Recovery */}
          <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-800/40 space-y-1">
            <div className="font-bold text-rose-300">Last Error &amp; Recovery</div>
            {snapshot.lastError ? (
              <div className="text-[11px] text-rose-200 space-y-0.5">
                <div>Code: <code>{snapshot.lastError.code}</code> ({new Date(snapshot.lastError.timestamp).toLocaleTimeString()})</div>
                <div>Message: {snapshot.lastError.message}</div>
                <div>Recovery: {snapshot.lastError.recoveryAction}</div>
              </div>
            ) : (
              <div className="text-[11px] text-emerald-400">Zero voice pipeline errors recorded.</div>
            )}
          </div>

          {/* Structured Lifecycle Event Log */}
          <div className="space-y-1.5">
            <div className="font-bold text-slate-300">Recent Correlation Event Stream ({snapshot.recentLogs.length})</div>
            <div className="max-h-40 overflow-y-auto rounded-xl bg-slate-950 p-2.5 border border-slate-800 font-mono text-[10px] space-y-1">
              {snapshot.recentLogs.length === 0 ? (
                <div className="text-slate-500">No lifecycle transitions logged yet.</div>
              ) : (
                snapshot.recentLogs.map((log) => (
                  <div key={log.id} className="text-slate-300 border-b border-slate-900 pb-1">
                    <span className="text-slate-500">{new Date(log.epochMs).toLocaleTimeString()}</span>{" "}
                    <span className="text-indigo-400">[{log.correlationId.slice(-6)}]</span>{" "}
                    <span className="text-emerald-400">{log.event}</span>:{" "}
                    <span>{log.prevState} &rarr; {log.nextState}</span>
                    {log.error ? <span className="text-rose-400"> ({log.error})</span> : null}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-2.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {onTestWakeWord && (
              <button
                type="button"
                onClick={onTestWakeWord}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition cursor-pointer"
              >
                Simulate &quot;Hey Selly&quot;
              </button>
            )}
            {onForceReleaseMic && (
              <button
                type="button"
                onClick={onForceReleaseMic}
                className="px-2.5 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white font-bold transition cursor-pointer"
              >
                Force Release Mic
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
