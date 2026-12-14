"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import { useStoreContext } from "@/contexts/StoreContext";
import {
  HiArrowLeft,
  HiStar,
  HiAcademicCap,
  HiPlay,
  HiBookOpen,
  HiMusicalNote,
  HiPuzzlePiece,
  HiPaintBrush,
  HiUserGroup,
} from "react-icons/hi2";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";
import EarlyLearningPassportModal from "@/components/school/EarlyLearningPassportModal";
import { syncEarnedStarsFromBackend } from "@/lib/school/rewardStore";

interface PlaygroupDashboardProps {
  adminSlug?: string;
  schoolName?: string;
  basePath?: string;
  isStudentPortal?: boolean;
}

type ActivityType = "story" | "song" | "game" | "draw" | "friend";

export default function PlaygroupDashboard({
  adminSlug,
  schoolName,
  basePath,
  isStudentPortal = false,
}: PlaygroupDashboardProps) {
  const router = useRouter();
  const params = useParams();
  const context = useStoreContext();
  const [showPassport, setShowPassport] = useState(false);

  const effectiveSlug =
    adminSlug ||
    (Array.isArray(params?.slug) ? params.slug[0] : (params?.slug as string)) ||
    "educational-online-courses";

  const rootPlayPath = basePath || `/admin/${effectiveSlug}/play`;

  useEffect(() => {
    if (effectiveSlug) {
      syncEarnedStarsFromBackend(effectiveSlug).catch(() => { });
    }
  }, [effectiveSlug]);

  const playChime = (type: ActivityType) => {
    try {
      if (
        typeof window !== "undefined" &&
        (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)
      ) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        const freqMap: Record<ActivityType, number> = {
          story: 440, // A4
          song: 523.25, // C5
          game: 587.33, // D5
          draw: 659.25, // E5
          friend: 698.46, // F5
        };

        osc.type = "sine";
        osc.frequency.setValueAtTime(freqMap[type] || 440, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      }
    } catch {
      // Silently ignore if Web Audio is unsupported
    }
  };

  const activities = [
    {
      id: "story-time",
      label: "Story Time",
      subtitle: "Magical tales & audio books",
      type: "story" as const,
      path: `${rootPlayPath}/story-time`,
      wellBg: "bg-rose-100",
      iconColor: "text-rose-500",
      borderBottom: "border-b-rose-200",
      hoverRing: "hover:ring-rose-200",
      badgeText: "Read & Listen",
      Icon: HiBookOpen,
    },
    {
      id: "sing-along",
      label: "Sing-Along",
      subtitle: "Rhythm, rhymes & phonics",
      type: "song" as const,
      path: `${rootPlayPath}/sing-along`,
      wellBg: "bg-amber-100",
      iconColor: "text-amber-500",
      borderBottom: "border-b-amber-200",
      hoverRing: "hover:ring-amber-200",
      badgeText: "Music & Dance",
      Icon: HiMusicalNote,
    },
    {
      id: "puzzle-play",
      label: "Puzzles & Shapes",
      subtitle: "Logic, shadows & numbers",
      type: "game" as const,
      path: `${rootPlayPath}/puzzle-play`,
      wellBg: "bg-emerald-100",
      iconColor: "text-emerald-600",
      borderBottom: "border-b-emerald-200",
      hoverRing: "hover:ring-emerald-200",
      badgeText: "Brain Games",
      Icon: HiPuzzlePiece,
    },
    {
      id: "drawing",
      label: "Art & Drawing",
      subtitle: "Paint, color & imagine",
      type: "draw" as const,
      path: `${rootPlayPath}/drawing`,
      wellBg: "bg-sky-100",
      iconColor: "text-sky-600",
      borderBottom: "border-b-sky-200",
      hoverRing: "hover:ring-sky-200",
      badgeText: "Color Studio",
      Icon: HiPaintBrush,
    },
    {
      id: "make-friends",
      label: "Make Friends",
      subtitle: "Sharing, kindness & greetings",
      type: "friend" as const,
      path: `${rootPlayPath}/make-friends`,
      wellBg: "bg-violet-100",
      iconColor: "text-violet-600",
      borderBottom: "border-b-violet-200",
      hoverRing: "hover:ring-violet-200",
      badgeText: "Social Play",
      Icon: HiUserGroup,
    },
  ];

  const handleActivityClick = (path: string, type: ActivityType) => {
    playChime(type);
    router.push(path);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-800 font-sans flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-8">
      {/* Persistent Gamification Star Jar & Sticker Album */}
      <StickerAlbumModal schoolSlug={effectiveSlug} />

      {/* Parent Early Learning Passport Modal */}
      <EarlyLearningPassportModal
        isOpen={showPassport}
        onClose={() => setShowPassport(false)}
        companySlug={effectiveSlug}
        schoolName={schoolName}
      />

      <div className="max-w-5xl mx-auto w-full space-y-6 sm:space-y-8">
        {/* Clean Top Navigation Bar */}
        <nav className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={
                isStudentPortal
                  ? `/school/${effectiveSlug}/student`
                  : `/admin/${effectiveSlug}/activities`
              }
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-100 text-xs sm:text-sm font-bold shadow-sm border border-slate-200/80 transition active:scale-95"
              title={isStudentPortal ? "Return to Student Portal" : "Exit Pupil Play Mode"}
            >
              <HiArrowLeft className="w-4 h-4 text-slate-500" />
              <span>{isStudentPortal ? "Student Portal" : "Teacher Hub"}</span>
            </Link>

            {schoolName && (
              <span className="hidden sm:inline-block text-sm font-semibold text-slate-400">
                {schoolName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {/* Star Counter */}
            <div
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FFFBEB] border border-amber-200 text-amber-700 text-xs sm:text-sm font-extrabold shadow-sm"
              aria-label="Earned Stars"
            >
              <HiStar className="w-4 h-4 text-amber-400" />
              <span>120</span>
            </div>

            {/* Parent Learning Passport Trigger */}
            <button
              type="button"
              onClick={() => setShowPassport(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white hover:bg-indigo-50 text-indigo-700 border border-slate-200/80 text-xs sm:text-sm font-bold shadow-sm transition active:scale-95 cursor-pointer"
            >
              <HiAcademicCap className="w-4 h-4 text-indigo-500" />
              <span>Parent Passport</span>
            </button>
          </div>
        </nav>

        {/* Mascot Greeting & Encouragement Hero Card */}
        <header className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Greeting Block */}
          <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/70 shadow-sm flex items-center gap-5">
            {/* Friendly Fox Avatar Badge */}
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-amber-100 border-2 border-amber-200 flex items-center justify-center shrink-0 shadow-inner">
              <FoxMascotSVG className="w-12 h-12 sm:w-14 sm:h-14" />
            </div>

            <div>
              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight">
                Hi, Little Learner!
              </h1>
              <p className="text-sm sm:text-base text-slate-500 font-medium mt-1">
                What do you want to explore and play today?
              </p>
            </div>
          </div>

          {/* Lavender Progress & Encouragement Banner */}
          <div className="lg:col-span-5 bg-[#ECE8FF] rounded-3xl p-6 border border-indigo-200/60 shadow-sm flex items-center justify-between gap-4 relative overflow-hidden">
            <div className="space-y-3 z-10 flex-1">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-[#5B46E8] tracking-tight">
                  Keep going!
                </h2>
                <p className="text-xs sm:text-sm font-semibold text-slate-600 mt-0.5">
                  You&apos;re doing amazing!
                </p>
              </div>

              {/* Tactile Progress Bar */}
              <div className="flex items-center gap-3 pt-1">
                <div className="h-3 flex-1 bg-white/80 rounded-full overflow-hidden p-0.5 shadow-inner">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-lime-400 rounded-full transition-all duration-500"
                    style={{ width: "70%" }}
                  />
                </div>
                <div className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-700 shrink-0">
                  <HiStar className="w-4 h-4 text-amber-400" />
                  <span>7/10</span>
                </div>
              </div>
            </div>

            <div className="shrink-0 z-10">
              <FoxMascotSVG className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-sm" waving />
            </div>
          </div>
        </header>

        {/* Explore Activities Section */}
        <section aria-labelledby="explore-heading" className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2
              id="explore-heading"
              className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight"
            >
              Explore
            </h2>
            <span className="text-xs font-bold text-slate-400">
              Tap any card to start
            </span>
          </div>

          {/* 5-Card Tactile Play Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {activities.map((act) => {
              const IconComponent = act.Icon;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => handleActivityClick(act.path, act.type)}
                  className={`group bg-white rounded-3xl p-6 text-left border border-slate-200/80 border-b-4 ${act.borderBottom} shadow-sm hover:shadow-md hover:-translate-y-1 active:translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col justify-between focus:outline-none focus:ring-4 ${act.hoverRing}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    {/* Colorful Icon Well */}
                    <div
                      className={`w-16 h-16 rounded-2xl ${act.wellBg} flex items-center justify-center group-hover:scale-105 transition-transform duration-200`}
                    >
                      <IconComponent className={`w-9 h-9 ${act.iconColor}`} />
                    </div>

                    {/* Play Action Indicator */}
                    <div className="w-10 h-10 rounded-full bg-slate-100 group-hover:bg-[#7C5DFA] text-slate-400 group-hover:text-white flex items-center justify-center transition-colors">
                      <HiPlay className="w-5 h-5 translate-x-0.5" />
                    </div>
                  </div>

                  <div className="mt-6">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-black text-slate-800 group-hover:text-[#5B46E8] transition-colors">
                        {act.label}
                      </h3>
                      <HiStar className="w-5 h-5 text-amber-400 shrink-0" />
                    </div>
                    <p className="text-sm text-slate-500 font-medium mt-1">
                      {act.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Minimal, Grounded Footer */}
      <footer className="max-w-5xl mx-auto w-full mt-10 pt-4 text-center">
        <p className="text-xs font-semibold text-slate-400">
          Learn, play, and grow every day
        </p>
      </footer>
    </div>
  );
}

/**
 * Custom lightweight SVG mascot illustration inspired by the friendly fox character
 * Keeps bundle size zero-dependency while giving children a warm focal companion.
 */
function FoxMascotSVG({
  className = "w-16 h-16",
  waving = false,
}: {
  className?: string;
  waving?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Left & Right Ears */}
      <path d="M26 48L20 16L48 32L26 48Z" fill="#F97316" />
      <path d="M28 42L24 22L42 33L28 42Z" fill="#FED7AA" />
      <path d="M94 48L100 16L72 32L94 48Z" fill="#F97316" />
      <path d="M92 42L96 22L78 33L92 42Z" fill="#FED7AA" />

      {/* Green Hoodie Torso */}
      <path
        d="M34 96C34 83.85 45.64 76 60 76C74.36 76 86 83.85 86 96V110H34V96Z"
        fill="#65A30D"
      />
      <path d="M52 78L60 88L68 78" stroke="#ECFCCB" strokeWidth="3" strokeLinecap="round" />

      {/* Waving Paw */}
      {waving && (
        <g>
          <circle cx="24" cy="74" r="9" fill="#F97316" />
          <circle cx="24" cy="74" r="5" fill="#FFF7ED" />
        </g>
      )}

      {/* Fox Head */}
      <ellipse cx="60" cy="54" rx="34" ry="28" fill="#F97316" />

      {/* White Cheeks & Muzzle */}
      <path
        d="M26 56C26 70 41 82 60 82C79 82 94 70 94 56C82 56 72 62 60 62C48 62 38 56 26 56Z"
        fill="#FFF7ED"
      />

      {/* Eyes */}
      <circle cx="46" cy="50" r="5" fill="#1E293B" />
      <circle cx="47.5" cy="48.5" r="1.8" fill="#FFFFFF" />
      <circle cx="74" cy="50" r="5" fill="#1E293B" />
      <circle cx="75.5" cy="48.5" r="1.8" fill="#FFFFFF" />

      {/* Rosy Cheeks */}
      <ellipse cx="38" cy="60" rx="4.5" ry="2.5" fill="#FDA4AF" opacity="0.7" />
      <ellipse cx="82" cy="60" rx="4.5" ry="2.5" fill="#FDA4AF" opacity="0.7" />

      {/* Nose & Smile */}
      <ellipse cx="60" cy="60" rx="4.5" ry="3.2" fill="#1E293B" />
      <path
        d="M53 67C55.5 70.5 64.5 70.5 67 67"
        stroke="#1E293B"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}