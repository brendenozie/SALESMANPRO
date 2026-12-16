"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircleIcon,
  LightBulbIcon,
  ArrowPathIcon,
  SparklesIcon,
  SpeakerWaveIcon,
  PauseIcon,
  PlayIcon,
  TrophyIcon,
  ClockIcon,
  ArrowRightIcon,
  ArrowLeftIcon,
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
  FillInTheBlankPayload,
  InteractiveMathPayload,
  CategorizationPayload,
  TrueFalsePayload,
  DiagramLabelingPayload,
  WordLanguagePayload,
  MultiStagePayload,
} from "@/lib/learning-engine/activityEngine";
import FractionVisualSvg from "./interactions/FractionVisualSvg";
import MatchingInteraction from "./interactions/MatchingInteraction";
import InteractiveMathInteraction from "./interactions/InteractiveMathInteraction";
import FillInBlankInteraction from "./interactions/FillInBlankInteraction";
import OrderingInteraction from "./interactions/OrderingInteraction";
import CategorizationInteraction from "./interactions/CategorizationInteraction";
import TrueFalseInteraction from "./interactions/TrueFalseInteraction";
import DiagramLabelingInteraction from "./interactions/DiagramLabelingInteraction";
import WordLanguageInteraction from "./interactions/WordLanguageInteraction";
import FlashcardsMemoryInteraction from "./interactions/FlashcardsMemoryInteraction";

export interface ActivityCompletionMeta {
  timeSpentSeconds: number;
  attemptsCount: number;
}

interface ActivityRendererProps {
  activity: LearningActivityDefinition;
  initialResponse?: any;
  onProgressChange?: (draftResponse: any, timeSpentSeconds: number) => void;
  onComplete?: (
    result: ActivityEvaluationResult,
    response: any,
    meta?: ActivityCompletionMeta
  ) => void | Promise<void>;
  readOnly?: boolean;
}

