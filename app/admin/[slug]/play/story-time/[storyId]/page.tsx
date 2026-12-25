// app/play/story-view/[storyId]/page.tsx
"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  HiArrowLeft,
  HiBookOpen,
  HiStar,
  HiChevronLeft,
  HiChevronRight,
  HiSpeakerWave,
  HiSpeakerXMark,
  HiAcademicCap,
  HiSparkles,
  HiArrowPath,
} from "react-icons/hi2";
import StudentVoiceRecorder from "@/components/school/StudentVoiceRecorder";
import { addEarnedStars, getEarnedStars } from "@/lib/school/rewardStore";
import ReadAloudButton from "@/components/school/ReadAloudButton";
import PupilCertificateModal, {
  CertificateData,
} from "@/components/school/PupilCertificateModal";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";

interface StoryPageItem {
  id: string;
  image?: string | null;
  emoji: string;
  sceneBg: string;
  text: string;
}

interface StoryConfig {
  id?: string;
  title: string;
  icon: string;
  pages: StoryPageItem[];
  audio?: {
    fullStory?: string;
  };
}

const SCENE_PALETTES = [
  "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900",
  "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900",
  "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900",
  "bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-900",
];

const sampleStoryData: Record<string, StoryConfig> = {
  "the-little-bear": {
    title: "The Little Bear Who Lost His Roar",
    icon: "🐻",
    pages: [
      {
        id: "page-1",
        emoji: "🌲🐻",
        sceneBg: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900",
        text: "Once upon a time, in a big green forest, lived a little bear named Barnaby. But Barnaby had a secret...",
      },
      {
        id: "page-2",
        emoji: "🐭💬",
        sceneBg: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900",
        text: "He had lost his ROAR! All the other bears roared loudly, but Barnaby's roar was just a tiny squeak.",
      },
      {
        id: "page-3",
        emoji: "🦉🌳",
        sceneBg: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900",
        text: 'He asked his friend, the wise old owl, "How can I find my roar?"',
      },
      {
        id: "page-4",
        emoji: "🦁✨",
        sceneBg: "bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-900",
        text: 'The owl hooted, "Look inside, brave Barnaby!" And with a deep breath, Barnaby found his BIGGEST roar yet!',
      },
    ],
    audio: {
      fullStory: "/audio/bear-roar-full.mp3",
    },
  },
  "brave-princess-lily": {
    title: "Brave Princess Lily",
    icon: "👑",
    pages: [
      {
        id: "page-1",
        emoji: "🏰👑",
        sceneBg: "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900",
        text: "In a land of sparkling castles, lived Princess Lily. She loved adventures more than gowns!",
      },
      {
        id: "page-2",
        emoji: "🐉💧",
        sceneBg: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900",
        text: "One day, a tiny dragon cried for help. His sparkle had gone missing!",
      },
      {
        id: "page-3",
        emoji: "🧭🌿",
        sceneBg: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900",
        text: "Lily bravely followed clues through the whispering woods.",
      },
      {
        id: "page-4",
        emoji: "💎🌈",
        sceneBg: "bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-900",
        text: "She found the sparkle, deep inside a gloomy cave. Lily cheered, and the dragon sparkled brighter than ever!",
      },
    ],
    audio: {
      fullStory: "/audio/princess-lily-full.mp3",
    },
  },
  "the-giggle-monster": {
    title: "The Giggle Monster",
    icon: "👾",
    pages: [
      {
        id: "page-1",
        emoji: "👾🎉",
        sceneBg: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900",
        text: "Meet Giggles, the silliest monster! He loved to make everyone giggle.",
      },
      {
        id: "page-2",
        emoji: "🤪🎈",
        sceneBg: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900",
        text: "He tickled toes, told funny jokes, and made funny faces.",
      },
      {
        id: "page-3",
        emoji: "🌧️💙",
        sceneBg: "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-900",
        text: "But sometimes, Giggles felt sad when he was all alone.",
      },
      {
        id: "page-4",
        emoji: "🤝☀️",
        sceneBg: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900",
        text: "Then he learned, sharing giggles with friends makes everyone happy!",
      },
    ],
    audio: {
      fullStory: "/audio/giggle-monster-full.mp3",
    },
  },
};

