"use client";

import React, { useState, useEffect } from "react";
import {
  FiZap as Sparkles,
  FiBookOpen as BookOpen,
  FiAward as Award,
  FiTrendingUp as Flame,
  FiHelpCircle as HelpCircle,
  FiCheckCircle as CheckCircle2,
  FiVolume2 as Volume2,
  FiCompass as Compass,
  FiZap as Zap,
  FiStar as Star,
  FiCpu as Brain,
  FiPlay as Play,
  FiRefreshCw as RefreshCw,
  FiShield as ShieldAlert,
} from "react-icons/fi";

export type LearningModeKey =
  | "TEACH_ME"
  | "PRACTICE"
  | "QUIZ_ME"
  | "CHALLENGE_ME"
  | "REVISE_WITH_ME"
  | "TELL_ME_A_STORY"
  | "SHOW_ME"
  | "READ_WITH_ME"
  | "EXPLORE";

interface StudentLearningCompanionProps {
  slug: string;
  companyId?: string;
  studentId?: string;
  studentName?: string;
  admissionNumber?: string;
  loginCode?: string;
  gradeLevel?: string;
  defaultSubject?: string;
  defaultTopic?: string;
}

const LEARNING_MODES: Array<{
  key: LearningModeKey;
  label: string;
  subtitle: string;
  icon: any;
  color: string;
}> = [
  {
    key: "TEACH_ME",
    label: "Teach Me",
    subtitle: "Step-by-step friendly explanation",
    icon: BookOpen,
    color: "from-indigo-500 to-blue-600",
  },
  {
    key: "SHOW_ME",
    label: "Show Me Visually",
    subtitle: "Interactive fraction & concept visualizers",
    icon: Sparkles,
    color: "from-emerald-500 to-teal-600",
  },
  {
    key: "PRACTICE",
    label: "Practice",
    subtitle: "Guided exercises with hints",
    icon: Brain,
    color: "from-violet-500 to-purple-600",
  },
  {
    key: "QUIZ_ME",
    label: "Quiz Me",
    subtitle: "Quick mastery check for XP",
    icon: HelpCircle,
    color: "from-amber-500 to-orange-600",
  },
  {
    key: "CHALLENGE_ME",
    label: "Challenge Me",
    subtitle: "Super-thinker bonus puzzle",
    icon: Zap,
    color: "from-rose-500 to-pink-600",
  },
  {
    key: "TELL_ME_A_STORY",
    label: "Tell Me a Story",
    subtitle: "Learn through fun adventure stories",
    icon: Star,
    color: "from-fuchsia-500 to-purple-600",
  },
  {
    key: "READ_WITH_ME",
    label: "Read With Me",
    subtitle: "Listen & read aloud with voice",
    icon: Volume2,
    color: "from-cyan-500 to-blue-600",
  },
  {
    key: "REVISE_WITH_ME",
    label: "Revise With Me",
    subtitle: "Boost your tricky topics",
    icon: RefreshCw,
    color: "from-lime-600 to-emerald-600",
  },
  {
    key: "EXPLORE",
    label: "Explore",
    subtitle: "Ask any curious question",
    icon: Compass,
    color: "from-sky-500 to-indigo-600",
  },
];

