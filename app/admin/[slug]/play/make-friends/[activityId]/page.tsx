// app/admin/[slug]/play/make-friends/[activityId]/page.tsx
"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { addEarnedStars } from "@/lib/school/rewardStore";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";
import ReadAloudButton from "@/components/school/ReadAloudButton";
import PupilCertificateModal, { CertificateData } from "@/components/school/PupilCertificateModal";

interface ChoiceOption {
  text: string;
  isPositive: boolean;
  feedback: string;
}

interface ScenarioItem {
  id: string;
  title: string;
  scenario: string;
  icon: string;
  options: ChoiceOption[];
  reflection: string;
}

const defaultScenarios: Record<string, ScenarioItem> = {
  "learn-sharing": {
    id: "learn-sharing",
    title: "The Favorite Toy Truck",
    scenario: "You and your classmate both want to play with the red fire truck at the same time in the play corner. What is the kindest thing to do?",
    icon: "🚒",
    options: [
      {
        text: "Take turns: You drive for 3 minutes, then your friend drives! 🤝",
        isPositive: true,
        feedback: "Wonderful sharing! Taking turns makes both of you smile and keeps playtime fun for everyone!",
      },
      {
        text: "Build a big fire station together with blocks so the truck has a home! 🧱",
        isPositive: true,
        feedback: "Super teamwork! Working together turns one toy into a giant exciting adventure!",
      },
      {
        text: "Grab the truck quickly and hide behind the shelf to play alone. 🏃",
        isPositive: false,
        feedback: "That might make your friend feel lonely and left out. Sharing makes friendships grow stronger!",
      },
    ],
    reflection: "How does your heart feel when you share with someone? (Warm, Proud & Happy! 🌟)",
  },
  "practice-hello": {
    id: "practice-hello",
    title: "Saying Hello to a New Pupil",
    scenario: "A new pupil just joined your Mount Moriah class! They are standing by the door holding their backpack and looking a little shy. What should you do?",
    icon: "👋",
    options: [
      {
        text: "Smile, wave your hand, and say: 'Hello! Come sit next to me!' 🌟",
        isPositive: true,
        feedback: "Brilliant welcoming spirit! A warm 'Hello' can make a new classmate feel safe and right at home!",
      },
      {
        text: "Invite them to show you their favorite drawing or sticker book! 🎨",
        isPositive: true,
        feedback: "So thoughtful! Showing interest in others is the quickest way to find a best friend!",
      },
      {
        text: "Look away and pretend you did not notice them. 🙈",
        isPositive: false,
        feedback: "When someone is new, a friendly smile and wave makes all the difference! Let's say hello!",
      },
    ],
    reflection: "Remember: It takes just one smile to start a lifelong friendship! ☀️",
  },
  "play-together": {
    id: "play-together",
    title: "Including Friends in the Game",
    scenario: "You are building a high tower with magnetic tiles. A friend walks over and asks, 'Can I play with you?' What can you say?",
    icon: "🏰",
    options: [
      {
        text: "'Yes! Can you help me build the tallest tower bridge?' 🤝",
        isPositive: true,
        feedback: "Magnificent kindness! Including friends makes our creations taller, stronger, and more fun!",
      },
      {
        text: "'Here are some blue tiles! Let's make a castle together!' 🏰",
        isPositive: true,
        feedback: "Terrific generosity! Sharing materials makes the whole classroom bright with joy!",
      },
      {
        text: "'No, there are not enough tiles for two people.' 🙅",
        isPositive: false,
        feedback: "When we share, we can invent even bigger games! There is always room for another friend.",
      },
    ],
    reflection: "Games are always happier when everyone is included! 🎉",
  },
};

// Web Audio sound synthesizer for delightful offline feedback
function playChime(freqs: number[], duration = 0.3) {
  try {
    if (typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.09);
      gain.gain.setValueAtTime(0.2, ctx.currentTime + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.09 + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.09);
      osc.stop(ctx.currentTime + idx * 0.09 + duration);
    });
  } catch {}
}

const playKindnessChime = () => playChime([523.25, 659.25, 783.99, 1046.5], 0.5); // C5-E5-G5-C6
const playGentleBoop = () => playChime([392, 329.63], 0.3); // G4-E4