export default function StoryViewPage() {
  const params = useParams();
  const slug = Array.isArray(params?.slug)
    ? params.slug[0]
    : (params?.slug as string) || "";
  const storyId = Array.isArray(params?.storyId)
    ? params.storyId[0]
    : (params?.storyId as string) || "";
  const effectiveSlug = slug || "educational-online-courses";

  const [currentStoryData, setCurrentStoryData] = useState<StoryConfig | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [stars, setStars] = useState<number>(6);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [isReadingAloud, setIsReadingAloud] = useState(false);
  const [completedSaved, setCompletedSaved] = useState(false);
  const [isCertificateOpen, setIsCertificateOpen] = useState(false);
  const [certificateData, setCertificateData] =
    useState<CertificateData | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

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

  const playPageTurnTone = (freq = 523.25) => {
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
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {
      // Silently ignore on restricted devices
    }
  };

  // Fetch story data based on storyId
  useEffect(() => {
    const fetchStory = async () => {
      setIsLoading(true);

      const sample = sampleStoryData[storyId];
      if (sample) {
        setCurrentStoryData(sample);
        setIsLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `/api/admin/activities?companySlug=${encodeURIComponent(
            slug
          )}&type=story-time`
        );
        if (response.ok) {
          const resData = await response.json();
          const found = (resData?.data?.activities || []).find(
            (a: Record<string, unknown>) =>
              a.id === storyId ||
              (a.content as { slug?: string } | undefined)?.slug === storyId
          );

          if (
            found &&
            Array.isArray(found.content?.pages) &&
            found.content.pages.length > 0
          ) {
            setCurrentStoryData({
              id: String(found.id),
              title: String(found.title || "Story Time Adventure"),
              icon:
                (found.activityType as { icon?: string } | undefined)
                  ?.icon || "📖",
              pages: found.content.pages.map(
                (p: Record<string, unknown>, idx: number) => ({
                  id: `p-${idx}`,
                  image:
                    (p.imageUrl as string | undefined) ||
                    (found.mediaAsset as { url?: string } | undefined)?.url ||
                    null,
                  emoji: (p.emoji as string | undefined) || "📖✨",
                  sceneBg: SCENE_PALETTES[idx % SCENE_PALETTES.length],
                  text: String(p.text || found.description || ""),
                })
              ),
            });
            setIsLoading(false);
            return;
          }
        }
      } catch {
        // Fallback below
      }

      setCurrentStoryData(sampleStoryData["the-little-bear"]);
      setIsLoading(false);
    };

    fetchStory();
  }, [storyId, slug]);

  // Speech synthesis for page-by-page read aloud
  useEffect(() => {
    if (!isReadingAloud) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }

    if (
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      currentStoryData?.pages?.[currentPageIndex]?.text
    ) {
      window.speechSynthesis.cancel();
      const text = currentStoryData.pages[currentPageIndex].text;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.92;
      utterance.pitch = 1.08;
      utterance.onend = () => {
        setIsReadingAloud(false);
      };
      window.speechSynthesis.speak(utterance);
    }
  }, [isReadingAloud, currentPageIndex, currentStoryData]);

  // Reset current page when story changes
  useEffect(() => {
    setCurrentPageIndex(0);
    setIsReadingAloud(false);
    setCompletedSaved(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [storyId]);

  // Award stars and prepare certificate once when the final page is reached
  useEffect(() => {
    if (
      currentStoryData?.pages?.length &&
      currentPageIndex === currentStoryData.pages.length - 1 &&
      !completedSaved
    ) {
      setCompletedSaved(true);
      addEarnedStars(effectiveSlug, 2);
      setCertificateData({
        studentName: "Super Star Reader",
        activityTitle: currentStoryData.title || "Story Time Adventure",
        category: "Reading & Phonics",
        schoolName: slug
          ? slug.replace(/-/g, " ").toUpperCase()
          : "Online Academy",
        starsEarned: 2,
        date: new Date().toLocaleDateString("en-GB", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
      });

      fetch("/api/admin/activity-attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companySlug: effectiveSlug,
          activityId: currentStoryData.id || storyId,
          isCompleted: true,
          data: {
            title: currentStoryData.title,
            pagesRead: currentStoryData.pages.length,
            starsEarned: 2,
            completedAt: new Date().toISOString(),
          },
        }),
      }).catch(() => {});
    }
  }, [currentPageIndex, currentStoryData, completedSaved, effectiveSlug, slug, storyId]);

  // Cleanup speech on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (isLoading || !currentStoryData) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm text-center space-y-3 max-w-sm w-full">
          <div className="w-14 h-14 rounded-2xl bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-400 flex items-center justify-center mx-auto animate-pulse">
            <HiBookOpen className="w-7 h-7" />
          </div>
          <p className="text-base font-black text-slate-800 dark:text-slate-100">
            Opening your storybook...
          </p>
        </div>
      </div>
    );
  }

  const totalPages = currentStoryData.pages.length;
  const currentPage = currentStoryData.pages[currentPageIndex];
  const isFirstPage = currentPageIndex === 0;
  const isLastPage = currentPageIndex === totalPages - 1;
  const showRealImage =
    Boolean(currentPage.image) && !failedImages[currentPage.id];

  const goToNextPage = () => {
    if (!isLastPage) {
      playPageTurnTone(587.33);
      setCurrentPageIndex((prev) => prev + 1);
    } else {
      setIsReadingAloud(false);
      if (audioRef.current) audioRef.current.pause();
    }
  };

  const goToPreviousPage = () => {
    if (!isFirstPage) {
      playPageTurnTone(493.88);
      setCurrentPageIndex((prev) => prev - 1);
    }
  };

  const handleRestartStory = () => {
    playPageTurnTone(523.25);
    setCurrentPageIndex(0);
    setIsReadingAloud(false);
  };

  const toggleReadAloud = () => {
    setIsReadingAloud((prev) => !prev);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans px-4 py-6 sm:px-8 sm:py-8 flex flex-col justify-between">
      {/* Persistent Sticker Album Dock */}
      <StickerAlbumModal schoolSlug={effectiveSlug} />

      <div className="max-w-4xl mx-auto w-full space-y-6">
        {/* Top Navigation Bar */}
        <nav className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={slug ? `/admin/${slug}/play/story-time` : "/play/story-time"}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold shadow-sm border border-slate-200/80 dark:border-slate-800 transition active:scale-95"
          >
            <HiArrowLeft className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>All Books</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FFFBEB] dark:bg-slate-950 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300 text-xs sm:text-sm font-extrabold shadow-sm">
              <HiStar className="w-4 h-4 text-amber-400" />
              <span>{stars} Stars</span>
            </div>

            {certificateData && (
              <button
                type="button"
                onClick={() => setIsCertificateOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-[#ECE8FF] hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-[#5B46E8] text-xs sm:text-sm font-extrabold transition active:scale-95 cursor-pointer"
              >
                <HiAcademicCap className="w-4 h-4" />
                <span>Reader Diploma</span>
              </button>
            )}
          </div>
        </nav>

        {/* Storybook Title Header */}
        <header className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-violet-100 dark:bg-violet-900/40 border-2 border-violet-200 dark:border-violet-900 flex items-center justify-center text-3xl sm:text-4xl shrink-0 select-none">
              {currentStoryData.icon}
            </div>
            <div>
              <span className="text-xs font-extrabold text-[#5B46E8] uppercase tracking-wider">
                Page {currentPageIndex + 1} of {totalPages}
              </span>
              <h1 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-snug">
                {currentStoryData.title}
              </h1>
            </div>
          </div>

          <div className="shrink-0">
            <ReadAloudButton
              text={currentPage.text}
              label="Read This Page"
            />
          </div>
        </header>

        {/* Main Interactive Storybook Spread */}
        <main className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-8 border border-slate-200/80 dark:border-slate-800 border-b-4 border-b-slate-200 dark:border-b-slate-800 shadow-sm space-y-6">
          {/* Story Illustration Panel */}
          <div
            className={`relative w-full min-h-[220px] sm:min-h-[270px] rounded-3xl border-2 ${currentPage.sceneBg} overflow-hidden flex items-center justify-center p-6`}
          >
            {showRealImage && currentPage.image ? (
              <img
                src={currentPage.image}
                alt={`Page ${currentPageIndex + 1} of ${currentStoryData.title}`}
                onError={() =>
                  setFailedImages((prev) => ({
                    ...prev,
                    [currentPage.id]: true,
                  }))
                }
                className="w-full max-h-[36vh] object-contain rounded-2xl"
              />
            ) : (
              <div className="text-center space-y-2 select-none">
                <div className="text-7xl sm:text-8xl tracking-wider">
                  {currentPage.emoji}
                </div>
                <span className="inline-block px-3 py-1 rounded-full bg-white/80 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300 text-xs font-extrabold">
                  Scene {currentPageIndex + 1}
                </span>
              </div>
            )}
          </div>

          {/* Story Page Text */}
          <div className="bg-[#F8F9FA] dark:bg-slate-950 rounded-3xl p-6 sm:p-7 border border-slate-200/80 dark:border-slate-800 text-center">
            <p className="text-xl sm:text-3xl font-bold text-slate-800 dark:text-slate-100 leading-relaxed max-w-3xl mx-auto">
              {currentPage.text}
            </p>
          </div>

          {/* Interactive Page Dots */}
          <div
            className="flex items-center justify-center gap-2"
            role="tablist"
            aria-label="Story pages"
          >
            {currentStoryData.pages.map((p, idx) => {
              const isCurrent = idx === currentPageIndex;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    playPageTurnTone(523.25);
                    setCurrentPageIndex(idx);
                  }}
                  aria-label={`Go to page ${idx + 1}`}
                  aria-selected={isCurrent}
                  className={`h-3 rounded-full transition-all cursor-pointer ${
                    isCurrent
                      ? "w-8 bg-[#5B46E8]"
                      : "w-3 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600"
                  }`}
                />
              );
            })}
          </div>

          {/* Tactile Storybook Controls */}
          <div className="grid grid-cols-3 gap-3 max-w-2xl mx-auto">
            <button
              type="button"
              onClick={goToPreviousPage}
              disabled={isFirstPage}
              className={`flex items-center justify-center gap-1.5 py-3.5 px-4 rounded-2xl font-extrabold text-sm sm:text-base transition-all ${
                isFirstPage
                  ? "bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-800 cursor-not-allowed"
                  : "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 border-b-4 border-b-slate-300 dark:border-b-slate-700 active:translate-y-0.5 cursor-pointer"
              }`}
              aria-label="Previous page"
            >
              <HiChevronLeft className="w-5 h-5" />
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={toggleReadAloud}
              className={`flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl font-extrabold text-sm sm:text-base transition-all cursor-pointer ${
                isReadingAloud
                  ? "bg-amber-400 text-amber-950 border-b-4 border-b-amber-600"
                  : "bg-[#ECE8FF] hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-[#5B46E8] border-b-4 border-b-indigo-200 dark:border-b-indigo-900 active:translate-y-0.5"
              }`}
              aria-label={isReadingAloud ? "Stop reading aloud" : "Read aloud"}
            >
              {isReadingAloud ? (
                <>
                  <HiSpeakerXMark className="w-5 h-5" />
                  <span>Stop Voice</span>
                </>
              ) : (
                <>
                  <HiSpeakerWave className="w-5 h-5" />
                  <span>Read Aloud</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={goToNextPage}
              disabled={isLastPage}
              className={`flex items-center justify-center gap-1.5 py-3.5 px-4 rounded-2xl font-extrabold text-sm sm:text-base transition-all ${
                isLastPage
                  ? "bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-800 cursor-not-allowed"
                  : "bg-[#5B46E8] hover:bg-[#4C38D6] text-white border-b-4 border-b-[#3F2DB8] active:translate-y-0.5 cursor-pointer"
              }`}
              aria-label="Next page"
            >
              <span>Next Page</span>
              <HiChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Story Completion Celebration Banner */}
          {isLastPage && (
            <div className="p-6 rounded-3xl bg-[#FFFBEB] dark:bg-slate-950 border-2 border-amber-200 dark:border-amber-900 text-center space-y-4">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-xs font-black">
                <HiSparkles className="w-4 h-4 text-amber-500" />
                <span>The End • +2 Golden Stars Earned</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                Wonderful Reading!
              </h2>
              <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                You finished the whole story. Claim your Reader Diploma or pick
                another book from the shelf!
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {certificateData && (
                  <button
                    type="button"
                    onClick={() => setIsCertificateOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-500 text-amber-950 border-b-4 border-b-amber-600 font-black text-sm transition active:translate-y-0.5 cursor-pointer"
                  >
                    <HiAcademicCap className="w-5 h-5" />
                    <span>View Reader Diploma</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRestartStory}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 border-b-4 border-b-slate-300 dark:border-b-slate-700 font-extrabold text-sm transition active:translate-y-0.5 cursor-pointer"
                >
                  <HiArrowPath className="w-4 h-4" />
                  <span>Read Again</span>
                </button>

                <Link
                  href={
                    slug ? `/admin/${slug}/play/story-time` : "/play/story-time"
                  }
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#5B46E8] hover:bg-[#4C38D6] text-white border-b-4 border-b-[#3F2DB8] font-extrabold text-sm transition active:translate-y-0.5"
                >
                  <HiBookOpen className="w-4 h-4" />
                  <span>More Stories</span>
                </Link>
              </div>
            </div>
          )}

          {/* Student Voice Recorder */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <StudentVoiceRecorder
              activityId={storyId}
              activityTitle={`Story Reading: ${currentStoryData.title} (Page ${
                currentPageIndex + 1
              })`}
              onRecordingComplete={() => addEarnedStars(effectiveSlug, 1)}
            />
          </div>
        </main>
      </div>

      {/* Hidden Audio Player */}
      <audio ref={audioRef} onEnded={() => setIsReadingAloud(false)} />

      {certificateData && (
        <PupilCertificateModal
          isOpen={isCertificateOpen}
          onClose={() => setIsCertificateOpen(false)}
          data={certificateData}
        />
      )}

      <footer className="max-w-4xl mx-auto w-full mt-8 pt-4 text-center">
        <p className="text-xs font-semibold text-slate-400">
          Tap Read Aloud to listen or record your own voice reading each page
        </p>
      </footer>
    </div>
  );
}