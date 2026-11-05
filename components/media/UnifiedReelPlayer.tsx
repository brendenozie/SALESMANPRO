"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  memo,
} from "react";
import { PlayIcon, ArrowPathIcon } from "@heroicons/react/24/solid";

export interface PlaybackMetrics {
  timeToFirstFrameMs: number | null;
  totalPlayDurationSec: number;
  totalBufferingDurationSec: number;
  rebufferingRatio: number;
  droppedFrames: number;
  bufferAheadSec: number;
  playbackErrors: number;
}

export interface UnifiedReelPlayerProps {
  src: string;
  poster?: string;
  isActive: boolean;
  isAdjacent?: boolean;
  isMuted?: boolean;
  isDataSaver?: boolean;
  loop?: boolean;
  objectFit?: "contain" | "cover";
  aspectRatio?: string;
  className?: string;
  onPlaybackMetrics?: (metrics: PlaybackMetrics) => void;
  onPlayStateChange?: (isPlaying: boolean) => void;
  onDoubleTap?: (e: React.MouseEvent) => void;
  onSingleTap?: () => void;
}

// Resilient runtime helper to dynamically load Hls.js without failing build or SSR
function getHlsEngine(): Promise<any> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Window is not available"));
  }

  if ((window as any).Hls) {
    return Promise.resolve((window as any).Hls);
  }

  // Check if Hls.js is bundled or can be imported
  return import("hls.js")
    .then((mod) => {
      const Hls = mod.default || mod;
      (window as any).Hls = Hls;
      return Hls;
    })
    .catch(() => {
      // Fallback: load from reliable CDN
      return new Promise((resolve, reject) => {
        const scriptId = "sp-hls-bundle";
        const existing = document.getElementById(scriptId) as HTMLScriptElement | null;
        if (existing) {
          if ((window as any).Hls) return resolve((window as any).Hls);
          existing.addEventListener("load", () => resolve((window as any).Hls));
          existing.addEventListener("error", reject);
          return;
        }

        const script = document.createElement("script");
        script.id = scriptId;
        script.src = "https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js";
        script.async = true;
        script.crossOrigin = "anonymous";
        script.onload = () => resolve((window as any).Hls);
        script.onerror = reject;
        document.head.appendChild(script);
      });
    });
}

