// app/admin/[slug]/play/sing-along/[songId]/page.tsx
"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  HiArrowLeft,
  HiMusicalNote,
  HiStar,
  HiPlay,
  HiPause,
  HiStop,
  HiMicrophone,
  HiAcademicCap,
  HiFilm,
  HiSparkles,
} from "react-icons/hi2";
import {
  formatTimeShort,
  getYouTubeEmbedUrl,
  isVideoSource,
  TimedLyric,
} from "@/lib/school/lyricsUtils";
import StudentVoiceRecorder from "@/components/school/StudentVoiceRecorder";
import { addEarnedStars, getEarnedStars } from "@/lib/school/rewardStore";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";
import ReadAloudButton from "@/components/school/ReadAloudButton";
import PupilCertificateModal, {
  CertificateData,
} from "@/components/school/PupilCertificateModal";

interface SongConfig {
  id?: string;
  title: string;
  icon: string;
  audio: string | null;
  videoUrl?: string | null;
  lyrics: string[];
  timedLyrics: TimedLyric[];
  melodyNotes?: number[];
}

const sampleSongsData: Record<string, SongConfig> = {
  "twinkle-twinkle": {
    title: "Twinkle, Twinkle Little Star",
    icon: "🌟",
    audio: "/audio/twinkle.mp3",
    lyrics: [
      "Twinkle, twinkle, little star,",
      "How I wonder what you are.",
      "Up above the world so high,",
      "Like a diamond in the sky.",
      "Twinkle, twinkle, little star,",
      "How I wonder what you are.",
    ],
    timedLyrics: [
      { time: 0, text: "Twinkle, twinkle, little star," },
      { time: 3.5, text: "How I wonder what you are." },
      { time: 7.0, text: "Up above the world so high," },
      { time: 10.5, text: "Like a diamond in the sky." },
      { time: 14.0, text: "Twinkle, twinkle, little star," },
      { time: 17.5, text: "How I wonder what you are." },
    ],
    melodyNotes: [
      261.63, 261.63, 392.0, 392.0, 440.0, 440.0, 392.0, 349.23, 349.23,
      329.63, 329.63, 293.66, 293.66, 261.63,
    ],
  },
  "wheels-on-the-bus": {
    title: "Wheels on the Bus",
    icon: "🚌",
    audio: "/audio/wheels.mp3",
    lyrics: [
      "The wheels on the bus go round and round,",
      "Round and round, round and round.",
      "The wheels on the bus go round and round,",
      "All through the town.",
    ],
    timedLyrics: [
      { time: 0, text: "The wheels on the bus go round and round," },
      { time: 3.2, text: "Round and round, round and round." },
      { time: 6.4, text: "The wheels on the bus go round and round," },
      { time: 9.6, text: "All through the town." },
    ],
    melodyNotes: [
      261.63, 349.23, 349.23, 349.23, 349.23, 440.0, 523.25, 440.0, 349.23,
      392.0, 329.63, 261.63,
    ],
  },
  "old-macdonald": {
    title: "Old MacDonald Had a Farm",
    icon: "🐷",
    audio: "/audio/macdonald.mp3",
    lyrics: [
      "Old MacDonald had a farm, E-I-E-I-O!",
      "And on his farm he had a cow, E-I-E-I-O!",
      "With a moo-moo here and a moo-moo there,",
      "Here a moo, there a moo, everywhere a moo-moo.",
      "Old MacDonald had a farm, E-I-E-I-O!",
    ],
    timedLyrics: [
      { time: 0, text: "Old MacDonald had a farm, E-I-E-I-O!" },
      { time: 3.5, text: "And on his farm he had a cow, E-I-E-I-O!" },
      { time: 7.0, text: "With a moo-moo here and a moo-moo there," },
      { time: 10.5, text: "Here a moo, there a moo, everywhere a moo-moo." },
      { time: 14.0, text: "Old MacDonald had a farm, E-I-E-I-O!" },
    ],
    melodyNotes: [
      349.23, 349.23, 349.23, 261.63, 293.66, 293.66, 261.63, 440.0, 440.0,
      392.0, 392.0, 349.23,
    ],
  },
};

