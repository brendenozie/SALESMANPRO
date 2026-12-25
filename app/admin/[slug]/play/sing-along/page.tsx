// app/play/sing-along/page.tsx
"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  HiArrowLeft,
  HiMusicalNote,
  HiPlay,
  HiStar,
  HiSparkles,
  HiFilm,
  HiMicrophone,
  HiSpeakerWave,
} from "react-icons/hi2";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";
import { getEarnedStars, addEarnedStars } from "@/lib/school/rewardStore";

interface SongItem {
  id: string;
  slug: string;
  title: string;
  emoji: string;
  description: string;
  audio: string | null;
  videoUrl: string | null;
  hasTimedLyrics: boolean;
  theme: {
    wellBg: string;
    iconColor: string;
    borderBottom: string;
    hoverRing: string;
  };
}

const CARD_THEMES = [
  {
    wellBg: "bg-amber-100 dark:bg-amber-900/40",
    iconColor: "text-amber-500",
    borderBottom: "border-b-amber-200 dark:border-b-amber-900",
    hoverRing: "hover:ring-amber-200",
  },
  {
    wellBg: "bg-sky-100 dark:bg-sky-900/40",
    iconColor: "text-sky-600 dark:text-sky-400",
    borderBottom: "border-b-sky-200 dark:border-b-sky-900",
    hoverRing: "hover:ring-sky-200",
  },
  {
    wellBg: "bg-emerald-100 dark:bg-emerald-900/40",
    iconColor: "text-emerald-600 dark:text-emerald-400",
    borderBottom: "border-b-emerald-200 dark:border-b-emerald-900",
    hoverRing: "hover:ring-emerald-200",
  },
];

const sampleSongs: SongItem[] = [
  {
    id: "twinkle-twinkle",
    slug: "twinkle-twinkle",
    title: "Twinkle, Twinkle Little Star",
    emoji: "🌟",
    description: "Sing along with gentle lullaby notes and glowing star lyrics!",
    audio: "/audio/twinkle.mp3",
    videoUrl: null,
    hasTimedLyrics: true,
    theme: CARD_THEMES[0],
  },
  {
    id: "wheels-on-the-bus",
    slug: "wheels-on-the-bus",
    title: "Wheels on the Bus",
    emoji: "🚌",
    description: "Swish, beep, and clap along to every verse on the big yellow bus!",
    audio: "/audio/wheels.mp3",
    videoUrl: null,
    hasTimedLyrics: true,
    theme: CARD_THEMES[1],
  },
  {
    id: "old-macdonald",
    slug: "old-macdonald",
    title: "Old MacDonald Had a Farm",
    emoji: "🐷",
    description: "Make playful animal sounds with cows, ducks, pigs, and sheep!",
    audio: "/audio/macdonald.mp3",
    videoUrl: null,
    hasTimedLyrics: true,
    theme: CARD_THEMES[2],
  },
];

const XYLOPHONE_KEYS = [
  { note: "Do", freq: 261.63, color: "bg-rose-400 border-b-rose-600", height: "h-28" },
  { note: "Re", freq: 293.66, color: "bg-orange-400 border-b-orange-600", height: "h-26" },
  { note: "Mi", freq: 329.63, color: "bg-amber-400 border-b-amber-600", height: "h-24" },
  { note: "Fa", freq: 349.23, color: "bg-emerald-400 border-b-emerald-600", height: "h-23" },
  { note: "Sol", freq: 392.0, color: "bg-sky-400 border-b-sky-600", height: "h-22" },
  { note: "La", freq: 440.0, color: "bg-indigo-400 border-b-indigo-600", height: "h-21" },
  { note: "Ti", freq: 493.88, color: "bg-violet-400 border-b-violet-600", height: "h-20" },
];