export default function StudentLearningCompanion({
  slug,
  companyId,
  studentId,
  studentName = "Young Scholar",
  admissionNumber,
  loginCode,
  gradeLevel = "Grade 5",
  defaultSubject = "Mathematics",
  defaultTopic = "Fractions & Equivalent Parts",
}: StudentLearningCompanionProps) {
  const [selectedMode, setSelectedMode] = useState<LearningModeKey>("TEACH_ME");
  const [subject, setSubject] = useState<string>(defaultSubject);
  const [topic, setTopic] = useState<string>(defaultTopic);

  useEffect(() => {
    if (defaultSubject) setSubject(defaultSubject);
  }, [defaultSubject]);

  useEffect(() => {
    if (defaultTopic) setTopic(defaultTopic);
  }, [defaultTopic]);
  const [customQuestion, setCustomQuestion] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [profile, setProfile] = useState<any>(null);
  const [lesson, setLesson] = useState<any>(null);

  // Interactive visual fraction manipulative state
  const [visualNum, setVisualNum] = useState<number>(3);
  const [visualDen, setVisualDen] = useState<number>(4);

  // Interactive exercise state
  const [selectedOption, setSelectedOption] = useState<string>("");
  const [showHint, setShowHint] = useState<boolean>(false);
  const [evalResult, setEvalResult] = useState<any>(null);
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (slug) {
      fetchProfile();
    }
  }, [slug, studentId, admissionNumber]);

  async function fetchProfile() {
    try {
      const qs = new URLSearchParams();
      if (studentId) qs.set("studentId", studentId);
      if (admissionNumber) qs.set("admissionNumber", admissionNumber);
      if (loginCode) qs.set("loginCode", loginCode);
      const res = await fetch(`/api/school/${slug}/student-ai?${qs.toString()}`);
      const data = await res.json();
      if (data.success && data.profile) {
        setProfile(data.profile);
      }
    } catch {
      // Fallback gracefully
    }
  }

  async function startLearningSession(modeOverride?: LearningModeKey, topicOverride?: string, subjOverride?: string) {
    const activeMode = modeOverride || selectedMode;
    const activeTopic = topicOverride || topic;
    const activeSubject = subjOverride || subject;

    if (modeOverride) setSelectedMode(modeOverride);
    if (topicOverride) setTopic(topicOverride);
    if (subjOverride) setSubject(subjOverride);

    setLoading(true);
    setEvalResult(null);
    setSelectedOption("");
    setShowHint(false);

    try {
      const res = await fetch(`/api/school/${slug}/student-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "INTERACT",
          companyId,
          studentId,
          admissionNumber,
          loginCode,
          mode: activeMode,
          subject: activeSubject,
          topic: activeTopic,
          questionOrPrompt: customQuestion || `Help me learn ${activeTopic} in ${activeSubject}`,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setLesson(data.lesson);
        if (data.profile) setProfile(data.profile);
        if (data.lesson?.visualAid?.numerator && data.lesson?.visualAid?.denominator) {
          setVisualNum(Number(data.lesson.visualAid.numerator) || 3);
          setVisualDen(Math.max(2, Number(data.lesson.visualAid.denominator) || 4));
        }
      }
    } catch (e) {
      console.error("Companion error:", e);
    } finally {
      setLoading(false);
    }
  }

  async function submitExerciseAnswer() {
    if (!selectedOption || !lesson?.interactiveCheck) return;
    const check = lesson.interactiveCheck;
    const correctOption =
      check.options?.[check.correctIndex ?? 0] || check.options?.[0] || "";

    setLoading(true);
    try {
      const res = await fetch(`/api/school/${slug}/student-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "EVALUATE_ANSWER",
          companyId,
          studentId,
          admissionNumber,
          loginCode,
          subject,
          topic,
          question: check.question,
          selectedAnswer: selectedOption,
          correctAnswer: correctOption,
          explanation: check.explanation,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setEvalResult(data);
        if (data.profile) setProfile(data.profile);
      }
    } catch (e) {
      console.error("Evaluation error:", e);
    } finally {
      setLoading(false);
    }
  }

  function speakText(text: string) {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95;
      utterance.pitch = 1.05;
      window.speechSynthesis.speak(utterance);
    }
  }

  const xp = profile?.xp ?? 75;
  const level = profile?.level ?? 1;
  const streak = profile?.streakDays ?? 3;

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      {/* Gamified Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm">
              <Sparkles className="h-8 w-8 text-amber-300" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-0.5 text-xs font-semibold uppercase tracking-wide">
                AI Learning Companion • Child-Safe Socratic Tutor
              </span>
              <h2 className="mt-1 text-2xl font-extrabold">
                Hi, {profile?.studentName || studentName}! Ready to explore?
              </h2>
              <p className="text-sm text-indigo-100">
                {profile?.gradeLevel || gradeLevel} • Pick a learning mode or ask me to teach you any topic!
              </p>
            </div>
          </div>

          {/* XP, Level & Streak Pills */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 backdrop-blur-sm">
              <Flame className="h-5 w-5 text-amber-300" />
              <div>
                <div className="text-xs font-medium text-indigo-100">Streak</div>
                <div className="text-lg font-extrabold">{streak} Days</div>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 backdrop-blur-sm">
              <Zap className="h-5 w-5 text-yellow-300" />
              <div>
                <div className="text-xs font-medium text-indigo-100">Total XP</div>
                <div className="text-lg font-extrabold">{xp} XP</div>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 backdrop-blur-sm">
              <Award className="h-5 w-5 text-emerald-300" />
              <div>
                <div className="text-xs font-medium text-indigo-100">Level</div>
                <div className="text-lg font-extrabold">Lvl {level}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Adaptive Recommended Topics from Actual Grades */}
        {profile?.recommendedTopics?.length > 0 && (
          <div className="mt-4 border-t border-white/20 pt-3">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-indigo-100">
              Recommended Quests for You:
            </div>
            <div className="flex flex-wrap gap-2">
              {profile.recommendedTopics.map((rec: any, idx: number) => (
                <button
                  key={idx}
                  onClick={() => startLearningSession("TEACH_ME", rec.topic, rec.subject)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/30"
                >
                  <Star className="h-3.5 w-3.5 text-amber-300" />
                  <span>
                    {rec.subject}: {rec.topic}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 9 Interactive Learning Modes Grid */}
      <div>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          1. Choose How You Want to Learn (9 Interactive Modes)
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-3">
          {LEARNING_MODES.map((m) => {
            const Icon = m.icon;
            const isSelected = selectedMode === m.key;
            return (
              <button
                key={m.key}
                onClick={() => setSelectedMode(m.key)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                  isSelected
                    ? "border-indigo-600 bg-indigo-50/90 ring-2 ring-indigo-500/30 dark:border-indigo-400 dark:bg-indigo-950/60"
                    : "border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900"
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${m.color} text-white shadow-sm`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{m.label}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{m.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Subject, Topic & Natural Question Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              Subject
            </label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="Mathematics">Mathematics</option>
              <option value="Science">Science & Technology</option>
              <option value="English">English Language</option>
              <option value="Kiswahili">Kiswahili</option>
              <option value="Social Studies">Social Studies</option>
              <option value="Computer Science">Computer Science & Coding</option>
              <option value="Creative Arts">Creative Arts</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              Topic to Explore
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Fractions, Photosynthesis, Solar System"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              Ask Anything (Optional)
            </label>
            <input
              type="text"
              value={customQuestion}
              onChange={(e) => setCustomQuestion(e.target.value)}
              placeholder="e.g., Teach me fractions in a fun way!"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {["Fractions & Pizza Sharing", "Photosynthesis", "The Solar System", "Parts of Speech"].map(
              (preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setTopic(preset);
                    if (preset.includes("Photosynthesis") || preset.includes("Solar")) {
                      setSubject("Science");
                    } else if (preset.includes("Speech")) {
                      setSubject("English");
                    } else {
                      setSubject("Mathematics");
                    }
                  }}
                  className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-100 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  {preset}
                </button>
              ),
            )}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => startLearningSession()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {loading ? "Preparing Your Lesson..." : `Start "${LEARNING_MODES.find((m) => m.key === selectedMode)?.label}"`}
          </button>
        </div>
      </div>

      {/* Active Interactive Lesson Display */}
      {lesson && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Explanation, Story, Visual Manipulative & Read Aloud */}
          <div className="space-y-5 lg:col-span-7">
            {lesson.socraticGuardTriggered && (
              <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
                <ShieldAlert className="h-6 w-6 shrink-0 text-amber-600" />
                <div className="text-sm">
                  <div className="font-bold">Socratic Learning Coach Active</div>
                  <p>{lesson.encouragement}</p>
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  {lesson.subject} • {lesson.topic}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    speakText(
                      `${lesson.encouragement || ""} ${lesson.explanation || ""} ${lesson.storySnippet || ""}`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Volume2 className="h-4 w-4 text-indigo-600" />
                  Read Aloud
                </button>
              </div>

              <h4 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">
                {lesson.encouragement}
              </h4>

              <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {lesson.explanation}
              </div>

              {lesson.storySnippet && (
                <div className="mt-4 rounded-xl border border-fuchsia-200 bg-fuchsia-50/70 p-4 dark:border-fuchsia-900/60 dark:bg-fuchsia-950/30">
                  <div className="text-xs font-bold uppercase text-fuchsia-700 dark:text-fuchsia-300">
                    📖 Story Time Adventure
                  </div>
                  <p className="mt-1 text-sm italic text-slate-800 dark:text-slate-200">
                    {lesson.storySnippet}
                  </p>
                </div>
              )}

              {/* Interactive Visual Manipulative (SVG Fraction / Bar / Concept Model) */}
              <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase text-emerald-800 dark:text-emerald-300">
                    🎨 Interactive Visual Explorer ({visualNum}/{visualDen} Shaded ={" "}
                    {Math.round((visualNum / visualDen) * 100)}%)
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <label className="font-semibold">Shaded Parts:</label>
                    <input
                      type="range"
                      min={1}
                      max={visualDen}
                      value={visualNum}
                      onChange={(e) => setVisualNum(Number(e.target.value))}
                      className="w-20 accent-emerald-600"
                    />
                    <label className="font-semibold">Total Parts:</label>
                    <input
                      type="range"
                      min={2}
                      max={10}
                      value={visualDen}
                      onChange={(e) => {
                        const d = Number(e.target.value);
                        setVisualDen(d);
                        if (visualNum > d) setVisualNum(d);
                      }}
                      className="w-20 accent-indigo-600"
                    />
                  </div>
                </div>

                {/* Interactive Fraction Bar SVG */}
                <div className="mt-3">
                  <svg viewBox="0 0 400 56" className="w-full overflow-visible">
                    {Array.from({ length: visualDen }).map((_, idx) => {
                      const partWidth = 380 / visualDen;
                      const x = 10 + idx * partWidth;
                      const isShaded = idx < visualNum;
                      return (
                        <g
                          key={idx}
                          onClick={() => setVisualNum(idx + 1)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={x}
                            y={8}
                            width={partWidth - 4}
                            height={38}
                            rx={6}
                            fill={isShaded ? "#10B981" : "#E2E8F0"}
                            stroke="#0F172A"
                            strokeWidth={1.5}
                          />
                          <text
                            x={x + (partWidth - 4) / 2}
                            y={31}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="bold"
                            fill={isShaded ? "#FFFFFF" : "#334155"}
                          >
                            1/{visualDen}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {lesson.visualAid?.steps && (
                  <ul className="mt-2 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {lesson.visualAid.steps.map((s: string, i: number) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Check Exercise, Hint & Flashcards */}
          <div className="space-y-5 lg:col-span-5">
            {lesson.interactiveCheck && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    🎯 Interactive Practice Check (+30 XP)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowHint(!showHint)}
                    className="text-xs font-semibold text-amber-600 hover:underline dark:text-amber-400"
                  >
                    {showHint ? "Hide Hint" : "Need a Hint?"}
                  </button>
                </div>

                <p className="mt-2 font-bold text-slate-900 dark:text-white">
                  {lesson.interactiveCheck.question}
                </p>

                {showHint && lesson.interactiveCheck.hint && (
                  <div className="mt-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                    💡 <strong>Hint:</strong> {lesson.interactiveCheck.hint}
                  </div>
                )}

                <div className="mt-4 space-y-2.5">
                  {(lesson.interactiveCheck.options || []).map((opt: string, idx: number) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedOption(opt)}
                      className={`w-full rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${
                        selectedOption === opt
                          ? "border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-white"
                          : "border-slate-200 bg-slate-50/60 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-800/60"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={!selectedOption || loading}
                  onClick={submitExerciseAnswer}
                  className="mt-4 w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  Check My Answer
                </button>

                {evalResult && (
                  <div
                    className={`mt-4 rounded-xl border p-4 text-sm ${
                      evalResult.isCorrect
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                        : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      <CheckCircle2 className="h-5 w-5" />
                      <span>{evalResult.feedback}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Flashcards */}
            {lesson.flashcards?.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  🃏 Memory Flashcards (Click to Flip)
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                  {lesson.flashcards.map((card: any, idx: number) => {
                    const isFlipped = Boolean(flippedCards[idx]);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setFlippedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 text-left transition hover:bg-indigo-100/60 dark:border-indigo-900/50 dark:bg-indigo-950/30"
                      >
                        <div className="text-[11px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                          {isFlipped ? "Answer / Definition" : `Flashcard #${idx + 1} (Tap to Flip)`}
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                          {isFlipped ? card.back : card.front}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export { StudentLearningCompanion };


