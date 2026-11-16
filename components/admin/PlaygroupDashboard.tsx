"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import { useStoreContext } from "@/contexts/StoreContext";
import { HiArrowLeft, HiSparkles } from "react-icons/hi2";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";
import EarlyLearningPassportModal from "@/components/school/EarlyLearningPassportModal";
import { syncEarnedStarsFromBackend } from "@/lib/school/rewardStore";

interface PlaygroupDashboardProps {
  adminSlug?: string;
  schoolName?: string;
  basePath?: string;
  isStudentPortal?: boolean;
}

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
      syncEarnedStarsFromBackend(effectiveSlug).catch(() => {});
    }
  }, [effectiveSlug]);

  // Play a safe audio chime using Web Audio API or fallback audio file
  const playChime = (type: "story" | "song" | "game" | "draw" | "friend") => {
    try {
      if (typeof window !== "undefined" && (window.AudioContext || (window as any).webkitAudioContext)) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        // Distinct musical frequencies for each activity type
        const freqMap = {
          story: 440, // A4
          song: 523.25, // C5
          game: 587.33, // D5
          draw: 659.25, // E5
          friend: 698.46, // F5
        };

        osc.type = "sine";
        osc.frequency.setValueAtTime(freqMap[type] || 440, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      }
    } catch {
      // Audio playback silently ignored if device doesn't support Web Audio
    }
  };

  const activities = [
    {
      id: "story-time",
      label: "Story Time Adventures",
      tagline: "Explore magical tales and listen to audiobooks!",
      icon: "📚",
      type: "story" as const,
      bg: "from-pink-400 to-rose-500",
      border: "border-pink-300",
      path: `${rootPlayPath}/story-time`,
      stars: "⭐⭐⭐⭐⭐",
    },
    {
      id: "sing-along",
      label: "Sing-Along Rhymes",
      tagline: "Fun educational songs, rhythm, and phonics!",
      icon: "🎵",
      type: "song" as const,
      bg: "from-amber-400 to-yellow-500",
      border: "border-amber-300",
      path: `${rootPlayPath}/sing-along`,
      stars: "⭐⭐⭐⭐",
    },
    {
      id: "puzzle-play",
      label: "Puzzle & Shapes Quest",
      tagline: "Exciting logic puzzles, shadows, and number games!",
      icon: "🧩",
      type: "game" as const,
      bg: "from-emerald-400 to-teal-500",
      border: "border-emerald-300",
      path: `${rootPlayPath}/puzzle-play`,
      stars: "⭐⭐⭐⭐⭐",
    },
    {
      id: "drawing",
      label: "Creative Drawing Fun",
      tagline: "Paint, color, and draw your favorite imagination!",
      icon: "🖍️",
      type: "draw" as const,
      bg: "from-blue-400 to-indigo-500",
      border: "border-blue-300",
      path: `${rootPlayPath}/drawing`,
      stars: "⭐⭐⭐⭐⭐",
    },
    {
      id: "make-friends",
      label: "Meet & Make Friends",
      tagline: "Learn sharing, empathy, and saying hello to peers!",
      icon: "🤝",
      type: "friend" as const,
      bg: "from-purple-400 to-violet-600",
      border: "border-purple-300",
      path: `${rootPlayPath}/make-friends`,
      stars: "⭐⭐⭐⭐",
    },
  ];

  const handleActivityClick = (path: string, type: "story" | "song" | "game" | "draw" | "friend") => {
    playChime(type);
    router.push(path);
  };

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-10 bg-gradient-to-br from-indigo-900 via-purple-900 to-slate-950 text-white font-sans relative overflow-hidden flex flex-col justify-between">
      {/* Playful Ambient Background Blurs */}
      <div className="absolute top-10 left-10 w-72 h-72 bg-pink-500/20 rounded-full blur-3xl pointer-events-none animate-pulse" />
      <div className="absolute bottom-10 right-10 w-96 h-96 bg-yellow-400/20 rounded-full blur-3xl pointer-events-none animate-pulse delay-1000" />
      <div className="absolute top-1/2 left-1/3 w-80 h-80 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />

      {/* Persistent Gamification Star Jar & Sticker Album */}
      <StickerAlbumModal schoolSlug={effectiveSlug} />

      {/* Parent Early Learning Passport Modal */}
      <EarlyLearningPassportModal
        isOpen={showPassport}
        onClose={() => setShowPassport(false)}
        companySlug={effectiveSlug}
        schoolName={schoolName}
      />

      {/* Top Header Bar */}
      <div className="relative z-10 flex flex-col sm:flex-row justify-between items-center gap-4 max-w-6xl mx-auto w-full mb-8">
        <div className="flex items-center gap-3">
          {isStudentPortal ? (
            <Link
              href={`/school/${effectiveSlug}/student`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition backdrop-blur-md border border-white/20"
              title="Return to Student Portal"
            >
              <HiArrowLeft className="w-4 h-4" />
              My Student Portal
            </Link>
          ) : (
            <Link
              href={`/admin/${effectiveSlug}/activities`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition backdrop-blur-md border border-white/20"
              title="Exit Pupil Play Mode & Return to Activities Hub"
            >
              <HiArrowLeft className="w-4 h-4" />
              Teacher / Admin Hub
            </Link>
          )}

          {schoolName && (
            <span className="text-xs text-purple-200/80 font-medium">
              {schoolName} • Early Learning
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Parent Learning Passport Button */}
          <button
            type="button"
            onClick={() => setShowPassport(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-black backdrop-blur-md shadow-md active:scale-95 transition"
          >
            <span>🧭</span>
            <span>Parent Learning Passport</span>
          </button>

          <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-yellow-400/20 border border-yellow-400/40 text-yellow-300 text-xs font-extrabold backdrop-blur-md shadow-lg">
            <HiSparkles className="w-4 h-4 text-yellow-400" />
            <span>Explorer Level: Star Cadet ✨</span>
          </div>
        </div>
      </div>

      {/* Hero Welcome Banner */}
      <header className="text-center mb-8 relative z-10 max-w-3xl mx-auto">
        <div className="inline-block px-4 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-pink-300 uppercase tracking-widest mb-3 backdrop-blur-md">
          🎒 Pupil Lowerstage & Early Years
        </div>
        <h1 className="text-4xl sm:text-6xl font-black text-white tracking-tight drop-shadow-md">
          👋 Hi, Little Explorer!
        </h1>
        <p className="text-base sm:text-xl text-purple-200/90 mt-2 font-medium">
          What exciting adventure will you choose to explore today? 🌟
        </p>
      </header>

      {/* Activity Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto w-full relative z-10 flex-1">
        {activities.map((act) => (
          <button
            key={act.id}
            type="button"
            onClick={() => handleActivityClick(act.path, act.type)}
            className={`group rounded-3xl p-6 sm:p-8 flex flex-col justify-between text-left shadow-2xl bg-gradient-to-br ${act.bg} border-4 ${act.border} transform hover:-translate-y-2 hover:scale-[1.02] active:scale-95 transition-all duration-300 cursor-pointer text-white relative overflow-hidden`}
          >
            <div className="flex justify-between items-start">
              <div className="text-6xl sm:text-7xl group-hover:scale-110 transition-transform duration-300 drop-shadow-md">
                {act.icon}
              </div>
              <span className="text-sm opacity-90 drop-shadow">{act.stars}</span>
            </div>

            <div className="mt-8 space-y-2">
              <h3 className="text-2xl font-black text-white tracking-tight leading-snug drop-shadow-sm group-hover:underline">
                {act.label}
              </h3>
              <p className="text-xs sm:text-sm text-white/90 font-medium leading-relaxed">
                {act.tagline}
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-white/30 flex items-center justify-between text-xs font-extrabold uppercase tracking-wider">
              <span>Let&apos;s Play!</span>
              <span className="text-lg group-hover:translate-x-1 transition-transform">➔</span>
            </div>
          </button>
        ))}
      </div>

      {/* Playful Footer */}
      <footer className="mt-12 text-center text-xs text-purple-300/80 relative z-10 py-4">
        <p className="font-medium">
          Have fun, learn with kindness, and enjoy your wonderful day! 🎉🎈
        </p>
      </footer>
    </div>
  );
}
