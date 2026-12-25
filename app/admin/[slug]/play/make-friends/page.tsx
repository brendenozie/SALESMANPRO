// app/play/make-friends/page.tsx
"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  HiArrowLeft,
  HiUserGroup,
  HiHeart,
  HiHandRaised,
  HiPuzzlePiece,
  HiPlay,
  HiStar,
  HiSparkles,
  HiFaceSmile,
  HiCheckCircle,
} from "react-icons/hi2";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";
import { getEarnedStars, addEarnedStars } from "@/lib/school/rewardStore";

interface FriendActivityItem {
  id: string;
  slug: string;
  title: string;
  emoji?: string;
  description: string;
  introAudio: string | null;
  theme: {
    wellBg: string;
    iconColor: string;
    borderBottom: string;
    hoverRing: string;
    badgeText: string;
  };
  FallbackIcon: React.ComponentType<{ className?: string }>;
}

const CARD_THEMES = [
  {
    wellBg: "bg-rose-100 dark:bg-rose-900/40",
    iconColor: "text-rose-500",
    borderBottom: "border-b-rose-200 dark:border-b-rose-900",
    hoverRing: "hover:ring-rose-200",
    badgeText: "Sharing & Care",
    Icon: HiHeart,
  },
  {
    wellBg: "bg-amber-100 dark:bg-amber-900/40",
    iconColor: "text-amber-500",
    borderBottom: "border-b-amber-200 dark:border-b-amber-900",
    hoverRing: "hover:ring-amber-200",
    badgeText: "Warm Greetings",
    Icon: HiHandRaised,
  },
  {
    wellBg: "bg-violet-100 dark:bg-violet-900/40",
    iconColor: "text-violet-600 dark:text-violet-400",
    borderBottom: "border-b-violet-200 dark:border-b-violet-900",
    hoverRing: "hover:ring-violet-200",
    badgeText: "Teamwork Play",
    Icon: HiPuzzlePiece,
  },
];

const sampleFriendActivities: FriendActivityItem[] = [
  {
    id: "learn-sharing",
    slug: "learn-sharing",
    title: "Learn About Sharing",
    emoji: "🍎",
    description: "Discover how sharing toys and snacks makes everyone smile!",
    introAudio: "/audio/sharing-intro.mp3",
    theme: CARD_THEMES[0],
    FallbackIcon: HiHeart,
  },
  {
    id: "practice-hello",
    slug: "practice-hello",
    title: "Practice Saying Hello",
    emoji: "👋",
    description: "Wave, smile, and learn friendly ways to greet new classmates!",
    introAudio: "/audio/hello-intro.mp3",
    theme: CARD_THEMES[1],
    FallbackIcon: HiHandRaised,
  },
  {
    id: "play-together",
    slug: "play-together",
    title: "Play a Game Together",
    emoji: "🎲",
    description: "Take turns, cheer for friends, and enjoy cooperative games!",
    introAudio: "/audio/game-intro.mp3",
    theme: CARD_THEMES[2],
    FallbackIcon: HiPuzzlePiece,
  },
];

const MOOD_OPTIONS = [
  {
    id: "happy",
    label: "Happy",
    emoji: "😊",
    reply: "That is wonderful! Share your bright smile with a friend today.",
    bg: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200",
  },
  {
    id: "excited",
    label: "Excited",
    emoji: "🤩",
    reply: "Yay! Let's channel that awesome energy into playing together.",
    bg: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200",
  },
  {
    id: "calm",
    label: "Calm & Kind",
    emoji: "😌",
    reply: "Feeling peaceful helps us listen carefully and be great helpers.",
    bg: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900 text-sky-800 dark:text-sky-200",
  },
  {
    id: "shy",
    label: "A Little Shy",
    emoji: "🙈",
    reply: "That is completely okay! Even a small wave is a great way to say hi.",
    bg: "bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-900 text-violet-800 dark:text-violet-200",
  },
];

