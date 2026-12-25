// app/play/puzzle-play/page.tsx
"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  HiArrowLeft,
  HiPuzzlePiece,
  HiSparkles,
  HiPlay,
  HiStar,
  HiLightBulb,
  HiCheckCircle,
  HiArrowPath,
} from "react-icons/hi2";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";
import { getEarnedStars, addEarnedStars } from "@/lib/school/rewardStore";

interface PuzzleItem {
  id: string;
  slug: string;
  type: string;
  emoji: string;
  description: string;
  skillTag: string;
  theme: {
    wellBg: string;
    iconColor: string;
    borderBottom: string;
    hoverRing: string;
  };
}

const CARD_THEMES = [
  {
    wellBg: "bg-emerald-100 dark:bg-emerald-900/40",
    iconColor: "text-emerald-600 dark:text-emerald-400",
    borderBottom: "border-b-emerald-200 dark:border-b-emerald-900",
    hoverRing: "hover:ring-emerald-200",
  },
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
];

const samplePuzzles: PuzzleItem[] = [
  {
    id: "shape-match",
    slug: "shape-match",
    type: "Shape Match",
    emoji: "🔺",
    description: "Match circles, triangles, squares, and stars to their cozy homes!",
    skillTag: "Geometry & Visual",
    theme: CARD_THEMES[0],
  },
  {
    id: "animal-shadows",
    slug: "animal-shadows",
    type: "Animal Shadows",
    emoji: "🦊",
    description: "Look closely at each silhouette and guess which friendly animal is hiding!",
    skillTag: "Observation & Logic",
    theme: CARD_THEMES[1],
  },
  {
    id: "number-order",
    slug: "number-order",
    type: "Number Order",
    emoji: "🔢",
    description: "Count along and place numbers in the right order from smallest to biggest!",
    skillTag: "Counting & Sequence",
    theme: CARD_THEMES[2],
  },
];

const MINI_CHALLENGES = [
  {
    question: "Which one is NOT a fruit?",
    items: [
      { id: "apple", emoji: "🍎", label: "Apple", isOdd: false },
      { id: "banana", emoji: "🍌", label: "Banana", isOdd: false },
      { id: "car", emoji: "🚗", label: "Red Car", isOdd: true },
      { id: "orange", emoji: "🍊", label: "Orange", isOdd: false },
    ],
    successMsg: "Spot on! A car is a vehicle, while apples, bananas, and oranges are yummy fruits.",
  },
  {
    question: "Which animal lives in the ocean?",
    items: [
      { id: "dog", emoji: "🐶", label: "Puppy", isOdd: false },
      { id: "whale", emoji: "🐳", label: "Blue Whale", isOdd: true },
      { id: "lion", emoji: "🦁", label: "Lion", isOdd: false },
      { id: "rabbit", emoji: "🐰", label: "Bunny", isOdd: false },
    ],
    successMsg: "Brilliant! The blue whale swims deep in the ocean.",
  },
  {
    question: "Which shape has 3 corners?",
    items: [
      { id: "circle", emoji: "🟠", label: "Circle", isOdd: false },
      { id: "square", emoji: "🟦", label: "Square", isOdd: false },
      { id: "triangle", emoji: "🔺", label: "Triangle", isOdd: true },
      { id: "heart", emoji: "💜", label: "Heart", isOdd: false },
    ],
    successMsg: "Awesome! A triangle always has 3 sides and 3 corners.",
  },
];

