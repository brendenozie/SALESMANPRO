"use client";

import React, { useState } from "react";
import { PlusIcon, TrashIcon, SparklesIcon } from "@heroicons/react/24/outline";
import {
  InteractiveActivityType,
  LearningActivityDefinition,
} from "@/lib/learning-engine/activityEngine";
import { buildDeterministicActivityFromObjective } from "@/lib/learning-engine/activityIntelligence";

interface LessonActivityAuthoringEditorProps {
  activities: LearningActivityDefinition[];
  onChange: (next: LearningActivityDefinition[]) => void;
}

const SUPPORTED_TYPES: Array<{ value: InteractiveActivityType; label: string }> = [
  { value: "MULTI_STAGE", label: "Multi-Stage Interactive Lesson" },
  { value: "INTERACTIVE_MATH", label: "Interactive Math & Fractions" },
  { value: "MATCHING", label: "Matching Pairs (Drag & Tap)" },
  { value: "MULTIPLE_CHOICE", label: "Multiple Choice" },
  { value: "FILL_IN_THE_BLANK", label: "Fill in the Blank" },
  { value: "ORDERING", label: "Ordering / Sequence" },
  { value: "CATEGORIZATION", label: "Categorization & Sorting" },
  { value: "TRUE_FALSE", label: "True or False" },
  { value: "DIAGRAM_LABELING", label: "Interactive Diagram Labeling" },
  { value: "WORD_LANGUAGE", label: "Word & Language Builder" },
  { value: "SCENARIO", label: "Scenario Challenge" },
  { value: "FLASHCARDS", label: "Flashcards & Memory" },
  { value: "STEP_BY_STEP", label: "Step-by-Step Problem" },
  { value: "SHORT_ANSWER", label: "Short Answer" },
  { value: "REFLECTION", label: "Reflection" },
];