export default function MakeFriendsPage() {
  const router = useRouter();
  const params = useParams();
  const slug = Array.isArray(params?.slug)
    ? params.slug[0]
    : (params?.slug as string) || "";
  const effectiveSlug = slug || "educational-online-courses";

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [friendActivities, setFriendActivities] = useState<FriendActivityItem[]>(
    sampleFriendActivities
  );
  const [isLoading, setIsLoading] = useState(true);
  const [stars, setStars] = useState<number>(6);
  const [selectedMood, setSelectedMood] = useState<string | null>(null);
  const [moodStarClaimed, setMoodStarClaimed] = useState(false);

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
    const fetchActivities = async () => {
      setIsLoading(true);
      try {
        const response = await fetch(
          `/api/admin/activities?companySlug=${encodeURIComponent(
            slug
          )}&type=make-friends`
        );
        if (response.ok) {
          const resData = await response.json();
          const live = resData?.data?.activities || [];
          if (Array.isArray(live) && live.length > 0) {
            const mapped: FriendActivityItem[] = live.map(
              (course: Record<string, unknown>, idx: number) => {
                const theme = CARD_THEMES[idx % CARD_THEMES.length];
                return {
                  id: String(course.id),
                  slug: String(course.id),
                  title: String(course.title || "Friendship Activity"),
                  emoji:
                    (course.activityType as { icon?: string } | undefined)
                      ?.icon || "🤝",
                  description: String(
                    course.description ||
                      course.instructions ||
                      "Practice kindness, sharing, and teamwork with friends!"
                  ),
                  introAudio:
                    (course.mediaAsset as { url?: string } | undefined)?.url ||
                    null,
                  theme,
                  FallbackIcon: theme.Icon,
                };
              }
            );
            setFriendActivities(mapped);
          } else {
            setFriendActivities(sampleFriendActivities);
          }
        } else {
          setFriendActivities(sampleFriendActivities);
        }
      } catch {
        setFriendActivities(sampleFriendActivities);
      } finally {
        setIsLoading(false);
      }
    };

    fetchActivities();
  }, [slug]);

  const playWarmChime = (freq = 698.46) => {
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
      // Silently ignore
    }
  };

  const handleActivitySelect = (activity: FriendActivityItem) => {
    playWarmChime(698.46);
    if (audioRef.current && activity.introAudio) {
      audioRef.current.src = activity.introAudio;
      audioRef.current.play().catch(() => {});
    }
    const basePath = slug
      ? `/admin/${slug}/play/make-friends`
      : "/play/make-friends";
    router.push(`${basePath}/${activity.slug || activity.id}`);
  };

  const handleMoodSelect = (moodId: string) => {
    setSelectedMood(moodId);
    playWarmChime(587.33);
    if (!moodStarClaimed) {
      addEarnedStars(effectiveSlug, 1);
      setMoodStarClaimed(true);
    }
  };

  const activeMoodObj = MOOD_OPTIONS.find((m) => m.id === selectedMood);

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

        {/* Friendship Hub Hero Header */}
        <header className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-violet-100 dark:bg-violet-900/40 border-2 border-violet-200 dark:border-violet-900 flex items-center justify-center text-violet-600 dark:text-violet-400 shrink-0">
              <HiUserGroup className="w-9 h-9 sm:w-10 sm:h-10" />
            </div>

            <div>
              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                Meet &amp; Make Friends
              </h1>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 font-medium mt-1">
                Practice kindness, sharing, and cheerful greetings with classmates
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#ECE8FF] text-[#5B46E8] text-xs font-extrabold shrink-0">
            <HiSparkles className="w-4 h-4" />
            <span>Social &amp; Emotional Play</span>
          </div>
        </header>

        {/* Friendship Activities Grid */}
        <section aria-labelledby="friendship-activities-heading" className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2
              id="friendship-activities-heading"
              className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight"
            >
              Friendship Adventures
            </h2>
            <span className="text-xs font-bold text-slate-400">
              Tap a card to begin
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
              {friendActivities.map((activity) => {
                const IconComp = activity.FallbackIcon;
                return (
                  <button
                    key={activity.id}
                    type="button"
                    onClick={() => handleActivitySelect(activity)}
                    className={`group bg-white dark:bg-slate-900 rounded-3xl p-6 text-left border border-slate-200/80 dark:border-slate-800 border-b-4 ${activity.theme.borderBottom} shadow-sm hover:shadow-md hover:-translate-y-1 active:translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col justify-between focus:outline-none focus:ring-4 ${activity.theme.hoverRing}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`w-16 h-16 rounded-2xl ${activity.theme.wellBg} flex items-center justify-center text-4xl group-hover:scale-105 transition-transform duration-200 select-none`}
                      >
                        {activity.emoji || (
                          <IconComp
                            className={`w-9 h-9 ${activity.theme.iconColor}`}
                          />
                        )}
                      </div>

                      <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-[#5B46E8] text-slate-400 group-hover:text-white flex items-center justify-center transition-colors">
                        <HiPlay className="w-5 h-5 translate-x-0.5" />
                      </div>
                    </div>

                    <div className="mt-6">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                        {activity.theme.badgeText}
                      </span>
                      <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 group-hover:text-[#5B46E8] transition-colors leading-snug mt-0.5">
                        {activity.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-1.5 leading-relaxed">
                        {activity.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Interactive Daily Feelings & Kindness Check-In */}
        <section
          aria-labelledby="feelings-checkin-heading"
          className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-500 flex items-center justify-center">
                <HiFaceSmile className="w-6 h-6" />
              </div>
              <div>
                <h2
                  id="feelings-checkin-heading"
                  className="text-base sm:text-lg font-black text-slate-900 dark:text-white"
                >
                  Daily Feelings Check-In
                </h2>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Tap how your heart feels right now to earn +1 Kindness Star
                </p>
              </div>
            </div>

            {moodStarClaimed && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
                <HiCheckCircle className="w-4 h-4 text-emerald-500" />
                <span>+1 Kindness Star Earned</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {MOOD_OPTIONS.map((mood) => {
              const isSelected = selectedMood === mood.id;
              return (
                <button
                  key={mood.id}
                  type="button"
                  onClick={() => handleMoodSelect(mood.id)}
                  className={`p-4 rounded-2xl border transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? "bg-[#ECE8FF] border-[#5B46E8] border-b-4 border-b-[#5B46E8] -translate-y-0.5 shadow-sm"
                      : "bg-[#F8F9FA] dark:bg-slate-950 border-slate-200/90 dark:border-slate-800 border-b-4 border-b-slate-200 dark:border-b-slate-800 hover:bg-white dark:hover:bg-slate-800 hover:-translate-y-0.5"
                  }`}
                >
                  <span className="text-3xl select-none">{mood.emoji}</span>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">
                    {mood.label}
                  </span>
                </button>
              );
            })}
          </div>

          {activeMoodObj && (
            <div
              className={`p-4 rounded-2xl border ${activeMoodObj.bg} text-xs sm:text-sm font-bold flex items-center gap-3`}
            >
              <span className="text-2xl shrink-0">{activeMoodObj.emoji}</span>
              <p>{activeMoodObj.reply}</p>
            </div>
          )}
        </section>
      </div>

      {/* Hidden Audio Element for Optional Narration */}
      <audio ref={audioRef} className="hidden" />

      <footer className="max-w-5xl mx-auto w-full mt-10 pt-4 text-center">
        <p className="text-xs font-semibold text-slate-400">
          Kind words, gentle hands, and sharing make every day brighter
        </p>
      </footer>
    </div>
  );
}