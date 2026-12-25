// app/admin/[slug]/play/make-friends/[activityId]/page.tsx
"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  HiArrowLeft,
  HiStar,
  HiSparkles,
  HiHeart,
  HiCheckCircle,
  HiLightBulb,
  HiArrowPath,
  HiArrowRight,
  HiAcademicCap,
} from "react-icons/hi2";
import { addEarnedStars, getEarnedStars } from "@/lib/school/rewardStore";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";
import ReadAloudButton from "@/components/school/ReadAloudButton";
import PupilCertificateModal, {
  CertificateData,
} from "@/components/school/PupilCertificateModal";

interface ChoiceOption {
  text: string;
  emoji: string;
  isPositive: boolean;
  feedback: string;
}

interface ScenarioItem {
  id: string;
  title: string;
  scenario: string;
  icon: string;
  accentBg: string;
  accentBorder: string;
  options: ChoiceOption[];
  reflection: string;
}

const defaultScenarios: Record<string, ScenarioItem> = {
  "learn-sharing": {
    id: "learn-sharing",
    title: "The Favorite Toy Truck",
    scenario:
      "You and your classmate both want to play with the red fire truck at the same time in the play corner. What is the kindest thing to do?",
    icon: "🚒",
    accentBg: "bg-rose-100 dark:bg-rose-900/40",
    accentBorder: "border-rose-200 dark:border-rose-900",
    options: [
      {
        text: "Take turns: You drive for 3 minutes, then your friend drives!",
        emoji: "🤝",
        isPositive: true,
        feedback:
          "Wonderful sharing! Taking turns makes both of you smile and keeps playtime fun for everyone.",
      },
      {
        text: "Build a big fire station together with blocks so the truck has a home!",
        emoji: "🧱",
        isPositive: true,
        feedback:
          "Super teamwork! Working together turns one toy into a giant, exciting adventure.",
      },
      {
        text: "Grab the truck quickly and hide behind the shelf to play alone.",
        emoji: "🏃",
        isPositive: false,
        feedback:
          "That might make your friend feel lonely and left out. Let's try a choice that includes your friend!",
      },
    ],
    reflection: "How does your heart feel when you share with someone?",
  },
  "practice-hello": {
    id: "practice-hello",
    title: "Saying Hello to a New Pupil",
    scenario:
      "A new pupil just joined your class! They are standing by the door holding their backpack and looking a little shy. What should you do?",
    icon: "👋",
    accentBg: "bg-amber-100 dark:bg-amber-900/40",
    accentBorder: "border-amber-200 dark:border-amber-900",
    options: [
      {
        text: "Smile, wave your hand, and say: 'Hello! Come sit next to me!'",
        emoji: "🌟",
        isPositive: true,
        feedback:
          "Brilliant welcoming spirit! A warm 'Hello' helps a new classmate feel safe and right at home.",
      },
      {
        text: "Invite them to look at your favorite picture book or drawing together!",
        emoji: "🎨",
        isPositive: true,
        feedback:
          "So thoughtful! Sharing something you enjoy is the quickest way to make a new best friend.",
      },
      {
        text: "Look away and pretend you did not notice them standing there.",
        emoji: "🙈",
        isPositive: false,
        feedback:
          "When someone is new, a friendly smile and wave makes all the difference. Try welcoming them!",
      },
    ],
    reflection: "How do you feel when you help a new classmate feel welcome?",
  },
  "play-together": {
    id: "play-together",
    title: "Including Friends in the Game",
    scenario:
      "You are building a tall tower with colorful blocks. A friend walks over and asks, 'Can I play with you?' What can you say?",
    icon: "🏰",
    accentBg: "bg-violet-100 dark:bg-violet-900/40",
    accentBorder: "border-violet-200 dark:border-violet-900",
    options: [
      {
        text: "'Yes! Can you help me build the tallest bridge for our tower?'",
        emoji: "🤝",
        isPositive: true,
        feedback:
          "Magnificent kindness! Including friends makes our creations taller, stronger, and much more fun.",
      },
      {
        text: "'Here are some extra blocks! Let's build a giant castle together!'",
        emoji: "🏰",
        isPositive: true,
        feedback:
          "Terrific generosity! Sharing materials fills the whole classroom with joy.",
      },
      {
        text: "'No, there are not enough blocks for two people to play.'",
        emoji: "🙅",
        isPositive: false,
        feedback:
          "When we share our blocks, we can invent even bigger games! There is always room for a friend.",
      },
    ],
    reflection: "How does it feel to build and play together as a team?",
  },
};