export default function FriendActivityViewPage() {
  const params = useParams();
  const router = useRouter();
  const slug = Array.isArray(params.slug) ? params.slug[0] : (params.slug as string) || "";
  const activitySlug = Array.isArray(params.activityId) ? params.activityId[0] : (params.activityId as string) || "";

  const [currentScenario, setCurrentScenario] = useState<ScenarioItem>(defaultScenarios["learn-sharing"]);
  const [selectedOption, setSelectedOption] = useState<ChoiceOption | null>(null);
  const [reflectionResponse, setReflectionResponse] = useState<string | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [isLoading, setIsLoading] = useState(true);

  // Fetch from activities API or fallback to built-in scenarios
  useEffect(() => {
    const fetchActivity = async () => {
      setIsLoading(true);
      // Check built-in scenarios first
      if (defaultScenarios[activitySlug]) {
        setCurrentScenario(defaultScenarios[activitySlug]);
        setIsLoading(false);
        return;
      }

      try {
        const response = await fetch(`/api/admin/activities?companySlug=${encodeURIComponent(slug)}&type=make-friends`);
        if (response.ok) {
          const resData = await response.json();
          const liveActivities = resData?.data?.activities || [];
          const matched = liveActivities.find(
            (c: any) =>
              c.id === activitySlug ||
              c.content?.slug === activitySlug ||
              (c.title && c.title.toLowerCase().includes(String(activitySlug).toLowerCase()))
          );

          if (matched && matched.content) {
            const content = matched.content;
            if (Array.isArray(content.scenarios) && content.scenarios.length > 0) {
              setCurrentScenario(content.scenarios[0]);
            } else if (content.scenario) {
              setCurrentScenario({
                id: matched.id,
                title: matched.title,
                scenario: content.scenario,
                icon: matched.activityType?.icon || "🤝",
                options: Array.isArray(content.options)
                  ? content.options.map((opt: any) =>
                      typeof opt === "string"
                        ? { text: opt, isPositive: true, feedback: "Great thoughtful choice!" }
                        : opt
                    )
                  : defaultScenarios["learn-sharing"].options,
                reflection: content.reflection || "Kindness makes our classroom a wonderful place! 🌟",
              });
            } else {
              setCurrentScenario({
                ...defaultScenarios["learn-sharing"],
                title: matched.title,
                scenario: matched.description || matched.instructions || defaultScenarios["learn-sharing"].scenario,
              });
            }
            setIsLoading(false);
            return;
          }
        }
      } catch (e) {
        console.warn("Failed to fetch custom friend activity:", e);
      }

      // Default fallback
      setCurrentScenario(defaultScenarios["learn-sharing"]);
      setIsLoading(false);
    };

    fetchActivity();
  }, [activitySlug, slug]);

  // Read scenario aloud using Web SpeechSynthesis
  const speakScenario = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const textToRead = `${currentScenario.title}. ${currentScenario.scenario}`;
    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.rate = 0.9;
    utterance.pitch = 1.1;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleSelectOption = (opt: ChoiceOption) => {
    setSelectedOption(opt);
    if (opt.isPositive) {
      playKindnessChime();
    } else {
      playGentleBoop();
    }
  };

  const handleCompleteAndSave = async (feeling: string) => {
    setReflectionResponse(feeling);
    setIsCompleted(true);
    setSaveStatus("saving");

    // Award +2 Stars
    addEarnedStars(slug, 2);

    try {
      await fetch("/api/admin/activity-attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companySlug: slug,
          activityId: activitySlug,
          isCompleted: true,
          data: {
            scenarioTitle: currentScenario.title,
            chosenOption: selectedOption?.text,
            isPositiveChoice: selectedOption?.isPositive,
            reflectionFeeling: feeling,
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

  const handleReset = () => {
    setSelectedOption(null);
    setReflectionResponse(null);
    setIsCompleted(false);
    setSaveStatus("idle");
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-600 via-indigo-600 to-slate-900 text-white font-sans text-2xl font-black">
        Loading friendship adventure... 🤝
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-slate-950 p-4 sm:p-6 lg:p-8 text-white font-sans relative overflow-hidden flex flex-col justify-between">
      {/* Gamification Star Jar & Sticker Album */}
      <StickerAlbumModal schoolSlug={slug} />

      {/* Top Header */}
      <div className="relative z-10 flex items-center justify-between max-w-4xl mx-auto w-full mb-6">
        <Link
          href={`/admin/${slug}/play/make-friends`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition backdrop-blur-md border border-white/20"
        >
          ← All Friend Activities
        </Link>
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-yellow-400/20 border border-yellow-400/40 text-yellow-300 text-xs font-black">
          <span>🤝 Social-Emotional Learning</span>
        </div>
      </div>

      {/* Main Interactive Stage */}
      <div className="relative z-10 max-w-4xl mx-auto w-full bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 sm:p-10 shadow-2xl space-y-8 flex-1 flex flex-col justify-between">
        {/* Scenario Header */}
        <div className="text-center space-y-3">
          <div className="text-6xl sm:text-7xl animate-bounce-subtle">{currentScenario.icon}</div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white drop-shadow">
            {currentScenario.title}
          </h1>
          <div className="bg-white/15 rounded-2xl p-5 border border-white/20 relative max-w-2xl mx-auto">
            <p className="text-lg sm:text-xl font-medium leading-relaxed text-purple-100">
              &quot;{currentScenario.scenario}&quot;
            </p>
            <button
              onClick={speakScenario}
              className="mt-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-purple-500/30 hover:bg-purple-500/50 text-purple-200 text-xs font-bold transition border border-purple-400/30"
              title="Listen to scenario read aloud"
            >
              {isSpeaking ? "⏹ Stop Voice" : "🔊 Listen to Scenario"}
            </button>
          </div>
        </div>

        {/* Choice Buttons Stage (Before Selection) */}
        {!selectedOption && (
          <div className="space-y-4">
            <h2 className="text-center text-sm font-bold uppercase tracking-widest text-purple-200">
              What would you do? Choose an answer below:
            </h2>
            <div className="grid grid-cols-1 gap-3.5 max-w-2xl mx-auto">
              {currentScenario.options.map((opt, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSelectOption(opt)}
                  className="w-full text-left p-4 sm:p-5 rounded-2xl bg-white/15 hover:bg-white/25 active:scale-[0.98] border-2 border-white/20 hover:border-white/50 text-white font-bold text-base sm:text-lg transition-all duration-200 shadow-md flex items-center justify-between group"
                >
                  <span className="flex-1 pr-4">{opt.text}</span>
                  <span className="text-xl group-hover:translate-x-1 transition-transform">➔</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Feedback & Reflection Stage (After Selection) */}
        {selectedOption && !isCompleted && (
          <div className="space-y-6 max-w-2xl mx-auto w-full animate-fadeInUp">
            <div
              className={`p-6 rounded-3xl border-2 ${
                selectedOption.isPositive
                  ? "bg-emerald-500/20 border-emerald-400 text-emerald-100"
                  : "bg-amber-500/20 border-amber-400 text-amber-100"
              }`}
            >
              <div className="text-3xl mb-2">{selectedOption.isPositive ? "🌟 Fantastic Choice!" : "💭 Think About It"}</div>
              <p className="text-base sm:text-lg font-medium leading-relaxed">{selectedOption.feedback}</p>
            </div>

            {/* Reflection question */}
            <div className="bg-white/15 p-5 rounded-2xl border border-white/20 space-y-3">
              <p className="text-sm sm:text-base font-bold text-purple-200 text-center">
                {currentScenario.reflection}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  onClick={() => handleCompleteAndSave("Happy & Warm 😊")}
                  className="px-4 py-2.5 rounded-xl bg-pink-500 hover:bg-pink-600 text-white font-bold text-sm shadow-md transition active:scale-95 flex items-center gap-1.5"
                >
                  😊 Happy & Warm
                </button>
                <button
                  onClick={() => handleCompleteAndSave("Proud of Kindness 🌟")}
                  className="px-4 py-2.5 rounded-xl bg-purple-500 hover:bg-purple-600 text-white font-bold text-sm shadow-md transition active:scale-95 flex items-center gap-1.5"
                >
                  🌟 Proud of Kindness
                </button>
                <button
                  onClick={() => handleCompleteAndSave("Good Friend 🤝")}
                  className="px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-sm shadow-md transition active:scale-95 flex items-center gap-1.5"
                >
                  🤝 Like a Good Friend
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Completion Celebration (After Reflection) */}
        {isCompleted && (
          <div className="text-center space-y-6 max-w-xl mx-auto py-4 animate-pop">
            <div className="text-6xl animate-bounce">🎉⭐🎈</div>
            <h3 className="text-3xl font-black text-yellow-300">Activity Completed!</h3>
            <p className="text-purple-100 text-base font-medium">
              You earned <strong className="text-yellow-300 font-extrabold">+2 Friendship Stars</strong> in your Star Jar! You are helping make Mount Moriah a kind and caring school!
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
              <button
                onClick={handleReset}
                className="px-5 py-2.5 rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-sm transition"
              >
                🔄 Try Again
              </button>
              <Link
                href={`/admin/${slug}/play/make-friends`}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-500 hover:from-yellow-500 hover:to-amber-600 text-slate-900 font-black text-sm shadow-lg transition active:scale-95"
              >
                Next Friendship Adventure ➔
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="text-center text-xs text-purple-300/70 mt-6 relative z-10">
        Mount Moriah International School • Early Childhood Learning & Social Growth
      </footer>
    </div>
  );
}
