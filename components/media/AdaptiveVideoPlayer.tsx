"use client";

import React from "react";
import { UnifiedReelPlayer } from "./UnifiedReelPlayer";

interface AdaptiveVideoPlayerProps {
  src: string;
  poster?: string;
  className?: string;
  autoPlay?: boolean;
  loop?: boolean;
  isMuted?: boolean;
}

/**
 * AdaptiveVideoPlayer:
 * Upgraded to use the high-performance, resilient UnifiedReelPlayer engine.
 * Supports both HLS adaptive streaming (.m3u8) and progressive MP4/WebM delivery.
 */
export default function AdaptiveVideoPlayer({
  src,
  poster,
  className = "w-full aspect-video rounded-2xl bg-black overflow-hidden",
  autoPlay = true,
  loop = true,
  isMuted = false,
}: AdaptiveVideoPlayerProps) {
  return (
    <div className={className}>
      <UnifiedReelPlayer
        src={src}
        poster={poster}
        isActive={autoPlay}
        isAdjacent={true}
        isMuted={isMuted}
        loop={loop}
        objectFit="contain"
      />
    </div>
  );
}
