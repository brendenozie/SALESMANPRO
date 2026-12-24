"use client";

import React, { useEffect, useRef, useState } from "react";

/**
 * Plays a video or an episode with the browser's own controls: seek, volume, captions, full screen.
 * Streaming playlists (.m3u8) use hls.js where the browser cannot play them itself.
 */
export default function MediaPlayer({ src, poster, title, audio, onFailed }: { src: string; poster?: string; title: string; audio?: boolean; onFailed?: () => void }) {
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setFailed(false);
    let hls: any;
    let gone = false;
    const fail = () => {
      setFailed(true);
      onFailed?.();
    };
    if (/\.m3u8(\?|$)/i.test(src) && !el.canPlayType("application/vnd.apple.mpegurl")) {
      import("hls.js")
        .then(({ default: Hls }) => {
          if (gone) return;
          if (!Hls.isSupported()) return fail();
          hls = new Hls();
          hls.on(Hls.Events.ERROR, (_e: unknown, data: any) => data.fatal && fail());
          hls.loadSource(src);
          hls.attachMedia(el);
          el.play().catch(() => undefined);
        })
        .catch(fail);
    } else {
      el.src = src;
      el.play().catch(() => undefined); // A browser may refuse to start with sound. The play button is there.
    }
    return () => {
      gone = true;
      hls?.destroy();
      el.removeAttribute("src");
      el.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  const failure = failed && (
    <p role="alert" className="bg-slate-900 p-4 text-center text-sm text-white">
      This could not be played. Check your connection and press play again.
    </p>
  );
  const onError = () => {
    if (ref.current?.getAttribute("src")) {
      setFailed(true);
      onFailed?.();
    }
  };
  return audio ? (
    <div>
      <audio ref={ref} controls preload="metadata" aria-label={title} className="w-full" onError={onError} onPlaying={() => setFailed(false)} />
      {failure}
    </div>
  ) : (
    <div className="overflow-hidden rounded-xl bg-black">
      <video ref={ref} controls playsInline preload="metadata" poster={poster || undefined} aria-label={title} className="aspect-video w-full" onError={onError} onPlaying={() => setFailed(false)} />
      {failure}
    </div>
  );
}