function createDefaultActivity(type: InteractiveActivityType): LearningActivityDefinition {
  const id = `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  switch (type) {
    case "FLASHCARDS":
      return {
        id,
        title: "Concept Flashcards",
        type,
        points: 10,
        payload: {
          cards: [{ id: `c-${Date.now()}`, front: "Key Concept", back: "Clear definition or takeaway" }],
        },
      };
    case "MATCHING":
      return {
        id,
        title: "Concept Matching",
        type,
        points: 15,
        payload: {
          instruction: "Match each concept to its definition.",
          pairs: [
            { id: `p1-${Date.now()}`, left: "Term A", right: "Definition A" },
            { id: `p2-${Date.now()}`, left: "Term B", right: "Definition B" },
          ],
        },
      };
    case "ORDERING":
      return {
        id,
        title: "Process Ordering",
        type,
        points: 15,
        payload: {
          instruction: "Arrange these steps in the correct order.",
          items: [
            { id: `o1-${Date.now()}`, label: "Step 1: First action" },
            { id: `o2-${Date.now()}`, label: "Step 2: Next action" },
          ],
        },
      };
    case "SCENARIO":
      return {
        id,
        title: "Real-World Scenario",
        type,
        points: 15,
        payload: {
          scenario: "Describe the situation the learner faces.",
          question: "What is the best decision?",
          choices: [
            { id: "a", label: "Optimal approach", isOptimal: true, feedback: "Great judgment!" },
            { id: "b", label: "Suboptimal approach", isOptimal: false, feedback: "Consider the risks." },
          ],
        },
      };
    case "STEP_BY_STEP":
      return {
        id,
        title: "Guided Problem Solving",
        type,
        points: 20,
        payload: {
          problem: "Solve the problem step by step.",
          steps: [
            { id: `s1-${Date.now()}`, prompt: "Step 1 prompt", hint: "Helpful hint", expectedAnswer: "answer" },
          ],
        },
      };
    case "MULTIPLE_CHOICE":
      return {
        id,
        title: "Quick Concept Check",
        type,
        points: 10,
        payload: {
          question: "Enter your question",
          options: ["Option A", "Option B", "Option C"],
          correctIndex: 0,
          hint: "Review the main idea.",
        },
      };
    case "SHORT_ANSWER":
      return {
        id,
        title: "Short Answer Check",
        type,
        points: 10,
        payload: {
          question: "Ask a concise question",
          acceptedAnswers: ["key term"],
          hint: "Focus on the core term.",
        },
      };
    case "REFLECTION":
      return {
        id,
        title: "Lesson Reflection",
        type: "REFLECTION",
        points: 10,
        payload: {
          prompt: "Summarize what you learned and how you will apply it.",
          minLength: 20,
        },
      };
    default:
      return buildDeterministicActivityFromObjective(
        {
          topic: "Lesson Practice",
          preferredType: type,
        },
        id
      );
  }
}

export default function LessonActivityAuthoringEditor({
  activities,
  onChange,
}: LessonActivityAuthoringEditorProps) {
  const [newType, setNewType] = useState<InteractiveActivityType>("FLASHCARDS");

  const handleAdd = () => {
    onChange([...activities, createDefaultActivity(newType)]);
  };

  const handleRemove = (id: string) => {
    onChange(activities.filter((a) => a.id !== id));
  };

  const updateActivity = (id: string, patch: Partial<LearningActivityDefinition>) => {
    onChange(activities.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const updatePayload = (id: string, payloadPatch: any) => {
    onChange(
      activities.map((a) =>
        a.id === id ? { ...a, payload: { ...(a.payload as any), ...payloadPatch } } : a
      )
    );
  };

  return (
    <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SparklesIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            Interactive Learning Activities ({activities.length})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as InteractiveActivityType)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
          >
            {SUPPORTED_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            Add Activity
          </button>
        </div>
      </div>

      {activities.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No custom activities authored yet. Add Flashcards, Matching, Ordering, Scenario, or Step-by-Step exercises above.
        </p>
      ) : (
        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
          {activities.map((act, idx) => {
            const p: any = act.payload;
            return (
              <div
                key={act.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    #{idx + 1} &bull; {act.type.replace(/_/g, " ")}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemove(act.id)}
                    className="text-rose-500 hover:text-rose-700 p-1"
                    aria-label="Remove activity"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={act.title}
                    onChange={(e) => updateActivity(act.id, { title: e.target.value })}
                    placeholder="Activity Title"
                    className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                  />
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={act.points ?? 10}
                    onChange={(e) => updateActivity(act.id, { points: Number(e.target.value) || 10 })}
                    placeholder="XP"
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                  />
                </div>

                {/* Type-specific compact editors */}
                {act.type === "FLASHCARDS" && (
                  <div className="space-y-1.5">
                    {(p.cards || []).map((c: any, ci: number) => (
                      <div key={c.id} className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={c.front}
                          onChange={(e) => {
                            const cards = [...p.cards];
                            cards[ci] = { ...c, front: e.target.value };
                            updatePayload(act.id, { cards });
                          }}
                          placeholder="Front"
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                        />
                        <input
                          type="text"
                          value={c.back}
                          onChange={(e) => {
                            const cards = [...p.cards];
                            cards[ci] = { ...c, back: e.target.value };
                            updatePayload(act.id, { cards });
                          }}
                          placeholder="Back"
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updatePayload(act.id, {
                          cards: [...(p.cards || []), { id: `c-${Date.now()}`, front: "", back: "" }],
                        })
                      }
                      className="text-[11px] font-semibold text-indigo-600 hover:underline"
                    >
                      + Add Card
                    </button>
                  </div>
                )}

                {act.type === "MATCHING" && (
                  <div className="space-y-1.5">
                    {(p.pairs || []).map((pair: any, pi: number) => (
                      <div key={pair.id} className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={pair.left}
                          onChange={(e) => {
                            const pairs = [...p.pairs];
                            pairs[pi] = { ...pair, left: e.target.value };
                            updatePayload(act.id, { pairs });
                          }}
                          placeholder="Concept"
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                        />
                        <input
                          type="text"
                          value={pair.right}
                          onChange={(e) => {
                            const pairs = [...p.pairs];
                            pairs[pi] = { ...pair, right: e.target.value };
                            updatePayload(act.id, { pairs });
                          }}
                          placeholder="Definition"
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updatePayload(act.id, {
                          pairs: [...(p.pairs || []), { id: `p-${Date.now()}`, left: "", right: "" }],
                        })
                      }
                      className="text-[11px] font-semibold text-indigo-600 hover:underline"
                    >
                      + Add Pair
                    </button>
                  </div>
                )}

                {act.type === "ORDERING" && (
                  <div className="space-y-1.5">
                    {(p.items || []).map((item: any, ii: number) => (
                      <input
                        key={item.id}
                        type="text"
                        value={item.label}
                        onChange={(e) => {
                          const items = [...p.items];
                          items[ii] = { ...item, label: e.target.value };
                          updatePayload(act.id, { items });
                        }}
                        placeholder={`Step ${ii + 1}`}
                        className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updatePayload(act.id, {
                          items: [...(p.items || []), { id: `o-${Date.now()}`, label: "" }],
                        })
                      }
                      className="text-[11px] font-semibold text-indigo-600 hover:underline"
                    >
                      + Add Step (in correct order)
                    </button>
                  </div>
                )}

                {act.type === "SCENARIO" && (
                  <div className="space-y-1.5">
                    <textarea
                      rows={2}
                      value={p.scenario || ""}
                      onChange={(e) => updatePayload(act.id, { scenario: e.target.value })}
                      placeholder="Scenario description..."
                      className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <input
                      type="text"
                      value={p.question || ""}
                      onChange={(e) => updatePayload(act.id, { question: e.target.value })}
                      placeholder="Decision question"
                      className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    {(p.choices || []).map((ch: any, ci: number) => (
                      <div key={ch.id} className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 items-center">
                        <input
                          type="text"
                          value={ch.label}
                          onChange={(e) => {
                            const choices = [...p.choices];
                            choices[ci] = { ...ch, label: e.target.value };
                            updatePayload(act.id, { choices });
                          }}
                          placeholder="Choice label"
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                        />
                        <input
                          type="text"
                          value={ch.feedback}
                          onChange={(e) => {
                            const choices = [...p.choices];
                            choices[ci] = { ...ch, feedback: e.target.value };
                            updatePayload(act.id, { choices });
                          }}
                          placeholder="Feedback"
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                        />
                        <label className="flex items-center gap-1 text-[11px] font-semibold">
                          <input
                            type="checkbox"
                            checked={Boolean(ch.isOptimal)}
                            onChange={(e) => {
                              const choices = [...p.choices];
                              choices[ci] = { ...ch, isOptimal: e.target.checked };
                              updatePayload(act.id, { choices });
                            }}
                          />
                          Optimal
                        </label>
                      </div>
                    ))}
                  </div>
                )}

                {act.type === "STEP_BY_STEP" && (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={p.problem || ""}
                      onChange={(e) => updatePayload(act.id, { problem: e.target.value })}
                      placeholder="Problem statement"
                      className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    {(p.steps || []).map((st: any, si: number) => (
                      <div key={st.id} className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={st.prompt}
                          onChange={(e) => {
                            const steps = [...p.steps];
                            steps[si] = { ...st, prompt: e.target.value };
                            updatePayload(act.id, { steps });
                          }}
                          placeholder={`Step ${si + 1} prompt`}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                        />
                        <input
                          type="text"
                          value={st.expectedAnswer}
                          onChange={(e) => {
                            const steps = [...p.steps];
                            steps[si] = { ...st, expectedAnswer: e.target.value };
                            updatePayload(act.id, { steps });
                          }}
                          placeholder="Expected answer"
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updatePayload(act.id, {
                          steps: [
                            ...(p.steps || []),
                            { id: `s-${Date.now()}`, prompt: "", expectedAnswer: "" },
                          ],
                        })
                      }
                      className="text-[11px] font-semibold text-indigo-600 hover:underline"
                    >
                      + Add Step
                    </button>
                  </div>
                )}

                {act.type === "MULTIPLE_CHOICE" && (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={p.question || ""}
                      onChange={(e) => updatePayload(act.id, { question: e.target.value })}
                      placeholder="Question"
                      className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <input
                      type="text"
                      value={(p.options || []).join(" | ")}
                      onChange={(e) =>
                        updatePayload(act.id, {
                          options: e.target.value.split("|").map((s) => s.trim()),
                        })
                      }
                      placeholder="Options separated by |"
                      className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>
                )}

                {act.type === "SHORT_ANSWER" && (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={p.question || ""}
                      onChange={(e) => updatePayload(act.id, { question: e.target.value })}
                      placeholder="Question"
                      className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <input
                      type="text"
                      value={(p.acceptedAnswers || []).join(", ")}
                      onChange={(e) =>
                        updatePayload(act.id, {
                          acceptedAnswers: e.target.value.split(",").map((s) => s.trim()),
                        })
                      }
                      placeholder="Accepted answers (comma-separated)"
                      className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>
                )}

                {act.type === "REFLECTION" && (
                  <input
                    type="text"
                    value={p.prompt || ""}
                    onChange={(e) => updatePayload(act.id, { prompt: e.target.value })}
                    placeholder="Reflection prompt"
                    className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
