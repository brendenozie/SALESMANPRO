/**
 * lib/analytics/qoe-telemetry.ts
 *
 * Client-side Continuous Video Quality of Experience (QoE) Telemetry Dispatcher.
 * Dispatches playback health metrics (rebuffering ratio, TTFF, dropped frames, buffer health)
 * to /api/ghuba/feed/analytics using navigator.sendBeacon and non-blocking background queues.
 */

import { PlaybackMetrics } from "@/components/media/UnifiedReelPlayer";
import { KenyaTelcoCarrier } from "./kenya-telco";

export interface VideoQoEPublicPayload {
  listingId: string;
  timeToFirstFrameMs: number | null;
  totalPlayDurationSec: number;
  totalBufferingDurationSec: number;
  rebufferingRatio: number;
  droppedFrames: number;
  bufferAheadSec: number;
  playbackErrors: number;
  network?: {
    effectiveType?: string;
    downlink?: number;
    rtt?: number;
    saveData?: boolean;
    carrierHint?: KenyaTelcoCarrier;
  };
  clientTimestamp: number;
}

/**
 * Gathers client-side network capabilities via NetworkInformation API.
 */
export function getClientNetworkStats(): {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  carrierHint?: KenyaTelcoCarrier;
} {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {};
  }

  const nav = navigator as any;
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;

  let carrierHint: KenyaTelcoCarrier = "Unknown";
  if (conn?.type === "wifi" || conn?.type === "ethernet") {
    carrierHint = "WiFi";
  }

  return {
    effectiveType: conn?.effectiveType,
    downlink: conn?.downlink,
    rtt: conn?.rtt,
    saveData: Boolean(conn?.saveData),
    carrierHint,
  };
}

// In-flight debounce buffer to prevent telemetry flooding
const pendingTelemetryMap = new Map<string, NodeJS.Timeout>();

/**
 * Dispatches QoE telemetry in a performant, non-blocking manner.
 * Uses navigator.sendBeacon with automatic keepalive fallback.
 */
export function dispatchQoeTelemetry(
  listingId: string,
  metrics: PlaybackMetrics
): void {
  if (typeof window === "undefined" || !listingId) return;

  // Only emit telemetry if user watched for >= 0.8s or if buffering/error occurred
  if (
    metrics.totalPlayDurationSec < 0.8 &&
    metrics.totalBufferingDurationSec === 0 &&
    metrics.playbackErrors === 0
  ) {
    return;
  }

  // Clear pending debounce for this listing
  const existingTimer = pendingTelemetryMap.get(listingId);
  if (existingTimer) {
    clearTimeout(existingTimer);
  }

  // Debounce by 400ms so rapid state changes settle
  const timer = setTimeout(() => {
    pendingTelemetryMap.delete(listingId);

    const payload: VideoQoEPublicPayload = {
      listingId,
      timeToFirstFrameMs: metrics.timeToFirstFrameMs,
      totalPlayDurationSec: Number(metrics.totalPlayDurationSec.toFixed(2)),
      totalBufferingDurationSec: Number(metrics.totalBufferingDurationSec.toFixed(2)),
      rebufferingRatio: Number(metrics.rebufferingRatio.toFixed(4)),
      droppedFrames: metrics.droppedFrames,
      bufferAheadSec: Number(metrics.bufferAheadSec.toFixed(2)),
      playbackErrors: metrics.playbackErrors,
      network: getClientNetworkStats(),
      clientTimestamp: Date.now(),
    };

    const eventPayload = {
      type: "QOE_TELEMETRY",
      listingId,
      durationMs: Math.round(metrics.totalPlayDurationSec * 1000),
      timestamp: Date.now(),
      metadata: payload,
    };

    const jsonString = JSON.stringify(eventPayload);

    // 1. Prefer navigator.sendBeacon (zero main thread footprint, non-blocking)
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      try {
        const blob = new Blob([jsonString], { type: "application/json" });
        const success = navigator.sendBeacon("/api/ghuba/feed/analytics", blob);
        if (success) return;
      } catch (_) {
        // Fallback to fetch keepalive below
      }
    }

    // 2. Fallback: fetch with keepalive flag
    try {
      fetch("/api/ghuba/feed/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: jsonString,
        keepalive: true,
      }).catch(() => {});
    } catch (_) {
      // Graceful drop if offline
    }
  }, 400);

  pendingTelemetryMap.set(listingId, timer);
}

