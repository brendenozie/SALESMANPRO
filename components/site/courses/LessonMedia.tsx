'use client';

import React, { useEffect, useRef } from 'react';

/** YouTube and Vimeo pages are not video files, so they need their own player. */
export function embedUrl(src: string): string | null {
  try {
    const url = new URL(src);
    const host = url.hostname.replace(/^(www|m)\./, '');
    if (host === 'youtu.be') return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(url.pathname.slice(1).split('/')[0])}`;
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const id = url.searchParams.get('v') || /^\/(?:embed|shorts|live)\/([^/]+)/.exec(url.pathname)?.[1];
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const id = /(\d{6,})/.exec(url.pathname)?.[1];
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch { /* a relative address is a file of ours */ }
  return null;
}

export function LessonVideo({ src, title }: { src: string; title: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const embed = embedUrl(src);
  useEffect(() => {
    const el = video.current;
    if (!el || embed) return;
    let stop = () => {};
    let gone = false;
    if (/\.m3u8(\?|$)/.test(src) && !el.canPlayType('application/vnd.apple.mpegurl')) {
      import('hls.js').then(({ default: Hls }) => {
        if (gone || !Hls.isSupported()) return;
        const hls = new Hls();
        hls.loadSource(src);
        hls.attachMedia(el);
        stop = () => hls.destroy();
      });
    } else el.src = src;
    return () => { gone = true; stop(); };
  }, [src, embed]);
  return (
    <div className="aspect-video w-full overflow-hidden rounded-2xl border border-slate-800 bg-black">
      {embed
        ? <iframe src={embed} title={title} className="h-full w-full" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen />
        : <video ref={video} controls playsInline className="h-full w-full object-contain" />}
    </div>
  );
}

/** Lesson notes, with the [name](address) links the course builder writes for uploaded files. Never renders HTML. */
export function LessonText({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(/\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\)/g)) {
    parts.push(text.slice(at, m.index), <a key={m.index} href={m[2]} target="_blank" rel="noreferrer" className="font-semibold text-purple-600 underline dark:text-purple-400">{m[1]}</a>);
    at = m.index! + m[0].length;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}