export default function PuzzlePlayHubPage() {
  const router = useRouter();
  const params = useParams();
  const slug = Array.isArray(params?.slug)
    ? params.slug[0]
    : (params?.slug as string) || "";
  const effectiveSlug = slug || "educational-online-courses";

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [puzzles, setPuzzles] = useState<PuzzleItem[]>(samplePuzzles);
  const [isLoading, setIsLoading] = useState(true);
  const [stars, setStars] = useState<number>(6);

  // Interactive Mini-Game State
  const [challengeIdx, setChallengeIdx] = useState(0);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [isSolved, setIsSolved] = useState(false);
  const [bonusClaimed, setBonusClaimed] = useState(false);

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
    const fetchPuzzles = async () => {
      setIsLoading(true);
      try {
        const response = await fetch(
          `/api/admin/activities?companySlug=${encodeURIComponent(
            slug
          )}&type=puzzle-play`
        );
        if (response.ok) {
          const resData = await response.json();
          const live = resData?.data?.activities || [];
          if (Array.isArray(live) && live.length > 0) {
            const mapped: PuzzleItem[] = live.map(
              (course: Record<string, unknown>, idx: number) => ({
                id: String(course.id),
                slug: String(course.id),
                type: String(course.title || "Logic Puzzle"),
                emoji:
                  (course.activityType as { icon?: string } | undefined)
                    ?.icon || "🧩",
                description: String(
                  course.description ||
                  course.instructions ||
                  "Solve colorful shapes, patterns, and matching challenges!"
                ),
                skillTag: "Logic & Patterns",
                theme: CARD_THEMES[idx % CARD_THEMES.length],
              })
            );
            setPuzzles(mapped);
          } else {
            setPuzzles(samplePuzzles);
          }
        } else {
          setPuzzles(samplePuzzles);
        }
      } catch {
        setPuzzles(samplePuzzles);
      } finally {
        setIsLoading(false);
      }
    };

    fetchPuzzles();
  }, [slug]);

  const playChime = (freq = 587.33) => {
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
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.32);
    } catch {
      // Ignore audio errors
    }
  };

  const handlePuzzleClick = (puzzleSlug: string) => {
    playChime(587.33); // D5
    if (audioRef.current) {
      audioRef.current.src = "/audio/puzzle-click.mp3";
      audioRef.current.play().catch(() => { });
    }
    const basePath = slug
      ? `/admin/${slug}/play/puzzle-play`
      : "/play/puzzle-play";
    router.push(`${basePath}/${puzzleSlug}`);
  };

  const currentChallenge = MINI_CHALLENGES[challengeIdx];

  const handleMiniPick = (item: { id: string; isOdd: boolean }) => {
    setPickedId(item.id);
    if (item.isOdd) {
      setIsSolved(true);
      playChime(783.99); // G5
      if (!bonusClaimed) {
        addEarnedStars(effectiveSlug, 1);
        setBonusClaimed(true);
      }
    } else {
      playChime(329.63); // E4 gentle boop
    }
  };

  const handleNextChallenge = () => {
    setChallengeIdx((prev) => (prev + 1) % MINI_CHALLENGES.length);
    setPickedId(null);
    setIsSolved(false);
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

        {/* Puzzle Quest Hero Header */}
        <header className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-emerald-100 dark:bg-emerald-900/40 border-2 border-emerald-200 dark:border-emerald-900 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <HiPuzzlePiece className="w-9 h-9 sm:w-10 sm:h-10" />
            </div>

            <div>
              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                Puzzle &amp; Shapes Quest
              </h1>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 font-medium mt-1">
                Match shapes, spot animal shadows, and solve fun number games
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#ECE8FF] text-[#5B46E8] text-xs font-extrabold shrink-0">
            <HiSparkles className="w-4 h-4" />
            <span>Logic &amp; Early Math</span>
          </div>
        </header>

        {/* Main Puzzle Quests Grid */}
        <section aria-labelledby="puzzle-quests-heading" className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2
              id="puzzle-quests-heading"
              className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight"
            >
              Pick a Puzzle Adventure
            </h2>
            <span className="text-xs font-bold text-slate-400">
              Tap any card to play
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
              {puzzles.map((puzzle) => (
                <button
                  key={puzzle.id}
                  type="button"
                  onClick={() => handlePuzzleClick(puzzle.slug)}
                  className={`group bg-white dark:bg-slate-900 rounded-3xl p-6 text-left border border-slate-200/80 dark:border-slate-800 border-b-4 ${puzzle.theme.borderBottom} shadow-sm hover:shadow-md hover:-translate-y-1 active:translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col justify-between focus:outline-none focus:ring-4 ${puzzle.theme.hoverRing}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-16 h-16 rounded-2xl ${puzzle.theme.wellBg} flex items-center justify-center text-4xl group-hover:scale-105 transition-transform duration-200 select-none`}
                    >
                      {puzzle.emoji}
                    </div>

                    <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-[#5B46E8] text-slate-400 group-hover:text-white flex items-center justify-center transition-colors">
                      <HiPlay className="w-5 h-5 translate-x-0.5" />
                    </div>
                  </div>

                  <div className="mt-6">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      {puzzle.skillTag}
                    </span>
                    <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 group-hover:text-[#5B46E8] transition-colors leading-snug mt-0.5">
                      {puzzle.type}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-1.5 leading-relaxed">
                      {puzzle.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Interactive Quick Brain Teaser Warm-Up */}
        <section
          aria-labelledby="brain-teaser-heading"
          className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-500 flex items-center justify-center shrink-0">
                <HiLightBulb className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5B46E8]">
                  Quick Brain Warm-Up • Puzzle {challengeIdx + 1} of{" "}
                  {MINI_CHALLENGES.length}
                </span>
                <h2
                  id="brain-teaser-heading"
                  className="text-base sm:text-xl font-black text-slate-900 dark:text-white"
                >
                  {currentChallenge.question}
                </h2>
              </div>
            </div>

            {bonusClaimed && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
                <HiCheckCircle className="w-4 h-4 text-emerald-500" />
                <span>+1 Warm-Up Star Earned</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {currentChallenge.items.map((item) => {
              const isPicked = pickedId === item.id;
              const isCorrectPick = isPicked && item.isOdd;
              const isWrongPick = isPicked && !item.isOdd;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleMiniPick(item)}
                  className={`p-4 rounded-2xl border transition-all flex flex-col items-center justify-center gap-2 cursor-pointer ${isCorrectPick
                      ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 border-b-4 border-b-emerald-500 -translate-y-0.5 shadow-sm"
                      : isWrongPick
                        ? "bg-rose-50 dark:bg-rose-950/40 border-rose-300 border-b-4 border-b-rose-400"
                        : "bg-[#F8F9FA] dark:bg-slate-950 border-slate-200/90 dark:border-slate-800 border-b-4 border-b-slate-200 dark:border-b-slate-800 hover:bg-white dark:hover:bg-slate-800 hover:-translate-y-0.5"
                    }`}
                >
                  <span className="text-4xl select-none">{item.emoji}</span>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          {isSolved ? (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm font-bold">
                <HiCheckCircle className="w-5 h-5 text-emerald-500 shrink-0" />
                <span>{currentChallenge.successMsg}</span>
              </div>
              <button
                type="button"
                onClick={handleNextChallenge}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition cursor-pointer shrink-0"
              >
                <HiArrowPath className="w-3.5 h-3.5" />
                <span>Next Riddle</span>
              </button>
            </div>
          ) : (
            pickedId && (
              <p className="text-xs sm:text-sm font-bold text-rose-600 dark:text-rose-400 px-1">
                Not quite—look closely at all four pictures and try again!
              </p>
            )
          )}
        </section>
      </div>

      <audio ref={audioRef} className="hidden" />

      <footer className="max-w-5xl mx-auto w-full mt-10 pt-4 text-center">
        <p className="text-xs font-semibold text-slate-400">
          Every puzzle you solve helps your brain grow stronger
        </p>
      </footer>
    </div>
  );
}