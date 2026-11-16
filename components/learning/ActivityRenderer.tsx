"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircleIcon,
  LightBulbIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  ArrowPathIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import {
  evaluateLearningActivity,
  LearningActivityDefinition,
  ActivityEvaluationResult,
  MultipleChoicePayload,
  ShortAnswerPayload,
  FlashcardsPayload,
  MatchingPayload,
  OrderingPayload,
  ScenarioPayload,
  StepByStepPayload,
  ReflectionPayload,
} from "@/lib/learning-engine/activityEngine";

interface ActivityRendererProps {
  activity: LearningActivityDefinition;
  onComplete?: (result: ActivityEvaluationResult, response: any) => void | Promise<void>;
}

export default function ActivityRenderer({ activity, onComplete }: ActivityRendererProps) {
  const [result, setResult] = useState<ActivityEvaluationResult | null>(null);
  const [showHint, setShowHint] = useState(false);

  // State per activity type
  const [selectedMcq, setSelectedMcq] = useState<number | null>(null);
  const [shortText, setShortText] = useState("");
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null);
  const [masteredCards, setMasteredCards] = useState<string[]>([]);
  const [matchSelections, setMatchSelections] = useState<Record<string, string>>({});
  const [orderedIds, setOrderedIds] = useState<string[]>(() => {
    if (activity.type !== "ORDERING") return [];
    const items = (activity.payload as OrderingPayload).items || [];
    // Deterministic initial shuffle so it's not already solved
    return [...items].reverse().map((i) => i.id);
  });
  const [scenarioChoice, setScenarioChoice] = useState<string | null>(null);
  const [stepAnswers, setStepAnswers] = useState<Record<string, string>>({});

  const shuffledRightOptions = useMemo(() => {
    if (activity.type !== "MATCHING") return [];
    const pairs = (activity.payload as MatchingPayload).pairs || [];
    return [...pairs].map((p) => p.right).sort();
  }, [activity]);

  const submitEvaluation = async (responsePayload: any) => {
    const evalResult = evaluateLearningActivity(activity, responsePayload);
    setResult(evalResult);
    if (onComplete) {
      await onComplete(evalResult, responsePayload);
    }
  };

  const moveOrderItem = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= orderedIds.length) return;
    const copy = [...orderedIds];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    setOrderedIds(copy);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
            <SparklesIcon className="w-3.5 h-3.5" />
            {activity.type.replace(/_/g, " ")}
          </span>
          <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1.5">
            {activity.title}
          </h3>
        </div>
        {typeof activity.points === "number" && (
          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
            +{activity.points} XP
          </span>
        )}
      </div>

      {/* MULTIPLE CHOICE */}
      {activity.type === "MULTIPLE_CHOICE" && (() => {
        const p = activity.payload as MultipleChoicePayload;
        return (
          <div className="space-y-3">
            <p className="text-sm text-slate-700 dark:text-slate-200 font-medium">{p.question}</p>
            <div className="space-y-2">
              {p.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedMcq(idx)}
                  className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition ${
                    selectedMcq === idx
                      ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100 font-semibold"
                      : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={selectedMcq === null}
                onClick={() => submitEvaluation({ selectedIndex: selectedMcq })}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
              >
                Check Answer
              </button>
              {p.hint && (
                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                >
                  <LightBulbIcon className="w-4 h-4" />
                  {showHint ? "Hide Hint" : "Need a Hint?"}
                </button>
              )}
            </div>
            {showHint && p.hint && (
              <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 rounded-xl p-3">
                {p.hint}
              </p>
            )}
          </div>
        );
      })()}

      {/* SHORT ANSWER */}
      {activity.type === "SHORT_ANSWER" && (() => {
        const p = activity.payload as ShortAnswerPayload;
        return (
          <div className="space-y-3">
            <p className="text-sm text-slate-700 dark:text-slate-200 font-medium">{p.question}</p>
            <input
              type="text"
              value={shortText}
              onChange={(e) => setShortText(e.target.value)}
              placeholder="Type your answer..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              disabled={!shortText.trim()}
              onClick={() => submitEvaluation({ text: shortText })}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
            >
              Submit Answer
            </button>
          </div>
        );
      })()}

      {/* FLASHCARDS */}
      {activity.type === "FLASHCARDS" && (() => {
        const p = activity.payload as FlashcardsPayload;
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {p.cards.map((card) => {
                const isFlipped = flippedCardId === card.id;
                const isMastered = masteredCards.includes(card.id);
                return (
                  <div
                    key={card.id}
                    className={`rounded-xl border p-4 space-y-3 transition ${
                      isMastered
                        ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setFlippedCardId(isFlipped ? null : card.id)}
                      className="w-full text-left space-y-1.5 focus:outline-none"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        {isFlipped ? "Answer / Takeaway" : "Prompt (Click to Flip)"}
                      </span>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {isFlipped ? card.back : card.front}
                      </p>
                    </button>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                      <button
                        type="button"
                        onClick={() => setFlippedCardId(isFlipped ? null : card.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600"
                      >
                        <ArrowPathIcon className="w-3.5 h-3.5" />
                        Flip
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMasteredCards((prev) =>
                            prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id]
                          )
                        }
                        className={`text-xs font-bold ${
                          isMastered ? "text-emerald-600 dark:text-emerald-400" : "text-indigo-600 dark:text-indigo-400"
                        }`}
                      >
                        {isMastered ? "Mastered ✓" : "Mark Got It"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => submitEvaluation({ masteredIds: masteredCards })}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
            >
              Complete Flashcard Review
            </button>
          </div>
        );
      })()}

      {/* MATCHING */}
      {activity.type === "MATCHING" && (() => {
        const p = activity.payload as MatchingPayload;
        return (
          <div className="space-y-3">
            {p.instruction && <p className="text-sm text-slate-600 dark:text-slate-300">{p.instruction}</p>}
            <div className="space-y-2.5">
              {p.pairs.map((pair) => (
                <div
                  key={pair.id}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center rounded-xl border border-slate-200 dark:border-slate-800 p-3"
                >
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{pair.left}</span>
                  <select
                    aria-label={`Match for ${pair.left}`}
                    value={matchSelections[pair.id] || ""}
                    onChange={(e) =>
                      setMatchSelections((prev) => ({ ...prev, [pair.id]: e.target.value }))
                    }
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">Select matching concept...</option>
                    {shuffledRightOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => submitEvaluation({ mappings: matchSelections })}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
            >
              Check Matches
            </button>
          </div>
        );
      })()}

      {/* ORDERING */}
      {activity.type === "ORDERING" && (() => {
        const p = activity.payload as OrderingPayload;
        const itemMap = new Map(p.items.map((i) => [i.id, i.label]));
        return (
          <div className="space-y-3">
            {p.instruction && <p className="text-sm text-slate-600 dark:text-slate-300">{p.instruction}</p>}
            <ul className="space-y-2">
              {orderedIds.map((id, idx) => (
                <li
                  key={id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5"
                >
                  <span className="text-sm font-medium text-slate-900 dark:text-white">
                    {idx + 1}. {itemMap.get(id)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Move up"
                      disabled={idx === 0}
                      onClick={() => moveOrderItem(idx, -1)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-white dark:hover:bg-slate-700"
                    >
                      <ArrowUpIcon className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Move down"
                      disabled={idx === orderedIds.length - 1}
                      onClick={() => moveOrderItem(idx, 1)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-white dark:hover:bg-slate-700"
                    >
                      <ArrowDownIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => submitEvaluation({ orderedIds })}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
            >
              Verify Sequence
            </button>
          </div>
        );
      })()}

      {/* SCENARIO */}
      {activity.type === "SCENARIO" && (() => {
        const p = activity.payload as ScenarioPayload;
        return (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 text-sm text-slate-700 dark:text-slate-200">
              {p.scenario}
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{p.question}</p>
            <div className="space-y-2">
              {p.choices.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setScenarioChoice(ch.id)}
                  className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition ${
                    scenarioChoice === ch.id
                      ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100 font-semibold"
                      : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!scenarioChoice}
              onClick={() => submitEvaluation({ choiceId: scenarioChoice })}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
            >
              Test Decision
            </button>
          </div>
        );
      })()}

      {/* STEP BY STEP */}
      {activity.type === "STEP_BY_STEP" && (() => {
        const p = activity.payload as StepByStepPayload;
        return (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{p.problem}</p>
            <div className="space-y-2.5">
              {p.steps.map((st, idx) => (
                <div key={st.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Step {idx + 1}: {st.prompt}
                  </label>
                  <input
                    type="text"
                    value={stepAnswers[st.id] || ""}
                    onChange={(e) =>
                      setStepAnswers((prev) => ({ ...prev, [st.id]: e.target.value }))
                    }
                    placeholder="Enter step answer..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                  {st.hint && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Hint: {st.hint}</p>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => submitEvaluation({ steps: stepAnswers })}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
            >
              Check All Steps
            </button>
          </div>
        );
      })()}

      {/* REFLECTION */}
      {activity.type === "REFLECTION" && (() => {
        const p = activity.payload as ReflectionPayload;
        return (
          <div className="space-y-3">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{p.prompt}</p>
            {p.guidingQuestions && p.guidingQuestions.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                {p.guidingQuestions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            )}
            <textarea
              rows={3}
              value={shortText}
              onChange={(e) => setShortText(e.target.value)}
              placeholder="Write your reflection here..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={() => submitEvaluation({ text: shortText })}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
            >
              Save Reflection
            </button>
          </div>
        );
      })()}

      {/* Evaluation Feedback Banner */}
      {result && (
        <div
          role="status"
          className={`rounded-xl p-3.5 border text-xs flex items-start gap-2.5 ${
            result.passed
              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
              : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200"
          }`}
        >
          <CheckCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold">
              {result.passed ? "Activity Completed" : "Keep Practicing"} &bull; {result.scorePercent}% ({result.earnedPoints}/{result.maxPoints} XP)
            </p>
            <p>{result.feedback}</p>
          </div>
        </div>
      )}
    </div>
  );
}
