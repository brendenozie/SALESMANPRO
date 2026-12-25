// app/play/story-time/page.tsx
"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  HiArrowLeft,
  HiBookOpen,
  HiPlay,
  HiStar,
  HiSparkles,
  HiSpeakerWave,
  HiArrowPath,
  HiClock,
} from "react-icons/hi2";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";
import { getEarnedStars, addEarnedStars } from "@/lib/school/rewardStore";
import { speakWord } from "@/lib/school/phonicsUtils";

interface StoryItem {
  id: string;
  slug: string;
  title: string;
  emoji: string;
  summary: string;
  readTime: string;
  themeTag: string;
  imageUrl: string | null;
  audioUrl: string | null;
  theme: {
    coverBg: string;
    borderBottom: string;
    hoverRing: string;
    badgeBg: string;
    badgeText: string;
  };
}

const BOOK_THEMES = [
  {
    coverBg: "bg-violet-100 dark:bg-violet-900/40",
    borderBottom: "border-b-violet-200 dark:border-b-violet-900",
    hoverRing: "hover:ring-violet-200",
    badgeBg: "bg-violet-50 dark:bg-violet-950/40",
    badgeText: "text-violet-700 dark:text-violet-300",
  },
  {
    coverBg: "bg-rose-100 dark:bg-rose-900/40",
    borderBottom: "border-b-rose-200 dark:border-b-rose-900",
    hoverRing: "hover:ring-rose-200",
    badgeBg: "bg-rose-50 dark:bg-rose-950/40",
    badgeText: "text-rose-700 dark:text-rose-300",
  },
  {
    coverBg: "bg-sky-100 dark:bg-sky-900/40",
    borderBottom: "border-b-sky-200 dark:border-b-sky-900",
    hoverRing: "hover:ring-sky-200",
    badgeBg: "bg-sky-50 dark:bg-sky-950/40",
    badgeText: "text-sky-700 dark:text-sky-300",
  },
];

const sampleStories: StoryItem[] = [
  {
    id: "the-little-bear",
    slug: "the-little-bear",
    title: "The Little Bear Who Lost His Roar",
    emoji: "🐻",
    summary:
      "Join Barnaby Bear through Whispering Woods as his forest friends help him find his gentle voice.",
    readTime: "3 min read",
    themeTag: "Friendship & Kindness",
    imageUrl: null,
    audioUrl: "/audio/bear-roar.mp3",
    theme: BOOK_THEMES[0],
  },
  {
    id: "brave-princess-lily",
    slug: "brave-princess-lily",
    title: "Brave Princess Lily",
    emoji: "👑",
    summary:
      "Follow Princess Lily as she solves riddles and crosses Rainbow Bridge to rescue a lost baby dragon.",
    readTime: "4 min read",
    themeTag: "Courage & Wonder",
    imageUrl: null,
    audioUrl: "/audio/princess-lily.mp3",
    theme: BOOK_THEMES[1],
  },
  {
    id: "the-giggle-monster",
    slug: "the-giggle-monster",
    title: "The Giggle Monster",
    emoji: "👾",
    summary:
      "Meet Toby, a fuzzy blue monster whose silly belly laughs turn every rainy afternoon into a party!",
    readTime: "3 min read",
    themeTag: "Silly & Fun",
    imageUrl: null,
    audioUrl: "/audio/giggle-monster.mp3",
    theme: BOOK_THEMES[2],
  },
];

const STORY_HEROES = [
  { emoji: "🦁", label: "a curious little lion" },
  { emoji: "🦉", label: "a wise baby owl" },
  { emoji: "🐢", label: "a speedy sea turtle" },
  { emoji: "🦊", label: "a clever red fox" },
];

const STORY_PLACES = [
  { emoji: "🌈", label: "on top of a fluffy rainbow cloud" },
  { emoji: "🏝️", label: "on a sparkling mango island" },
  { emoji: "🌳", label: "inside a giant talking baobab tree" },
  { emoji: "🚀", label: "aboard a shiny silver starship" },
];

const STORY_QUESTS = [
  { emoji: "🗝️", label: "who found a golden key that opens music boxes!" },
  { emoji: "🍓", label: "who baked giant strawberry pancakes for everyone!" },
  { emoji: "🎨", label: "who painted pictures that came alive!" },
  { emoji: "⭐", label: "who helped a lost shooting star bounce back home!" },
];