export default function ActivityRenderer({
  activity,
  initialResponse,
  onProgressChange,
  onComplete,
  readOnly = false,
}: ActivityRendererProps) {
  const [result, setResult] = useState<ActivityEvaluationResult | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [attemptsCount, setAttemptsCount] = useState(0);

  // Per-type interactive state
  const [selectedMcq, setSelectedMcq] = useState<number | null>(
    typeof initialResponse?.selectedIndex === "number" ? initialResponse.selectedIndex : null
  );
  const [shortText, setShortText] = useState<string>(initialResponse?.text || "");
  const [masteredCards, setMasteredCards] = useState<string[]>(
    Array.isArray(initialResponse?.masteredIds) ? initialResponse.masteredIds : []
  );
  const [matchSelections, setMatchSelections] = useState<Record<string, string>>(
    initialResponse?.mappings || {}
  );
  const [orderedIds, setOrderedIds] = useState<string[]>(() => {
    if (Array.isArray(initialResponse?.orderedIds)) return initialResponse.orderedIds;
    if (activity.type !== "ORDERING") return [];
    const items = (activity.payload as OrderingPayload).items || [];
    return [...items].reverse().map((i) => i.id);
  });
  const [scenarioChoice, setScenarioChoice] = useState<string | null>(
    initialResponse?.choiceId || null
  );
  const [stepAnswers, setStepAnswers] = useState<Record<string, string>>(
    initialResponse?.steps || {}
  );
  const [blankAnswers, setBlankAnswers] = useState<Record<string, string>>(
    initialResponse?.blanks || {}
  );
  const [mathResponse, setMathResponse] = useState<any>(initialResponse || {});
  const [catAssignments, setCatAssignments] = useState<Record<string, string>>(
    initialResponse?.assignments || {}
  );
  const [tfAnswers, setTfAnswers] = useState<Record<string, boolean>>(
    initialResponse?.answers || {}
  );
  const [diagramLabels, setDiagramLabels] = useState<Record<string, string>>(
    initialResponse?.labels || {}
  );
  const [wordAnswer, setWordAnswer] = useState<string>(
    initialResponse?.word || initialResponse?.answer || ""
  );

  // Multi-stage state
  const [activeStageIndex, setActiveStageIndex] = useState(0);
  const [stageResponses, setStageResponses] = useState<Record<string, any>>(
    initialResponse?.stages || {}
  );
  const [stageResults, setStageResults] = useState<Record<string, ActivityEvaluationResult>>({});

  useEffect(() => {
    if (isPaused || result?.passed || readOnly) return;
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isPaused, result?.passed, readOnly]);

  const speakText = (text: string) => {
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.rate = 0.95;
        window.speechSynthesis.speak(utt);
      }
    } catch {
      // Ignore on environments without Web Speech API
    }
  };

  const submitEvaluation = async (responsePayload: any) => {
    if (readOnly) return;
    const evalResult = evaluateLearningActivity(activity, responsePayload);
    const nextAttempts = attemptsCount + 1;
    setAttemptsCount(nextAttempts);
    setResult(evalResult);
    if (onComplete) {
      await onComplete(evalResult, responsePayload, {
        timeSpentSeconds: elapsedSeconds,
        attemptsCount: nextAttempts,
      });
    }
  };

  const handleRetry = () => {
    setResult(null);
    setShowHint(false);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const hintText =
    (activity.payload as any)?.hint ||
    (Array.isArray(activity.hints) ? activity.hints[0] : undefined);

  // MULTI-STAGE ORCHESTRATOR
  if (activity.type === "MULTI_STAGE") {
    const p = activity.payload as MultiStagePayload;
    const stages = p.stages || [];
    const currentStage = stages[activeStageIndex];
    const completedStagesCount = Object.keys(stageResponses).length;

    const finalizeMultiStage = async (latestResponses: Record<string, any>) => {
      await submitEvaluation({ stages: latestResponses });
    };

    return (
      <div className="rounded-3xl border-2 border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 space-y-5 shadow-sm">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                <SparklesIcon className="w-3.5 h-3.5" />
                {activity.subject || "Interactive Lesson"}
              </span>
              {activity.difficulty && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {activity.difficulty}
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
              {activity.title}
            </h3>
            {activity.description && (
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                {activity.description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-extrabold">
              +{activity.points ?? 40} pts
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold">
              <ClockIcon className="w-3.5 h-3.5" />
              {formatTimer(elapsedSeconds)}
            </span>
            <button
              type="button"
              onClick={() => {
                const nextPaused = !isPaused;
                setIsPaused(nextPaused);
                if (nextPaused && onProgressChange) {
                  onProgressChange({ stages: stageResponses }, elapsedSeconds);
                }
              }}
              aria-label={isPaused ? "Resume activity" : "Pause activity"}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              {isPaused ? <PlayIcon className="w-4 h-4" /> : <PauseIcon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Stage Progress Stepper */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>
              Stage {activeStageIndex + 1} of {stages.length}
            </span>
            <span>{Math.round((completedStagesCount / Math.max(1, stages.length)) * 100)}% Explored</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {stages.map((st, idx) => {
              const isCurrent = idx === activeStageIndex;
              const isDone = Boolean(stageResponses[st.id]);
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setActiveStageIndex(idx)}
                  className={`text-left px-3 py-2 rounded-xl border-2 text-xs font-bold transition flex items-center justify-between gap-2 ${
                    isCurrent
                      ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-100"
                      : isDone
                      ? "border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-200"
                      : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <span className="truncate">{st.title}</span>
                  {isDone && <CheckCircleIcon className="w-4 h-4 text-emerald-600 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {isPaused ? (
          <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-center space-y-3">
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              Activity Paused — Your progress is saved.
            </p>
            <button
              type="button"
              onClick={() => setIsPaused(false)}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold"
            >
              Resume Learning
            </button>
          </div>
        ) : currentStage ? (
          <div className="space-y-4">
            <ActivityRenderer
              key={currentStage.id}
              activity={currentStage.activity}
              initialResponse={stageResponses[currentStage.id]}
              readOnly={readOnly}
              onComplete={async (subRes, subPayload) => {
                const nextResponses = {
                  ...stageResponses,
                  [currentStage.id]: { ...subPayload, explored: true, completed: true },
                };
                setStageResponses(nextResponses);
                setStageResults((prev) => ({ ...prev, [currentStage.id]: subRes }));
                if (onProgressChange) {
                  onProgressChange({ stages: nextResponses }, elapsedSeconds);
                }
                if (activeStageIndex === stages.length - 1) {
                  await finalizeMultiStage(nextResponses);
                }
              }}
            />

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={activeStageIndex === 0}
                onClick={() => setActiveStageIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-40"
              >
                <ArrowLeftIcon className="w-3.5 h-3.5" />
                Previous Stage
              </button>

              {activeStageIndex < stages.length - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!stageResponses[currentStage.id] && currentStage.isGraded === false) {
                      setStageResponses((prev) => ({
                        ...prev,
                        [currentStage.id]: { explored: true },
                      }));
                    }
                    setActiveStageIndex((i) => Math.min(stages.length - 1, i + 1));
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                >
                  Next Stage
                  <ArrowRightIcon className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => finalizeMultiStage(stageResponses)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <TrophyIcon className="w-4 h-4" />
                  Finish & View Summary
                </button>
              )}
            </div>
          </div>
        ) : null}

        {/* Final Multi-Stage Completion Summary */}
        {result && (
          <div
            className={`rounded-2xl border-2 p-5 space-y-3 ${
              result.passed
                ? "border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30"
                : "border-amber-400 bg-amber-50/70 dark:bg-amber-950/30"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrophyIcon className="w-6 h-6 text-amber-500" />
                <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {result.passed ? "Activity Mastered!" : "Keep Practicing!"}
                </h4>
              </div>
              <span className="text-sm font-extrabold text-indigo-700 dark:text-indigo-300">
                {result.scorePercent}% · +{result.earnedPoints}/{result.maxPoints} pts
              </span>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-200">{result.feedback}</p>
            <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>Stages Passed: {result.correctCount}/{result.totalCount}</span>
              <span>Time Spent: {formatTimer(elapsedSeconds)}</span>
              {result.areasForPractice && result.areasForPractice.length > 0 && (
                <span>Review: {result.areasForPractice.join(", ")}</span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
              <SparklesIcon className="w-3.5 h-3.5" />
              {activity.type.replace(/_/g, " ")}
            </span>
            {activity.topic && (
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {activity.topic}
              </span>
            )}
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1.5">
            {activity.title}
          </h3>
          {activity.instructions && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {activity.instructions}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              speakText(`${activity.title}. ${activity.instructions || ""} ${(activity.payload as any)?.question || (activity.payload as any)?.prompt || ""}`)
            }
            aria-label="Read activity aloud"
            title="Read Aloud"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
          >
            <SpeakerWaveIcon className="w-4 h-4" />
          </button>
          {typeof activity.points === "number" && (
            <span className="px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-xs font-extrabold text-amber-600 dark:text-amber-400">
              +{activity.points} pts
            </span>
          )}
        </div>
      </div>

      {/* MULTIPLE CHOICE */}
      {activity.type === "MULTIPLE_CHOICE" && (() => {
        const p = activity.payload as MultipleChoicePayload;
        return (
          <div className="space-y-3">
            {p.visualFraction && (
              <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 inline-block">
                <FractionVisualSvg
                  numerator={p.visualFraction.numerator}
                  denominator={p.visualFraction.denominator}
                  shape={p.visualFraction.shape || "circle"}
                  label={`${p.visualFraction.numerator}/${p.visualFraction.denominator}`}
                />
              </div>
            )}
            <p className="text-sm text-slate-800 dark:text-slate-100 font-semibold">{p.question}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {p.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={readOnly}
                  onClick={() => setSelectedMcq(idx)}
                  aria-pressed={selectedMcq === idx}
                  className={`w-full text-left px-4 py-3 rounded-xl border-2 text-sm transition ${
                    selectedMcq === idx
                      ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100 font-bold"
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
                disabled={readOnly || selectedMcq === null}
                onClick={() => submitEvaluation({ selectedIndex: selectedMcq })}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
              >
                Check Answer
              </button>
            </div>
          </div>
        );
      })()}

      {/* SHORT ANSWER */}
      {activity.type === "SHORT_ANSWER" && (() => {
        const p = activity.payload as ShortAnswerPayload;
        return (
          <div className="space-y-3">
            <p className="text-sm text-slate-800 dark:text-slate-100 font-semibold">{p.question}</p>
            <input
              type="text"
              disabled={readOnly}
              value={shortText}
              onChange={(e) => setShortText(e.target.value)}
              placeholder="Type your answer..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              disabled={readOnly || !shortText.trim()}
              onClick={() => submitEvaluation({ text: shortText })}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
            >
              Submit Answer
            </button>
          </div>
        );
      })()}

      {/* FLASHCARDS & MEMORY */}
      {activity.type === "FLASHCARDS" && (
        <FlashcardsMemoryInteraction
          payload={activity.payload as FlashcardsPayload}
          masteredIds={masteredCards}
          onChangeMastered={setMasteredCards}
          onSubmit={() => submitEvaluation({ masteredIds: masteredCards })}
          disabled={readOnly}
        />
      )}

      {/* MATCHING (Drag-and-Drop + Tap-to-Match) */}
      {activity.type === "MATCHING" && (
        <MatchingInteraction
          payload={activity.payload as MatchingPayload}
          mappings={matchSelections}
          onChange={setMatchSelections}
          onSubmit={() => submitEvaluation({ mappings: matchSelections })}
          itemResults={result?.itemResults}
          disabled={readOnly}
        />
      )}

      {/* ORDERING (Drag-and-Drop + Keyboard/Buttons) */}
      {activity.type === "ORDERING" && (
        <OrderingInteraction
          payload={activity.payload as OrderingPayload}
          orderedIds={orderedIds}
          onChange={setOrderedIds}
          onSubmit={() => submitEvaluation({ orderedIds })}
          itemResults={result?.itemResults}
          disabled={readOnly}
        />
      )}

      {/* FILL IN THE BLANK */}
      {activity.type === "FILL_IN_THE_BLANK" && (
        <FillInBlankInteraction
          payload={activity.payload as FillInTheBlankPayload}
          blanks={blankAnswers}
          onChange={setBlankAnswers}
          onSubmit={() => submitEvaluation({ blanks: blankAnswers })}
          itemResults={result?.itemResults}
          disabled={readOnly}
        />
      )}

      {/* INTERACTIVE MATH */}
      {activity.type === "INTERACTIVE_MATH" && (
        <InteractiveMathInteraction
          payload={activity.payload as InteractiveMathPayload}
          response={mathResponse}
          onChange={setMathResponse}
          onSubmit={() => submitEvaluation(mathResponse)}
          disabled={readOnly}
        />
      )}

      {/* CATEGORIZATION */}
      {activity.type === "CATEGORIZATION" && (
        <CategorizationInteraction
          payload={activity.payload as CategorizationPayload}
          assignments={catAssignments}
          onChange={setCatAssignments}
          onSubmit={() => submitEvaluation({ assignments: catAssignments })}
          itemResults={result?.itemResults}
          disabled={readOnly}
        />
      )}

      {/* TRUE / FALSE */}
      {activity.type === "TRUE_FALSE" && (
        <TrueFalseInteraction
          payload={activity.payload as TrueFalsePayload}
          answers={tfAnswers}
          onChange={setTfAnswers}
          onSubmit={() => submitEvaluation({ answers: tfAnswers })}
          itemResults={result?.itemResults}
          disabled={readOnly}
        />
      )}

      {/* DIAGRAM LABELING */}
      {activity.type === "DIAGRAM_LABELING" && (
        <DiagramLabelingInteraction
          payload={activity.payload as DiagramLabelingPayload}
          labels={diagramLabels}
          onChange={setDiagramLabels}
          onSubmit={() => submitEvaluation({ labels: diagramLabels })}
          itemResults={result?.itemResults}
          disabled={readOnly}
        />
      )}

      {/* WORD & LANGUAGE */}
      {activity.type === "WORD_LANGUAGE" && (
        <WordLanguageInteraction
          payload={activity.payload as WordLanguagePayload}
          answer={wordAnswer}
          onChange={setWordAnswer}
          onSubmit={() => submitEvaluation({ word: wordAnswer, answer: wordAnswer })}
          disabled={readOnly}
        />
      )}

      {/* SCENARIO */}
      {activity.type === "SCENARIO" && (() => {
        const p = activity.payload as ScenarioPayload;
        return (
          <div className="space-y-3">
            <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 p-3.5 text-sm text-slate-800 dark:text-slate-200">
              {p.scenario}
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{p.question}</p>
            <div className="space-y-2">
              {p.choices.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={readOnly}
                  onClick={() => setScenarioChoice(c.id)}
                  className={`w-full text-left px-4 py-3 rounded-xl border-2 text-sm transition ${
                    scenarioChoice === c.id
                      ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 font-bold"
                      : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={readOnly || !scenarioChoice}
              onClick={() => submitEvaluation({ choiceId: scenarioChoice })}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
            >
              Submit Decision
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
                <div key={st.id} className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Step {idx + 1}: {st.prompt}
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={stepAnswers[st.id] || ""}
                    onChange={(e) => setStepAnswers((prev) => ({ ...prev, [st.id]: e.target.value }))}
                    placeholder={st.hint || "Enter step answer..."}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={readOnly}
              onClick={() => submitEvaluation({ steps: stepAnswers })}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
            >
              Verify Steps
            </button>
          </div>
        );
      })()}

      {/* REFLECTION */}
      {activity.type === "REFLECTION" && (() => {
        const p = activity.payload as ReflectionPayload;
        return (
          <div className="space-y-3">
            <p className="text-sm text-slate-700 dark:text-slate-200 font-medium">{p.prompt}</p>
            {Array.isArray(p.guidingQuestions) && p.guidingQuestions.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                {p.guidingQuestions.map((q, idx) => (
                  <li key={idx}>{q}</li>
                ))}
              </ul>
            )}
            <textarea
              rows={3}
              disabled={readOnly}
              value={shortText}
              onChange={(e) => setShortText(e.target.value)}
              placeholder="Write your takeaway..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              disabled={readOnly || !shortText.trim()}
              onClick={() => submitEvaluation({ text: shortText })}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
            >
              Save Reflection
            </button>
          </div>
        );
      })()}

      {/* Hint Toggle */}
      {hintText && (
        <div>
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
          >
            <LightBulbIcon className="w-4 h-4" />
            {showHint ? "Hide Hint" : "Need a Hint?"}
          </button>
          {showHint && (
            <p className="mt-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 rounded-xl p-3">
              {hintText}
            </p>
          )}
        </div>
      )}

      {/* Feedback Banner */}
      {result && (
        <div
          role="status"
          className={`rounded-xl p-3.5 text-xs space-y-2 ${
            result.passed
              ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60"
              : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60"
          }`}
        >
          <div className="flex items-center justify-between font-bold">
            <span>{result.passed ? "Completed!" : "Keep Practicing"}</span>
            <span>
              Score: {result.scorePercent}% (+{result.earnedPoints}/{result.maxPoints} pts)
            </span>
          </div>
          <p>{result.feedback}</p>
          {!result.passed && activity.scoring?.allowRetry !== false && (
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1 font-bold text-indigo-700 dark:text-indigo-300 hover:underline"
            >
              <ArrowPathIcon className="w-3.5 h-3.5" />
              Try Again
            </button>
          )}
        </div>
      )}
    </div>
  );
}