export default function SingAlongViewPage() {
  const params = useParams();
  const slug = Array.isArray(params?.slug)
    ? params.slug[0]
    : (params?.slug as string) || "";
  const songSlug = Array.isArray(params?.songId)
    ? params.songId[0]
    : (params?.songId as string) || "";
  const effectiveSlug = slug || "educational-online-courses";

  const [currentSongData, setCurrentSongData] = useState<SongConfig | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [stars, setStars] = useState<number>(6);

  // Playback State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeLyricIndex, setActiveLyricIndex] = useState(0);
  const [useSynthFallback, setUseSynthFallback] = useState(false);
  const [songCompletedBanner, setSongCompletedBanner] = useState(false);

  // Certificate Modal State
  const [isCertificateOpen, setIsCertificateOpen] = useState(false);
  const [certificateData, setCertificateData] =
    useState<CertificateData | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeLineRef = useRef<HTMLDivElement | null>(null);
  const synthTimerRef = useRef<NodeJS.Timeout | null>(null);
  const noteStepRef = useRef<number>(0);

  useEffect(() => {
    setStars(getEarnedStars(effectiveSlug));
    const handleStarUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<{ stars?: number }>;
      if (customEvent.detail?.stars !== undefined) {
        setStars(customEvent.detail.stars);
      }
    };
    window.addEventListener("stars-updated", handleStarUpdate);
    return () => window.removeEventListener("stars-updated", handleStarUpdate);
  }, [effectiveSlug]);

  const stopSynthLoop = useCallback(() => {
    if (synthTimerRef.current) {
      clearInterval(synthTimerRef.current);
      synthTimerRef.current = null;
    }
  }, []);

  const playSoftNote = (freq: number) => {
    try {
      if (typeof window === "undefined") return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch {
      // Silently ignore
    }
  };

  // Fetch song data
  useEffect(() => {
    const fetchSong = async () => {
      setIsLoading(true);
      setUseSynthFallback(false);
      stopSynthLoop();

      if (sampleSongsData[songSlug]) {
        const sample = sampleSongsData[songSlug];
        setCurrentSongData(sample);
        const lastTime =
          sample.timedLyrics[sample.timedLyrics.length - 1]?.time ?? 16;
        setDuration(lastTime + 3.5);
        setIsLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `/api/admin/activities?companySlug=${encodeURIComponent(
            slug
          )}&type=sing-along`
        );
        if (response.ok) {
          const resData = await response.json();
          const liveActivities = resData?.data?.activities || [];
          const matched = liveActivities.find(
            (c: Record<string, unknown>) =>
              c.id === songSlug ||
              (c.content as { slug?: string } | undefined)?.slug ===
                songSlug ||
              (typeof c.title === "string" &&
                c.title
                  .toLowerCase()
                  .includes(String(songSlug).toLowerCase()))
          );

          if (matched) {
            const rawContent =
              (matched.content as Record<string, unknown>) || {};
            const rawAudio =
              (rawContent.audioUrl as string | undefined) ||
              (matched.mediaAsset as { url?: string } | undefined)?.url ||
              null;
            const rawVideo =
              (rawContent.videoUrl as string | undefined) ||
              (isVideoSource(
                rawAudio || undefined,
                rawContent.mediaType as string | undefined
              )
                ? rawAudio
                : null);
            const timedLyrics: TimedLyric[] = Array.isArray(
              rawContent.timedLyrics
            )
              ? (rawContent.timedLyrics as TimedLyric[])
              : [];
            const lyrics: string[] =
              Array.isArray(rawContent.lyrics) && rawContent.lyrics.length > 0
                ? (rawContent.lyrics as string[])
                : timedLyrics.map((t) => t.text);

            setCurrentSongData({
              id: String(matched.id),
              title: String(matched.title || "Sing-Along Rhyme"),
              icon:
                (matched.activityType as { icon?: string } | undefined)
                  ?.icon || "🎵",
              audio: rawAudio,
              videoUrl: rawVideo,
              lyrics:
                lyrics.length > 0
                  ? lyrics
                  : [
                      String(
                        matched.description || "Sing along with the music!"
                      ),
                    ],
              timedLyrics,
            });
            setIsLoading(false);
            return;
          }
        }
      } catch {
        // Fallback below
      }

      const fallback = sampleSongsData["twinkle-twinkle"];
      setCurrentSongData(fallback);
      setDuration(21);
      setIsLoading(false);
    };

    fetchSong();
  }, [songSlug, slug, stopSynthLoop]);

  const handleSongCompleted = useCallback(() => {
    stopSynthLoop();
    setIsPlaying(false);
    setCurrentTime(0);
    setActiveLyricIndex(0);
    setSongCompletedBanner(true);
    addEarnedStars(effectiveSlug, 2);

    fetch("/api/admin/activity-attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companySlug: effectiveSlug,
        activityId: currentSongData?.id || songSlug,
        isCompleted: true,
        data: {
          songTitle: currentSongData?.title,
          starsEarned: 2,
          completedAt: new Date().toISOString(),
        },
      }),
    }).catch(() => {});
  }, [stopSynthLoop, effectiveSlug, currentSongData, songSlug]);

  // Synchronized Karaoke Lyric Tracking
  useEffect(() => {
    if (
      !currentSongData?.timedLyrics ||
      currentSongData.timedLyrics.length === 0
    ) {
      return;
    }
    const timed = currentSongData.timedLyrics;
    let foundIndex = 0;
    for (let i = 0; i < timed.length; i++) {
      if (currentTime >= timed[i].time) {
        foundIndex = i;
      } else {
        break;
      }
    }
    setActiveLyricIndex(foundIndex);

    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [currentTime, currentSongData]);

  // Cleanup on unmount
  useEffect(() => {
    const audioEl = audioRef.current;
    const videoEl = videoRef.current;
    return () => {
      stopSynthLoop();
      if (audioEl) {
        audioEl.pause();
        audioEl.currentTime = 0;
      }
      if (videoEl) {
        videoEl.pause();
        videoEl.currentTime = 0;
      }
    };
  }, [stopSynthLoop]);

  const startSynthKaraoke = () => {
    stopSynthLoop();
    setUseSynthFallback(true);
    const totalDur = duration || 18;
    const notes = currentSongData?.melodyNotes || [
      261.63, 293.66, 329.63, 392.0, 440.0, 392.0,
    ];

    synthTimerRef.current = setInterval(() => {
      setCurrentTime((prev) => {
        const next = +(prev + 0.5).toFixed(1);
        const noteFreq = notes[noteStepRef.current % notes.length];
        playSoftNote(noteFreq);
        noteStepRef.current += 1;

        if (next >= totalDur) {
          handleSongCompleted();
          return 0;
        }
        return next;
      });
    }, 500);
  };

  const togglePlayPause = () => {
    const nextPlay = !isPlaying;
    setSongCompletedBanner(false);

    if (!nextPlay) {
      setIsPlaying(false);
      stopSynthLoop();
      videoRef.current?.pause();
      audioRef.current?.pause();
      return;
    }

    setIsPlaying(true);

    if (videoRef.current) {
      videoRef.current.play().catch(() => {});
      return;
    }

    if (useSynthFallback || !audioRef.current) {
      startSynthKaraoke();
      return;
    }

    audioRef.current.play().catch(() => {
      // Automatically engage built-in Web Audio melody karaoke if MP3 file is unavailable
      startSynthKaraoke();
    });
  };

  const stopSong = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    setActiveLyricIndex(0);
    noteStepRef.current = 0;
    stopSynthLoop();

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
  };

  const seekTo = (seconds: number) => {
    setCurrentTime(seconds);
    if (videoRef.current) {
      videoRef.current.currentTime = seconds;
      if (!isPlaying) {
        videoRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    } else if (useSynthFallback) {
      if (!isPlaying) {
        setIsPlaying(true);
        startSynthKaraoke();
      }
    } else if (audioRef.current) {
      audioRef.current.currentTime = seconds;
      if (!isPlaying) {
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            setIsPlaying(true);
            startSynthKaraoke();
          });
      }
    }
  };

  const handleOpenCertificate = () => {
    setCertificateData({
      studentName: "Little Star Singer",
      activityTitle: currentSongData?.title || "Sing-Along Performance",
      category: "Music & Rhythm",
      starsEarned: 2,
    });
    setIsCertificateOpen(true);
  };

  if (isLoading || !currentSongData) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm text-center space-y-3 max-w-sm w-full">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-500 flex items-center justify-center mx-auto animate-pulse">
            <HiMusicalNote className="w-7 h-7" />
          </div>
          <p className="text-base font-black text-slate-800 dark:text-slate-100">
            Tuning the music stage...
          </p>
        </div>
      </div>
    );
  }

  const youtubeEmbedUrl = getYouTubeEmbedUrl(
    currentSongData.videoUrl || currentSongData.audio || undefined
  );
  const hasTimedLyrics =
    Array.isArray(currentSongData.timedLyrics) &&
    currentSongData.timedLyrics.length > 0;
  const isDirectVideo = Boolean(currentSongData.videoUrl && !youtubeEmbedUrl);
  const fullLyricsText = currentSongData.lyrics.join(" ");

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans px-4 py-6 sm:px-8 sm:py-8 flex flex-col justify-between">
      {/* Persistent Sticker Album Dock */}
      <StickerAlbumModal schoolSlug={effectiveSlug} />

      <div className="max-w-4xl mx-auto w-full space-y-6">
        {/* Top Navigation Bar */}
        <nav className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={slug ? `/admin/${slug}/play/sing-along` : "/play/sing-along"}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold shadow-sm border border-slate-200/80 dark:border-slate-800 transition active:scale-95"
          >
            <HiArrowLeft className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>All Songs</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FFFBEB] dark:bg-slate-950 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300 text-xs sm:text-sm font-extrabold shadow-sm">
              <HiStar className="w-4 h-4 text-amber-400" />
              <span>{stars} Stars</span>
            </div>

            <button
              type="button"
              onClick={handleOpenCertificate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-[#ECE8FF] hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-[#5B46E8] text-xs sm:text-sm font-extrabold transition active:scale-95 cursor-pointer"
            >
              <HiAcademicCap className="w-4 h-4" />
              <span>Singer Diploma</span>
            </button>
          </div>
        </nav>

        {/* Song Header Banner */}
        <header className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-7 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className={`w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-amber-100 dark:bg-amber-900/40 border-2 border-amber-200 dark:border-amber-900 flex items-center justify-center text-4xl sm:text-5xl shrink-0 select-none transition-transform ${
                isPlaying ? "scale-105" : ""
              }`}
            >
              {currentSongData.icon}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                {currentSongData.videoUrl && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/40 px-2.5 py-0.5 rounded-lg border border-violet-200 dark:border-violet-900">
                    <HiFilm className="w-3.5 h-3.5" />
                    <span>Video</span>
                  </span>
                )}
                {hasTimedLyrics && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#5B46E8] bg-[#ECE8FF] px-2.5 py-0.5 rounded-lg">
                    <HiMicrophone className="w-3.5 h-3.5" />
                    <span>Synchronized Karaoke</span>
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
                {currentSongData.title}
              </h1>
            </div>
          </div>

          <div className="shrink-0">
            <ReadAloudButton
              text={`${currentSongData.title}. ${fullLyricsText}`}
              label="Read Lyrics"
            />
          </div>
        </header>

        {/* Main Karaoke & Media Stage */}
        <main className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-8 border border-slate-200/80 dark:border-slate-800 border-b-4 border-b-slate-200 dark:border-b-slate-800 shadow-sm space-y-6">
          {/* Video Embed / Direct Video / Visual Rhythm Stage */}
          {youtubeEmbedUrl ? (
            <div className="w-full aspect-video rounded-2xl overflow-hidden shadow-sm border border-slate-200 dark:border-slate-800">
              <iframe
                src={youtubeEmbedUrl}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                title={currentSongData.title}
              />
            </div>
          ) : isDirectVideo && currentSongData.videoUrl ? (
            <div className="w-full aspect-video rounded-2xl overflow-hidden shadow-sm bg-slate-950 border border-slate-200 dark:border-slate-800">
              <video
                ref={videoRef}
                src={currentSongData.videoUrl}
                controls
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={handleSongCompleted}
                onTimeUpdate={(e) =>
                  setCurrentTime(e.currentTarget.currentTime)
                }
                onLoadedMetadata={(e) =>
                  setDuration(e.currentTarget.duration)
                }
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            /* Tactile Audio-Only Visual Equalizer & Transport Bar */
            <div className="bg-[#F8F9FA] dark:bg-slate-950 rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 flex flex-col items-center gap-4">
              {/* Animated Equalizer Bars */}
              <div className="flex items-end justify-center gap-1.5 h-10">
                {[0.5, 0.9, 0.65, 1, 0.75, 0.95, 0.6, 0.85, 0.55].map(
                  (scale, idx) => (
                    <span
                      key={idx}
                      style={{
                        height: isPlaying ? `${Math.round(scale * 38)}px` : "10px",
                        transitionDelay: `${idx * 40}ms`,
                      }}
                      className={`w-2.5 rounded-full transition-all duration-300 ${
                        isPlaying ? "bg-[#5B46E8]" : "bg-slate-300 dark:bg-slate-600"
                      }`}
                    />
                  )
                )}
              </div>

              {/* Play / Pause & Reset Controls */}
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-[#5B46E8] hover:bg-[#4C38D6] text-white border-b-4 border-b-[#3F2DB8] font-black text-base shadow-sm transition active:translate-y-0.5 cursor-pointer"
                  aria-label={isPlaying ? "Pause song" : "Play song"}
                >
                  {isPlaying ? (
                    <>
                      <HiPause className="w-6 h-6" />
                      <span>Pause Music</span>
                    </>
                  ) : (
                    <>
                      <HiPlay className="w-6 h-6" />
                      <span>Sing Along Now</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={stopSong}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 shadow-2xs transition active:scale-95 cursor-pointer"
                  aria-label="Stop and restart song"
                  title="Stop & Restart"
                >
                  <HiStop className="w-6 h-6" />
                </button>
              </div>

              {/* Scrubber Timeline */}
              {duration > 0 && (
                <div className="w-full max-w-lg flex items-center gap-3 text-xs font-mono font-bold text-slate-500 dark:text-slate-400 pt-1">
                  <span>{formatTimeShort(currentTime)}</span>
                  <input
                    type="range"
                    min="0"
                    max={duration || 20}
                    step="0.1"
                    value={currentTime}
                    onChange={(e) => seekTo(parseFloat(e.target.value))}
                    className="flex-1 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-[#5B46E8]"
                    aria-label="Song timeline"
                  />
                  <span>{formatTimeShort(duration)}</span>
                </div>
              )}
            </div>
          )}

          {/* Completion Star Toast */}
          {songCompletedBanner && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-extrabold">
                <HiSparkles className="w-5 h-5 text-amber-500 shrink-0" />
                <span>
                  Wonderful singing! You earned +2 Golden Stars in your Star Jar.
                </span>
              </div>
              <button
                type="button"
                onClick={handleOpenCertificate}
                className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-amber-950 text-xs font-black transition cursor-pointer shrink-0"
              >
                View Diploma
              </button>
            </div>
          )}

          {/* Synchronized Karaoke Lyrics Box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                {hasTimedLyrics
                  ? "Tap any line to jump & sing along"
                  : "Song Lyrics"}
              </span>
              {isPlaying && (
                <span className="text-xs font-extrabold text-[#5B46E8]">
                  Singing Live...
                </span>
              )}
            </div>

            <div className="w-full max-h-[38vh] overflow-y-auto px-4 py-5 rounded-3xl bg-[#F8F9FA] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-center space-y-2.5">
              {hasTimedLyrics ? (
                currentSongData.timedLyrics.map(
                  (item: TimedLyric, index: number) => {
                    const isActive = isPlaying && index === activeLyricIndex;
                    const isPast = isPlaying && index < activeLyricIndex;

                    return (
                      <div
                        key={index}
                        ref={isActive ? activeLineRef : null}
                        onClick={() => seekTo(item.time)}
                        className={`cursor-pointer transition-all duration-200 py-3 px-5 rounded-2xl select-none ${
                          isActive
                            ? "bg-[#ECE8FF] border-2 border-[#7C5DFA] text-[#4C38D6] font-black text-xl sm:text-3xl shadow-sm scale-[1.02]"
                            : isPast
                            ? "text-slate-400 text-base sm:text-xl font-semibold"
                            : "text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 text-base sm:text-xl font-bold"
                        }`}
                        title={`Jump to ${formatTimeShort(item.time)}`}
                      >
                        {item.text}
                      </div>
                    );
                  }
                )
              ) : currentSongData.lyrics && currentSongData.lyrics.length > 0 ? (
                currentSongData.lyrics.map((line: string, index: number) => (
                  <p
                    key={index}
                    className="text-lg sm:text-2xl font-bold text-slate-800 dark:text-slate-100 py-1"
                  >
                    {line}
                  </p>
                ))
              ) : (
                <p className="text-base text-slate-400 font-semibold">
                  Sing along with the music!
                </p>
              )}
            </div>
          </div>

          {/* Student Voice Recorder Section */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <StudentVoiceRecorder
              activityId={songSlug}
              activityTitle={`Sing-Along: ${currentSongData.title}`}
              onRecordingComplete={() => addEarnedStars(effectiveSlug, 2)}
            />
          </div>
        </main>
      </div>

      {/* Hidden Audio Element for Live MP3 Tracks */}
      {currentSongData.audio && !currentSongData.videoUrl && (
        <audio
          ref={audioRef}
          src={currentSongData.audio}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            if (e.currentTarget.duration && !isNaN(e.currentTarget.duration)) {
              setDuration(e.currentTarget.duration);
            }
          }}
          onError={() => {
            // Gracefully switch to built-in Web Audio melody mode if audio file is missing
            setUseSynthFallback(true);
          }}
          onEnded={handleSongCompleted}
          className="hidden"
        />
      )}

      {certificateData && (
        <PupilCertificateModal
          isOpen={isCertificateOpen}
          onClose={() => setIsCertificateOpen(false)}
          data={certificateData}
        />
      )}

      <footer className="max-w-4xl mx-auto w-full mt-8 pt-4 text-center">
        <p className="text-xs font-semibold text-slate-400">
          Finish the song or record your voice to earn +2 Golden Stars
        </p>
      </footer>
    </div>
  );
}