export default function StoryTimePage() {
  const router = useRouter();
  const params = useParams();
  const slug = Array.isArray(params?.slug)
    ? params.slug[0]
    : (params?.slug as string) || "";
  const effectiveSlug = slug || "educational-online-courses";

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [stories, setStories] = useState<StoryItem[]>(sampleStories);
  const [isLoading, setIsLoading] = useState(true);
  const [stars, setStars] = useState<number>(6);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Interactive Story Spinner State
  const [heroIdx, setHeroIdx] = useState(0);
  const [placeIdx, setPlaceIdx] = useState(0);
  const [questIdx, setQuestIdx] = useState(0);
  const [spinCount, setSpinCount] = useState(0);
  const [storyStarClaimed, setStoryStarClaimed] = useState(false);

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
    const fetchStories = async () => {
      setIsLoading(true);
      try {
        const response = await fetch(
          `/api/admin/activities?companySlug=${encodeURIComponent(
            slug
          )}&type=story-time`
        );
        if (response.ok) {
          const resData = await response.json();
          const liveActivities = resData?.data?.activities || [];
          if (Array.isArray(liveActivities) && liveActivities.length > 0) {
            const mapped: StoryItem[] = liveActivities.map(
              (act: Record<string, unknown>, idx: number) => {
                const content =
                  (act.content as Record<string, unknown>) || {};
                const rawImg =
                  (act.mediaAsset as { url?: string } | undefined)?.url ||
                  (content.coverUrl as string | undefined) ||
                  null;

                return {
                  id: String(act.id),
                  slug: String(content.slug || act.id),
                  title: String(act.title || "Storybook Adventure"),
                  emoji:
                    (act.activityType as { icon?: string } | undefined)
                      ?.icon || "📖",
                  summary: String(
                    act.description ||
                      act.instructions ||
                      "Open this picture book to read, listen, and explore together!"
                  ),
                  readTime: String(content.readTime || "3 min read"),
                  themeTag: String(content.themeTag || "Picture Book"),
                  imageUrl: rawImg,
                  audioUrl: (content.audioUrl as string | undefined) || null,
                  theme: BOOK_THEMES[idx % BOOK_THEMES.length],
                };
              }
            );
            setStories(mapped);
          } else {
            setStories(sampleStories);
          }
        } else {
          setStories(sampleStories);
        }
      } catch {
        setStories(sampleStories);
      } finally {
        setIsLoading(false);
      }
    };

    fetchStories();
  }, [slug]);

  const playPageChime = (freq = 523.25) => {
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
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
      // Silently ignore on restricted devices
    }
  };

  const handleStorySelect = (story: StoryItem) => {
    playPageChime(587.33); // D5 chime
    if (audioRef.current && story.audioUrl) {
      audioRef.current.src = story.audioUrl;
      audioRef.current.play().catch(() => {});
    }
    const basePath = slug
      ? `/admin/${slug}/play/story-time`
      : "/play/story-time";
    router.push(`${basePath}/${story.slug || story.id}`);
  };

  const handleSpinStory = () => {
    playPageChime(659.25); // E5 chime
    setHeroIdx((prev) => (prev + 1 + Math.floor(Math.random() * 2)) % STORY_HEROES.length);
    setPlaceIdx((prev) => (prev + 1 + Math.floor(Math.random() * 2)) % STORY_PLACES.length);
    setQuestIdx((prev) => (prev + 1 + Math.floor(Math.random() * 2)) % STORY_QUESTS.length);

    const nextSpins = spinCount + 1;
    setSpinCount(nextSpins);
    if (nextSpins >= 2 && !storyStarClaimed) {
      addEarnedStars(effectiveSlug, 1);
      setStoryStarClaimed(true);
    }
  };

  const currentHero = STORY_HEROES[heroIdx];
  const currentPlace = STORY_PLACES[placeIdx];
  const currentQuest = STORY_QUESTS[questIdx];
  const generatedStoryText = `Once upon a time, there was ${currentHero.label} ${currentPlace.label} ${currentQuest.label}`;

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

        {/* Story Time Hero Header */}
        <header className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-violet-100 dark:bg-violet-900/40 border-2 border-violet-200 dark:border-violet-900 flex items-center justify-center text-violet-600 dark:text-violet-400 shrink-0">
              <HiBookOpen className="w-9 h-9 sm:w-10 sm:h-10" />
            </div>

            <div>
              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                Story Time Library
              </h1>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 font-medium mt-1">
                Open a picture book to read, listen, and explore magical worlds
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#ECE8FF] text-[#5B46E8] text-xs font-extrabold shrink-0">
            <HiSparkles className="w-4 h-4" />
            <span>Reading &amp; Imagination</span>
          </div>
        </header>

        {/* Storybook Shelf Grid */}
        <section aria-labelledby="story-shelf-heading" className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2
              id="story-shelf-heading"
              className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight"
            >
              Pick a Picture Book
            </h2>
            <span className="text-xs font-bold text-slate-400">
              Tap any book cover to begin
            </span>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-72 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 animate-pulse flex flex-col justify-between"
                >
                  <div className="h-36 w-full rounded-2xl bg-slate-100 dark:bg-slate-800" />
                  <div className="space-y-2 pt-3">
                    <div className="h-5 w-3/4 rounded-lg bg-slate-100 dark:bg-slate-800" />
                    <div className="h-4 w-full rounded-lg bg-slate-100 dark:bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {stories.map((story) => {
                const showRealImage =
                  Boolean(story.imageUrl) && !failedImages[story.id];

                return (
                  <button
                    key={story.id}
                    type="button"
                    onClick={() => handleStorySelect(story)}
                    className={`group bg-white dark:bg-slate-900 rounded-3xl p-5 text-left border border-slate-200/80 dark:border-slate-800 border-b-4 ${story.theme.borderBottom} shadow-sm hover:shadow-md hover:-translate-y-1 active:translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col justify-between focus:outline-none focus:ring-4 ${story.theme.hoverRing}`}
                  >
                    {/* Illustrated Book Cover */}
                    <div
                      className={`relative w-full h-40 rounded-2xl ${story.theme.coverBg} overflow-hidden flex items-center justify-center`}
                    >
                      {showRealImage && story.imageUrl ? (
                        <img
                          src={story.imageUrl}
                          alt={story.title}
                          onError={() =>
                            setFailedImages((prev) => ({
                              ...prev,
                              [story.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <span className="text-6xl sm:text-7xl group-hover:scale-110 transition-transform duration-200 select-none">
                          {story.emoji}
                        </span>
                      )}

                      <div className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 dark:bg-slate-900/95 group-hover:bg-[#5B46E8] text-slate-600 dark:text-slate-300 group-hover:text-white flex items-center justify-center shadow-sm transition-colors">
                        <HiPlay className="w-4 h-4 translate-x-0.5" />
                      </div>

                      <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold shadow-2xs">
                        <HiClock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                        <span>{story.readTime}</span>
                      </span>
                    </div>

                    {/* Book Title & Summary */}
                    <div className="mt-4 space-y-1.5">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold ${story.theme.badgeBg} ${story.theme.badgeText}`}
                      >
                        {story.themeTag}
                      </span>
                      <h3 className="text-lg sm:text-xl font-black text-slate-800 dark:text-slate-100 group-hover:text-[#5B46E8] transition-colors leading-snug">
                        {story.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium leading-relaxed line-clamp-2">
                        {story.summary}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Interactive Magic Story Starter Spinner */}
        <section
          aria-labelledby="story-spinner-heading"
          className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#ECE8FF] text-[#5B46E8] flex items-center justify-center shrink-0">
                <HiSparkles className="w-6 h-6" />
              </div>
              <div>
                <h2
                  id="story-spinner-heading"
                  className="text-base sm:text-lg font-black text-slate-900 dark:text-white"
                >
                  Magic Story Idea Spinner
                </h2>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Spin to invent your own bedtime tale{" "}
                  {storyStarClaimed && "• +1 Storyteller Star Earned!"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => speakWord(generatedStoryText)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#F8F9FA] dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 text-xs font-extrabold transition cursor-pointer"
              >
                <HiSpeakerWave className="w-4 h-4 text-[#5B46E8]" />
                <span>Hear Idea</span>
              </button>

              <button
                type="button"
                onClick={handleSpinStory}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[#5B46E8] hover:bg-[#4C38D6] text-white border-b-2 border-b-[#3F2DB8] text-xs font-extrabold transition active:translate-y-0.5 cursor-pointer"
              >
                <HiArrowPath className="w-4 h-4" />
                <span>Spin New Story</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-[#F8F9FA] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center gap-3">
              <span className="text-3xl select-none">{currentHero.emoji}</span>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                  1. Hero
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 capitalize">
                  {currentHero.label}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#F8F9FA] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center gap-3">
              <span className="text-3xl select-none">{currentPlace.emoji}</span>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                  2. Setting
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">
                  {currentPlace.label}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#F8F9FA] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center gap-3">
              <span className="text-3xl select-none">{currentQuest.emoji}</span>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                  3. Adventure
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">
                  {currentQuest.label}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Audio Element for Optional Preview Sound */}
      <audio ref={audioRef} className="hidden" />

      <footer className="max-w-5xl mx-auto w-full mt-10 pt-4 text-center">
        <p className="text-xs font-semibold text-slate-400">
          Reading together every day grows vocabulary, curiosity, and big dreams
        </p>
      </footer>
    </div>
  );
}