export default function SingAlongPage() {
  const router = useRouter();
  const params = useParams();
  const slug = Array.isArray(params?.slug)
    ? params.slug[0]
    : (params?.slug as string) || "";
  const effectiveSlug = slug || "educational-online-courses";

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [songs, setSongs] = useState<SongItem[]>(sampleSongs);
  const [isLoading, setIsLoading] = useState(true);
  const [stars, setStars] = useState<number>(6);
  const [activeNote, setActiveNote] = useState<string | null>(null);
  const [notesPlayedCount, setNotesPlayedCount] = useState(0);
  const [musicStarClaimed, setMusicStarClaimed] = useState(false);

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

  useEffect(() => {
    const fetchSongs = async () => {
      setIsLoading(true);
      try {
        const response = await fetch(
          `/api/admin/activities?companySlug=${encodeURIComponent(
            slug
          )}&type=sing-along`
        );
        if (response.ok) {
          const resData = await response.json();
          const live = resData?.data?.activities || [];
          if (Array.isArray(live) && live.length > 0) {
            const mapped: SongItem[] = live.map(
              (course: Record<string, unknown>, idx: number) => {
                const content =
                  (course.content as Record<string, unknown>) || {};
                return {
                  id: String(course.id),
                  slug: String(content.slug || course.id),
                  title: String(course.title || "Sing-Along Rhyme"),
                  emoji:
                    (course.activityType as { icon?: string } | undefined)
                      ?.icon || "🎵",
                  description: String(
                    course.description ||
                    course.instructions ||
                    "Sing along with rhythm, movement, and cheerful phonics!"
                  ),
                  audio:
                    (content.audioUrl as string | undefined) ||
                    (course.mediaAsset as { url?: string } | undefined)?.url ||
                    null,
                  videoUrl: (content.videoUrl as string | undefined) || null,
                  hasTimedLyrics:
                    Array.isArray(content.timedLyrics) &&
                    content.timedLyrics.length > 0,
                  theme: CARD_THEMES[idx % CARD_THEMES.length],
                };
              }
            );
            setSongs(mapped);
          } else {
            setSongs(sampleSongs);
          }
        } else {
          setSongs(sampleSongs);
        }
      } catch {
        setSongs(sampleSongs);
      } finally {
        setIsLoading(false);
      }
    };

    fetchSongs();
  }, [slug]);

  const playNoteTone = (freq: number, noteLabel?: string) => {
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
      gain.gain.setValueAtTime(0.22, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);

      if (noteLabel) {
        setActiveNote(noteLabel);
        setTimeout(() => setActiveNote(null), 250);
        const nextCount = notesPlayedCount + 1;
        setNotesPlayedCount(nextCount);
        if (nextCount >= 5 && !musicStarClaimed) {
          addEarnedStars(effectiveSlug, 1);
          setMusicStarClaimed(true);
        }
      }
    } catch {
      // Silently ignore on restricted devices
    }
  };

  const playDemoMelody = () => {
    const melody = [
      { freq: 261.63, note: "Do", delay: 0 },
      { freq: 261.63, note: "Do", delay: 320 },
      { freq: 392.0, note: "Sol", delay: 640 },
      { freq: 392.0, note: "Sol", delay: 960 },
      { freq: 440.0, note: "La", delay: 1280 },
      { freq: 440.0, note: "La", delay: 1600 },
      { freq: 392.0, note: "Sol", delay: 1920 },
    ];
    melody.forEach((step) => {
      setTimeout(() => playNoteTone(step.freq, step.note), step.delay);
    });
  };

  const handleSongSelect = (song: SongItem) => {
    playNoteTone(523.25); // C5 chime
    if (audioRef.current && song.audio) {
      audioRef.current.src = song.audio;
      audioRef.current.play().catch(() => { });
    }
    const basePath = slug
      ? `/admin/${slug}/play/sing-along`
      : "/play/sing-along";
    router.push(`${basePath}/${song.slug || song.id}`);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-8">
      {/* Persistent Sticker Album Dock */}
      <StickerAlbumModal schoolSlug={effectiveSlug} />

      <div className="max-w-5xl mx-auto w-full space-y-6 sm:space-y-8">
        {/* Top Navigation Bar */}
        <nav className="flex items-center justify-between gap-4">
          <Link
            href={slug ? `/admin/${slug}/play` : "/play"}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold shadow-sm border border-slate-200/80 dark:border-slate-800 transition active:scale-95"
          >
            <HiArrowLeft className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>Back to Play Hub</span>
          </Link>

          <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FFFBEB] dark:bg-slate-950 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300 text-xs sm:text-sm font-extrabold shadow-sm">
            <HiStar className="w-4 h-4 text-amber-400" />
            <span>{stars} Stars</span>
          </div>
        </nav>

        {/* Sing-Along Hero Header */}
        <header className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-amber-100 dark:bg-amber-900/40 border-2 border-amber-200 dark:border-amber-900 flex items-center justify-center text-amber-500 shrink-0">
              <HiMusicalNote className="w-9 h-9 sm:w-10 sm:h-10" />
            </div>

            <div>
              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                Sing-Along Rhymes
              </h1>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 font-medium mt-1">
                Tap a song to sing along with rhythm, actions, and phonics
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#ECE8FF] text-[#5B46E8] text-xs font-extrabold shrink-0">
            <HiSparkles className="w-4 h-4" />
            <span>Music &amp; Rhythm Stage</span>
          </div>
        </header>

        {/* Song Selection Grid */}
        <section aria-labelledby="song-list-heading" className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2
              id="song-list-heading"
              className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight"
            >
              Choose a Song
            </h2>
            <span className="text-xs font-bold text-slate-400">
              Tap any song card to sing
            </span>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-56 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 animate-pulse flex flex-col justify-between"
                >
                  <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800" />
                  <div className="space-y-2">
                    <div className="h-5 w-3/4 rounded-lg bg-slate-100 dark:bg-slate-800" />
                    <div className="h-4 w-full rounded-lg bg-slate-100 dark:bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {songs.map((song) => (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => handleSongSelect(song)}
                  className={`group bg-white dark:bg-slate-900 rounded-3xl p-6 text-left border border-slate-200/80 dark:border-slate-800 border-b-4 ${song.theme.borderBottom} shadow-sm hover:shadow-md hover:-translate-y-1 active:translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col justify-between focus:outline-none focus:ring-4 ${song.theme.hoverRing}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-16 h-16 rounded-2xl ${song.theme.wellBg} flex items-center justify-center text-4xl group-hover:scale-105 transition-transform duration-200 select-none`}
                    >
                      {song.emoji}
                    </div>

                    <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-[#5B46E8] text-slate-400 group-hover:text-white flex items-center justify-center transition-colors">
                      <HiPlay className="w-5 h-5 translate-x-0.5" />
                    </div>
                  </div>

                  <div className="mt-6 space-y-2">
                    <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 group-hover:text-[#5B46E8] transition-colors leading-snug">
                      {song.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium leading-relaxed">
                      {song.description}
                    </p>

                    {(song.videoUrl || song.hasTimedLyrics) && (
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        {song.videoUrl && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200/80">
                            <HiFilm className="w-3.5 h-3.5" />
                            <span>Video</span>
                          </span>
                        )}
                        {song.hasTimedLyrics && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-[#FFFBEB] dark:bg-slate-950 text-amber-700 dark:text-amber-300 border border-amber-200/80">
                            <HiMicrophone className="w-3.5 h-3.5" />
                            <span>Karaoke Lyrics</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Interactive 7-Note Rainbow Xylophone */}
        <section
          aria-labelledby="xylophone-heading"
          className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-500 flex items-center justify-center shrink-0">
                <HiMusicalNote className="w-6 h-6" />
              </div>
              <div>
                <h2
                  id="xylophone-heading"
                  className="text-base sm:text-lg font-black text-slate-900 dark:text-white"
                >
                  Rainbow Xylophone Warm-Up
                </h2>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Tap the colorful keys to play musical notes{" "}
                  {musicStarClaimed && "• +1 Music Star Earned!"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={playDemoMelody}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[#ECE8FF] hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-[#5B46E8] text-xs font-extrabold transition active:scale-95 cursor-pointer"
            >
              <HiSpeakerWave className="w-4 h-4" />
              <span>Play Twinkle Tune</span>
            </button>
          </div>

          <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end pt-2 bg-[#F8F9FA] dark:bg-slate-950 p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            {XYLOPHONE_KEYS.map((key) => {
              const isPressed = activeNote === key.note;
              return (
                <button
                  key={key.note}
                  type="button"
                  onClick={() => playNoteTone(key.freq, key.note)}
                  className={`${key.height} ${key.color} rounded-2xl border-b-4 text-white font-black text-xs sm:text-sm flex flex-col items-center justify-between py-3 shadow-sm transition-transform cursor-pointer select-none ${isPressed
                      ? "translate-y-1 scale-95 brightness-110"
                      : "hover:-translate-y-0.5 active:translate-y-1"
                    }`}
                >
                  <span className="w-2 h-2 rounded-full bg-white/60 dark:bg-slate-900/60" />
                  <span>{key.note}</span>
                  <span className="w-2 h-2 rounded-full bg-white/60 dark:bg-slate-900/60" />
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Audio Element for Optional Preview Sound */}
      <audio ref={audioRef} className="hidden" />

      <footer className="max-w-5xl mx-auto w-full mt-10 pt-4 text-center">
        <p className="text-xs font-semibold text-slate-400">
          Singing and rhythm help build listening, speech, and memory skills
        </p>
      </footer>
    </div>
  );
}