function UnifiedReelPlayerBase({
  src,
  poster,
  isActive,
  isAdjacent = false,
  isMuted = true,
  isDataSaver = false,
  loop = true,
  objectFit = "contain",
  className = "",
  onPlaybackMetrics,
  onPlayStateChange,
  onDoubleTap,
  onSingleTap,
}: UnifiedReelPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<any>(null);
  const isMountedRef = useRef<boolean>(true);

  // State
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [hasFirstFrame, setHasFirstFrame] = useState<boolean>(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [showPlayOverlay, setShowPlayOverlay] = useState<boolean>(false);

  // Telemetry metrics tracking
  const loadStartTimeRef = useRef<number>(0);
  const playStartTimeRef = useRef<number>(0);
  const bufferStartTimeRef = useRef<number>(0);
  const totalPlaySecRef = useRef<number>(0);
  const totalBufferSecRef = useRef<number>(0);
  const retryCountRef = useRef<number>(0);
  const lastTapTimeRef = useRef<number>(0);

  // Normalize source URL (guarantee https if protocol-relative or bare domain)
  const normalizedSrc = React.useMemo(() => {
    if (!src) return "";
    const clean = src.trim();
    if (clean.startsWith("//")) return `https:${clean}`;
    if (!clean.startsWith("http://") && !clean.startsWith("https://") && !clean.startsWith("/") && !clean.startsWith("data:") && !clean.startsWith("blob:")) {
      return `https://${clean}`;
    }
    return clean;
  }, [src]);

  const isHls = normalizedSrc.includes(".m3u8");

  // Keep track of component mount state
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Update telemetry helper
  const emitMetrics = useCallback(() => {
    if (!onPlaybackMetrics || !videoRef.current) return;
    const video = videoRef.current;

    let dropped = 0;
    if (typeof (video as any).getVideoPlaybackQuality === "function") {
      const q = (video as any).getVideoPlaybackQuality();
      dropped = q.droppedVideoFrames || 0;
    }

    let bufferAhead = 0;
    if (video.buffered && video.buffered.length > 0) {
      for (let i = 0; i < video.buffered.length; i++) {
        if (video.buffered.start(i) <= video.currentTime && video.currentTime <= video.buffered.end(i)) {
          bufferAhead = Math.max(0, video.buffered.end(i) - video.currentTime);
          break;
        }
      }
    }

    const totalPlay = totalPlaySecRef.current;
    const totalBuf = totalBufferSecRef.current;
    const ratio = totalPlay > 0 ? totalBuf / (totalPlay + totalBuf) : 0;

    onPlaybackMetrics({
      timeToFirstFrameMs: loadStartTimeRef.current > 0 ? Date.now() - loadStartTimeRef.current : null,
      totalPlayDurationSec: totalPlay,
      totalBufferingDurationSec: totalBuf,
      rebufferingRatio: ratio,
      droppedFrames: dropped,
      bufferAheadSec: bufferAhead,
      playbackErrors: retryCountRef.current,
    });
  }, [onPlaybackMetrics]);

  // Video Source Management & Lifecycle
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !normalizedSrc) return;

    // Destroy existing HLS session if source changed
    const destroyHls = () => {
      if (hlsRef.current) {
        try {
          hlsRef.current.destroy();
        } catch (_) {}
        hlsRef.current = null;
      }
    };

    // 1. ACTIVE OR ADJACENT: Attach video source to warm the connection and metadata
    if (isActive || isAdjacent) {
      // Direct progressive MP4 / WebM
      if (!isHls) {
        destroyHls();
        if (video.getAttribute("src") !== normalizedSrc) {
          video.src = normalizedSrc;
        }
      } else {
        // HLS Stream: Check native Safari WebKit first
        if (video.canPlayType("application/vnd.apple.mpegurl")) {
          destroyHls();
          if (video.getAttribute("src") !== normalizedSrc) {
            video.src = normalizedSrc;
          }
        } else {
          // MSE HLS on Chromium, Edge, Firefox, Android
          if (!hlsRef.current) {
            getHlsEngine()
              .then((Hls) => {
                if (!isMountedRef.current || !videoRef.current) return;
                if (Hls && Hls.isSupported && Hls.isSupported()) {
                  const hls = new Hls({
                    enableWorker: true,
                    lowLatencyMode: true,
                    backBufferLength: 30,
                    maxBufferLength: 10,
                    maxMaxBufferLength: 20,
                  });
                  hlsRef.current = hls;
                  hls.loadSource(normalizedSrc);
                  hls.attachMedia(videoRef.current);
                  hls.on(Hls.Events.ERROR, (_: any, data: any) => {
                    if (data.fatal) {
                      switch (data.type) {
                        case Hls.ErrorTypes.NETWORK_ERROR:
                          hls.startLoad();
                          break;
                        case Hls.ErrorTypes.MEDIA_ERROR:
                          hls.recoverMediaError();
                          break;
                        default:
                          destroyHls();
                          setPlaybackError("HLS playback failed");
                          break;
                      }
                    }
                  });
                } else {
                  // Fallback to direct src
                  videoRef.current.src = normalizedSrc;
                }
              })
              .catch(() => {
                if (videoRef.current) videoRef.current.src = normalizedSrc;
              });
          }
        }
      }

      // Handle active playback vs adjacent pause
      if (isActive) {
        if (isDataSaver) {
          // Data Saver mode: do not autoplay
          setIsPlaying(false);
          onPlayStateChange?.(false);
        } else {
          loadStartTimeRef.current = Date.now();
          const playPromise = video.play();
          if (playPromise !== undefined) {
            playPromise
              .then(() => {
                if (!isMountedRef.current) return;
                setIsPlaying(true);
                setIsBuffering(false);
                setPlaybackError(null);
                playStartTimeRef.current = Date.now();
                onPlayStateChange?.(true);
              })
              .catch((err) => {
                if (!isMountedRef.current) return;
                console.warn("[UnifiedReelPlayer] Autoplay prevented:", err?.message || err);
                setIsPlaying(false);
                onPlayStateChange?.(false);
              });
          }
        }
      } else if (isAdjacent) {
        // Next or previous reel: Keep source attached and warm, but pause.
        // DO NOT reset currentTime so returning to video is instant and preserves progress!
        video.pause();
        setIsPlaying(false);
        onPlayStateChange?.(false);
        emitMetrics();
      }
    } else {
      // DISTANT (outside virtual buffer): Pause and detach source to free decoder sessions on Android/iOS
      video.pause();
      setIsPlaying(false);
      onPlayStateChange?.(false);
      emitMetrics();
      destroyHls();
      if (video.getAttribute("src")) {
        video.removeAttribute("src");
        video.load();
      }
      setHasFirstFrame(false);
    }

    return () => {
      // Pause on unmount
      if (video) {
        video.pause();
      }
    };
  }, [isActive, isAdjacent, normalizedSrc, isHls, isDataSaver, onPlayStateChange]);

  // Audio Sync: Sync muted attribute directly to DOM element
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
  }, [isMuted]);

  // Background / Visibility Management: Pause when tab is minimized or screen locked
  useEffect(() => {
    const handleVisibility = () => {
      const video = videoRef.current;
      if (!video) return;

      if (document.visibilityState === "hidden") {
        video.pause();
        setIsPlaying(false);
        onPlayStateChange?.(false);
      } else if (isActive && !isDataSaver && !playbackError) {
        video.play().then(() => {
          setIsPlaying(true);
          onPlayStateChange?.(true);
        }).catch(() => {});
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [isActive, isDataSaver, playbackError, onPlayStateChange]);

  // Handle Playback Events
  const handleLoadedData = useCallback(() => {
    setHasFirstFrame(true);
    setIsBuffering(false);
    emitMetrics();
  }, [emitMetrics]);

  const handleTimeUpdate = useCallback(() => {
    if (!hasFirstFrame) {
      setHasFirstFrame(true);
    }
    if (playStartTimeRef.current > 0) {
      const now = Date.now();
      totalPlaySecRef.current += (now - playStartTimeRef.current) / 1000;
      playStartTimeRef.current = now;
    }
  }, [hasFirstFrame]);

  const handleWaiting = useCallback(() => {
    setIsBuffering(true);
    bufferStartTimeRef.current = Date.now();
  }, []);

  const handlePlaying = useCallback(() => {
    setIsBuffering(false);
    setHasFirstFrame(true);
    setIsPlaying(true);
    setPlaybackError(null);
    if (bufferStartTimeRef.current > 0) {
      totalBufferSecRef.current += (Date.now() - bufferStartTimeRef.current) / 1000;
      bufferStartTimeRef.current = 0;
    }
    playStartTimeRef.current = Date.now();
    onPlayStateChange?.(true);
    emitMetrics();
  }, [onPlayStateChange, emitMetrics]);

  const handlePause = useCallback(() => {
    setIsPlaying(false);
    onPlayStateChange?.(false);
    if (playStartTimeRef.current > 0) {
      totalPlaySecRef.current += (Date.now() - playStartTimeRef.current) / 1000;
      playStartTimeRef.current = 0;
    }
    emitMetrics();
  }, [onPlayStateChange, emitMetrics]);

  const handleError = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.getAttribute("src")) return;

    setIsBuffering(false);
    retryCountRef.current += 1;

    // Attempt auto-retry up to 2 times for transient CDN network glitches
    if (retryCountRef.current <= 2) {
      console.warn(`[UnifiedReelPlayer] Retrying video stream (attempt ${retryCountRef.current})...`);
      setTimeout(() => {
        if (!isMountedRef.current || !videoRef.current) return;
        videoRef.current.load();
        if (isActive && !isDataSaver) {
          videoRef.current.play().catch(() => {});
        }
      }, 800);
    } else {
      setPlaybackError("Failed to load video stream");
      emitMetrics();
    }
  }, [isActive, isDataSaver, emitMetrics]);

  // Tap Interactions (Single Tap: Play/Pause toggle, Double Tap: Like)
  const handlePlayerClick = useCallback((e: React.MouseEvent) => {
    const now = Date.now();
    const DOUBLE_TAP_THRESHOLD = 300;

    if (now - lastTapTimeRef.current < DOUBLE_TAP_THRESHOLD) {
      lastTapTimeRef.current = 0;
      onDoubleTap?.(e);
      return;
    }
    lastTapTimeRef.current = now;

    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      if (!video.getAttribute("src")) {
        video.src = normalizedSrc;
      }
      video.play().then(() => {
        setIsPlaying(true);
        onPlayStateChange?.(true);
        setShowPlayOverlay(true);
        setTimeout(() => setShowPlayOverlay(false), 600);
      }).catch(() => {});
    } else {
      video.pause();
      setIsPlaying(false);
      onPlayStateChange?.(false);
      setShowPlayOverlay(true);
      setTimeout(() => setShowPlayOverlay(false), 600);
    }

    onSingleTap?.();
  }, [normalizedSrc, onDoubleTap, onSingleTap, onPlayStateChange]);

  const handleManualPlay = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    if (!video.getAttribute("src")) {
      video.src = normalizedSrc;
    }
    video.play().then(() => {
      setIsPlaying(true);
      onPlayStateChange?.(true);
    }).catch(() => {});
  }, [normalizedSrc, onPlayStateChange]);

  const handleRetry = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    retryCountRef.current = 0;
    setPlaybackError(null);
    const video = videoRef.current;
    if (video) {
      video.src = normalizedSrc;
      video.load();
      video.play().catch(() => {});
    }
  }, [normalizedSrc]);

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-black flex items-center justify-center select-none ${className}`}
      onClick={handlePlayerClick}
      style={{ touchAction: "pan-y", contain: "layout paint" }}
    >
      {/* 1. Ambient Blurred Backdrop: Fills letterbox with soft background ambient glow without distortion */}
      {poster && (isActive || isAdjacent) && !isDataSaver && (
        <div
          className="absolute inset-0 bg-cover bg-center blur-2xl opacity-30 scale-110 pointer-events-none transition-opacity duration-500"
          style={{
            backgroundImage: `url(${poster})`,
            contain: "paint",
          }}
        />
      )}

      {/* 2. Zero-Layout-Shift Smooth Poster: Crossfades smoothly once video decodes first frame */}
      {poster && (
        <div
          className={`absolute inset-0 bg-contain bg-center transition-opacity duration-300 pointer-events-none ${
            hasFirstFrame && isPlaying ? "opacity-0" : "opacity-100"
          }`}
          style={{
            backgroundImage: `url(${poster})`,
            backgroundRepeat: "no-repeat",
            backgroundPosition: "center",
          }}
        />
      )}

      {/* 3. Core High-Performance Video Element */}
      <video
        ref={videoRef}
        playsInline
        webkit-playsinline="true"
        x5-playsinline="true"
        loop={loop}
        muted={isMuted}
        preload={isActive ? "auto" : isAdjacent ? "metadata" : "none"}
        onLoadedData={handleLoadedData}
        onTimeUpdate={handleTimeUpdate}
        onWaiting={handleWaiting}
        onPlaying={handlePlaying}
        onPause={handlePause}
        onError={handleError}
        className={`relative z-10 h-full w-full drop-shadow-2xl ${
          objectFit === "cover" ? "object-cover" : "object-contain"
        }`}
      />

      {/* 4. Buffering Indicator */}
      {isBuffering && isPlaying && !playbackError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
          <div className="flex items-center gap-2.5 rounded-full bg-black/70 px-4 py-2 border border-white/20 backdrop-blur-md shadow-2xl">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
            <span className="text-xs font-semibold text-white/90">Loading stream...</span>
          </div>
        </div>
      )}

      {/* 5. Play / Pause Overlay Flash Icon */}
      {showPlayOverlay && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none animate-ping">
          <div className="rounded-full bg-black/60 p-4 backdrop-blur-md border border-white/20">
            <PlayIcon className="h-10 w-10 text-white drop-shadow-lg" />
          </div>
        </div>
      )}

      {/* 6. Data Saver Manual Play CTA */}
      {isDataSaver && !isPlaying && !playbackError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center">
          <button
            type="button"
            onClick={handleManualPlay}
            className="flex items-center gap-2 rounded-full bg-black/80 px-5 py-2.5 text-sm font-semibold text-white border border-amber-400/50 shadow-2xl hover:scale-105 active:scale-95 transition-transform"
          >
            <span className="text-amber-400 text-base">⚡</span>
            <span>Tap to Play Video</span>
            <span className="text-xs text-white/60">(Data Saver)</span>
          </button>
        </div>
      )}

      {/* 7. Error & Retry UI */}
      {playbackError && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/80 p-6 text-center">
          <p className="text-sm font-semibold text-white/90 mb-3">{playbackError}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-2 rounded-full bg-amber-500 hover:bg-amber-400 text-black px-4 py-2 text-xs font-bold transition-transform active:scale-95"
          >
            <ArrowPathIcon className="h-3.5 w-3.5" />
            <span>Tap to Retry</span>
          </button>
        </div>
      )}
    </div>
  );
}

export const UnifiedReelPlayer = memo(UnifiedReelPlayerBase);