const REFLECTION_FEELINGS = [
  {
    id: "happy",
    label: "Happy & Warm",
    emoji: "😊",
    wellBg: "bg-rose-100 dark:bg-rose-900/40",
  },
  {
    id: "proud",
    label: "Proud of Kindness",
    emoji: "🌟",
    wellBg: "bg-amber-100 dark:bg-amber-900/40",
  },
  {
    id: "friend",
    label: "Like a Great Friend",
    emoji: "🤝",
    wellBg: "bg-violet-100 dark:bg-violet-900/40",
  },
];

function playChime(freqs: number[], duration = 0.28) {
  try {
    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);
      gain.gain.setValueAtTime(0.16, ctx.currentTime + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + idx * 0.08 + duration
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.08);
      osc.stop(ctx.currentTime + idx * 0.08 + duration);
    });
  } catch {
    // Ignore on restricted devices
  }
}

const playKindnessChime = () =>
  playChime([523.25, 659.25, 783.99, 1046.5], 0.42);
const playGentleBoop = () => playChime([392, 329.63], 0.28);

export default function FriendActivityViewPage() {
  const params = useParams();
  const slug = Array.isArray(params?.slug)
    ? params.slug[0]
    : (params?.slug as string) || "";
  const activitySlug = Array.isArray(params?.activityId)
    ? params.activityId[0]
    : (params?.activityId as string) || "";
  const effectiveSlug = slug || "educational-online-courses";

  const [currentScenario, setCurrentScenario] = useState<ScenarioItem>(
    defaultScenarios["learn-sharing"]
  );
  const [selectedOption, setSelectedOption] = useState<ChoiceOption | null>(null);
  const [reflectionResponse, setReflectionResponse] = useState<string | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [isLoading, setIsLoading] = useState(true);
  const [stars, setStars] = useState<number>(6);
  const [isCertificateOpen, setIsCertificateOpen] = useState(false);
  const [certificateData, setCertificateData] = useState<CertificateData | null>(
    null
  );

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
    const fetchActivity = async () => {
      setIsLoading(true);
      if (defaultScenarios[activitySlug]) {
        setCurrentScenario(defaultScenarios[activitySlug]);
        setIsLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `/api/admin/activities?companySlug=${encodeURIComponent(
            slug
          )}&type=make-friends`
        );
        if (response.ok) {
          const resData = await response.json();
          const liveActivities = resData?.data?.activities || [];
          const matched = liveActivities.find(
            (c: Record<string, unknown>) =>
              c.id === activitySlug ||
              (c.content as { slug?: string } | undefined)?.slug ===
                activitySlug ||
              (typeof c.title === "string" &&
                c.title
                  .toLowerCase()
                  .includes(String(activitySlug).toLowerCase()))
          );

          if (matched && matched.content) {
            const content = matched.content as Record<string, unknown>;
            if (Array.isArray(content.scenarios) && content.scenarios.length > 0) {
              setCurrentScenario(content.scenarios[0] as ScenarioItem);
            } else if (typeof content.scenario === "string") {
              setCurrentScenario({
                id: String(matched.id),
                title: String(matched.title || "Friendship Story"),
                scenario: content.scenario,
                icon:
                  (matched.activityType as { icon?: string } | undefined)
                    ?.icon || "🤝",
                accentBg: "bg-violet-100 dark:bg-violet-900/40",
                accentBorder: "border-violet-200 dark:border-violet-900",
                options: Array.isArray(content.options)
                  ? content.options.map((opt: unknown) =>
                      typeof opt === "string"
                        ? {
                            text: opt,
                            emoji: "🌟",
                            isPositive: true,
                            feedback: "Great thoughtful choice!",
                          }
                        : {
                            emoji: "🤝",
                            ...(opt as ChoiceOption),
                          }
                    )
                  : defaultScenarios["learn-sharing"].options,
                reflection:
                  typeof content.reflection === "string"
                    ? content.reflection
                    : "How does your heart feel when you show kindness?",
              });
            } else {
              setCurrentScenario({
                ...defaultScenarios["learn-sharing"],
                title: String(matched.title || "Friendship Story"),
                scenario: String(
                  matched.description ||
                    matched.instructions ||
                    defaultScenarios["learn-sharing"].scenario
                ),
              });
            }
            setIsLoading(false);
            return;
          }
        }
      } catch {
        // Fallback below
      }

      setCurrentScenario(defaultScenarios["learn-sharing"]);
      setIsLoading(false);
    };

    fetchActivity();
  }, [activitySlug, slug]);

  const handleSelectOption = (opt: ChoiceOption) => {
    setSelectedOption(opt);
    if (opt.isPositive) {
      playKindnessChime();
    } else {
      playGentleBoop();
    }
  };

  const handleCompleteAndSave = async (feelingLabel: string) => {
    setReflectionResponse(feelingLabel);
    setIsCompleted(true);
    setSaveStatus("saving");
    playKindnessChime();

    addEarnedStars(effectiveSlug, 2);

    try {
      await fetch("/api/admin/activity-attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companySlug: effectiveSlug,
          activityId: activitySlug,
          isCompleted: true,
          data: {
            scenarioTitle: currentScenario.title,
            chosenOption: selectedOption?.text,
            isPositiveChoice: selectedOption?.isPositive,
            reflectionFeeling: feelingLabel,
            starsEarned: 2,
            completedAt: new Date().toISOString(),
          },
        }),
      });
      setSaveStatus("saved");
    } catch {
      setSaveStatus("saved");
    }
  };

  const handleOpenCertificate = () => {
    setCertificateData({
      studentName: "Kindness Ambassador",
      activityTitle: currentScenario.title,
      category: "Social & Friendship",
      starsEarned: 2,
    });
    setIsCertificateOpen(true);
  };

  const handleReset = () => {
    setSelectedOption(null);
    setReflectionResponse(null);
    setIsCompleted(false);
    setSaveStatus("idle");
  };

  // Determine active step for the 3-step visual progress bar
  const currentStep = isCompleted ? 3 : selectedOption ? 2 : 1;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm text-center space-y-3 max-w-sm w-full">
          <div className="w-14 h-14 rounded-2xl bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-400 flex items-center justify-center mx-auto animate-pulse">
            <HiHeart className="w-7 h-7" />
          </div>
          <p className="text-base font-black text-slate-800 dark:text-slate-100">
            Opening friendship story...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans px-4 py-6 sm:px-8 sm:py-8 flex flex-col justify-between">
      {/* Persistent Sticker Album Dock */}
      <StickerAlbumModal schoolSlug={effectiveSlug} />

      <div className="max-w-4xl mx-auto w-full space-y-6">
        {/* Top Navigation Bar */}
        <nav className="flex items-center justify-between gap-4">
          <Link
            href={
              slug
                ? `/admin/${slug}/play/make-friends`
                : "/play/make-friends"
            }
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold shadow-sm border border-slate-200/80 dark:border-slate-800 transition active:scale-95"
          >
            <HiArrowLeft className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>All Friend Stories</span>
          </Link>

          <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FFFBEB] dark:bg-slate-950 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300 text-xs sm:text-sm font-extrabold shadow-sm">
            <HiStar className="w-4 h-4 text-amber-400" />
            <span>{stars} Stars</span>
          </div>
        </nav>

        {/* 3-Step Visual Progress Tracker */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl px-5 py-3.5 border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center justify-between gap-2">
          {[
            { step: 1, label: "1. Story" },
            { step: 2, label: "2. Kind Choice" },
            { step: 3, label: "3. Heart Check" },
          ].map((item, idx) => {
            const active = currentStep >= item.step;
            return (
              <React.Fragment key={item.step}>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-7 h-7 rounded-full text-xs font-black flex items-center justify-center transition-colors ${
                      active
                        ? "bg-[#5B46E8] text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                    }`}
                  >
                    {currentStep > item.step ? "✓" : item.step}
                  </span>
                  <span
                    className={`text-xs sm:text-sm font-extrabold ${
                      active ? "text-slate-800 dark:text-slate-100" : "text-slate-400"
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
                {idx < 2 && (
                  <div
                    className={`h-1 flex-1 rounded-full mx-1 transition-colors ${
                      currentStep > item.step ? "bg-[#5B46E8]" : "bg-slate-100 dark:bg-slate-800"
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Scenario Story Card */}
        <header className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className={`w-16 h-16 sm:w-20 sm:h-20 rounded-3xl ${currentScenario.accentBg} border-2 ${currentScenario.accentBorder} flex items-center justify-center text-4xl sm:text-5xl shrink-0 select-none`}
              >
                {currentScenario.icon}
              </div>
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#5B46E8]">
                  Friendship Story
                </span>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight mt-0.5">
                  {currentScenario.title}
                </h1>
              </div>
            </div>

            <div className="shrink-0">
              <ReadAloudButton
                text={`${currentScenario.title}. ${currentScenario.scenario}`}
                label="Listen to Story"
              />
            </div>
          </div>

          <div className="bg-[#F8F9FA] dark:bg-slate-950 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800">
            <p className="text-base sm:text-xl font-bold text-slate-700 dark:text-slate-200 leading-relaxed">
              &ldquo;{currentScenario.scenario}&rdquo;
            </p>
          </div>
        </header>

        {/* STAGE 1: Choose an Action */}
        {!selectedOption && (
          <section aria-labelledby="choices-heading" className="space-y-3.5">
            <div className="flex items-center justify-between px-1">
              <h2
                id="choices-heading"
                className="text-lg sm:text-xl font-black text-slate-800 dark:text-slate-100"
              >
                What would you do?
              </h2>
              <span className="text-xs font-bold text-slate-400">
                Tap the kindest choice
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3.5">
              {currentScenario.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectOption(opt)}
                  className="group bg-white dark:bg-slate-900 rounded-3xl p-5 text-left border border-slate-200/80 dark:border-slate-800 border-b-4 border-b-slate-200 dark:border-b-slate-800 hover:border-[#7C5DFA] hover:border-b-[#5B46E8] shadow-sm hover:shadow-md hover:-translate-y-0.5 active:translate-y-0.5 transition-all duration-150 cursor-pointer flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-[#F8F9FA] dark:bg-slate-950 group-hover:bg-[#ECE8FF] flex items-center justify-center text-2xl shrink-0 transition-colors select-none">
                      {opt.emoji || "🤝"}
                    </div>
                    <span className="text-base sm:text-lg font-extrabold text-slate-800 dark:text-slate-100 group-hover:text-[#5B46E8] transition-colors leading-snug">
                      {opt.text}
                    </span>
                  </div>

                  <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-[#5B46E8] text-slate-400 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                    <HiArrowRight className="w-4 h-4" />
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* STAGE 2: Feedback & Heart Reflection */}
        {selectedOption && !isCompleted && (
          <section className="space-y-5">
            {/* Coaching Feedback Card */}
            <div
              className={`rounded-3xl p-6 border-2 ${
                selectedOption.isPositive
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-950"
                  : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-950"
              } space-y-3`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                      selectedOption.isPositive
                        ? "bg-emerald-500 text-white"
                        : "bg-amber-400 text-amber-950"
                    }`}
                  >
                    {selectedOption.isPositive ? (
                      <HiCheckCircle className="w-6 h-6" />
                    ) : (
                      <HiLightBulb className="w-6 h-6" />
                    )}
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-black">
                      {selectedOption.isPositive
                        ? "Wonderful Choice!"
                        : "Let's Pause & Think"}
                    </h2>
                    <p className="text-xs font-bold opacity-75">
                      You chose: &ldquo;{selectedOption.text}&rdquo;
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedOption(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-extrabold border border-slate-200/80 dark:border-slate-800 transition cursor-pointer shrink-0"
                >
                  <HiArrowPath className="w-3.5 h-3.5" />
                  <span>Change Choice</span>
                </button>
              </div>

              <p className="text-sm sm:text-base font-semibold leading-relaxed pt-1">
                {selectedOption.feedback}
              </p>
            </div>

            {/* Heart Reflection Picker (shown once a positive choice is made, or lets child reflect) */}
            {selectedOption.isPositive ? (
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
                <div className="text-center space-y-1">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#5B46E8]">
                    Final Step • Earn +2 Stars
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                    {currentScenario.reflection}
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
                  {REFLECTION_FEELINGS.map((feel) => (
                    <button
                      key={feel.id}
                      type="button"
                      onClick={() => handleCompleteAndSave(feel.label)}
                      className="p-4 rounded-2xl bg-[#F8F9FA] dark:bg-slate-950 hover:bg-[#ECE8FF] border border-slate-200 dark:border-slate-800 border-b-4 border-b-slate-200 dark:border-b-slate-800 hover:border-[#7C5DFA] hover:border-b-[#5B46E8] transition-all flex flex-col items-center justify-center gap-2 cursor-pointer active:translate-y-0.5"
                    >
                      <div
                        className={`w-12 h-12 rounded-2xl ${feel.wellBg} flex items-center justify-center text-2xl select-none`}
                      >
                        {feel.emoji}
                      </div>
                      <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                        {feel.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setSelectedOption(null)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#5B46E8] hover:bg-[#4C38D6] text-white font-extrabold text-sm shadow-sm transition active:scale-95 cursor-pointer"
                >
                  <HiArrowPath className="w-4 h-4" />
                  <span>Try a Kinder Choice</span>
                </button>
              </div>
            )}
          </section>
        )}

        {/* STAGE 3: Celebration & Next Adventure */}
        {isCompleted && (
          <section className="bg-white dark:bg-slate-900 rounded-3xl p-7 sm:p-10 border border-slate-200/80 dark:border-slate-800 border-b-4 border-b-amber-300 shadow-sm text-center space-y-5">
            <div className="w-20 h-20 rounded-3xl bg-[#FFFBEB] dark:bg-slate-950 border-2 border-amber-200 dark:border-amber-900 flex items-center justify-center mx-auto text-amber-400">
              <HiSparkles className="w-11 h-11" />
            </div>

            <div className="space-y-2 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-xs font-black">
                <HiStar className="w-4 h-4 text-amber-500" />
                <span>
                  +2 Friendship Stars Earned{" "}
                  {saveStatus === "saving" ? "• Saving..." : "• Saved"}
                </span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                You Are a Wonderful Friend!
              </h2>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 font-medium">
                You felt{" "}
                <strong className="text-slate-800 dark:text-slate-100">{reflectionResponse}</strong>{" "}
                after making a kind choice in &ldquo;{currentScenario.title}
                &rdquo;.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 font-bold text-xs sm:text-sm transition cursor-pointer"
              >
                <HiArrowPath className="w-4 h-4" />
                <span>Play Again</span>
              </button>

              <button
                type="button"
                onClick={handleOpenCertificate}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#ECE8FF] hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-[#5B46E8] font-extrabold text-xs sm:text-sm transition cursor-pointer"
              >
                <HiAcademicCap className="w-4 h-4" />
                <span>Kindness Diploma</span>
              </button>

              <Link
                href={
                  slug
                    ? `/admin/${slug}/play/make-friends`
                    : "/play/make-friends"
                }
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-[#5B46E8] hover:bg-[#4C38D6] text-white border-b-4 border-b-[#3F2DB8] font-black text-xs sm:text-sm shadow-sm transition active:translate-y-0.5"
              >
                <span>Next Friend Story</span>
                <HiArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </section>
        )}
      </div>

      {certificateData && (
        <PupilCertificateModal
          isOpen={isCertificateOpen}
          onClose={() => setIsCertificateOpen(false)}
          data={certificateData}
        />
      )}

      <footer className="max-w-4xl mx-auto w-full mt-8 pt-4 text-center">
        <p className="text-xs font-semibold text-slate-400">
          Every kind word and shared smile makes our classroom brighter
        </p>
      </footer>
    </div>
  );
}