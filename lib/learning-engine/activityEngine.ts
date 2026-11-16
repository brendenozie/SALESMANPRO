export type InteractiveActivityType =
  | "MULTIPLE_CHOICE"
  | "SHORT_ANSWER"
  | "FLASHCARDS"
  | "MATCHING"
  | "ORDERING"
  | "SCENARIO"
  | "STEP_BY_STEP"
  | "REFLECTION";

export interface MultipleChoicePayload {
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  hint?: string;
}

export interface ShortAnswerPayload {
  question: string;
  acceptedAnswers: string[];
  explanation?: string;
  hint?: string;
}

export interface FlashcardsPayload {
  cards: Array<{ id: string; front: string; back: string }>;
}

export interface MatchingPayload {
  instruction?: string;
  pairs: Array<{ id: string; left: string; right: string }>;
}

export interface OrderingPayload {
  instruction?: string;
  items: Array<{ id: string; label: string }>; // Correct order
}

export interface ScenarioPayload {
  scenario: string;
  question: string;
  choices: Array<{ id: string; label: string; isOptimal: boolean; feedback: string }>;
}

export interface StepByStepPayload {
  problem: string;
  steps: Array<{
    id: string;
    prompt: string;
    hint?: string;
    expectedAnswer: string;
  }>;
}

export interface ReflectionPayload {
  prompt: string;
  guidingQuestions?: string[];
  minLength?: number;
}

export interface LearningActivityDefinition {
  id: string;
  title: string;
  type: InteractiveActivityType;
  topic?: string;
  points?: number;
  payload:
    | MultipleChoicePayload
    | ShortAnswerPayload
    | FlashcardsPayload
    | MatchingPayload
    | OrderingPayload
    | ScenarioPayload
    | StepByStepPayload
    | ReflectionPayload;
}

export interface ActivityEvaluationResult {
  passed: boolean;
  scorePercent: number;
  earnedPoints: number;
  maxPoints: number;
  feedback: string;
}

/**
 * Deterministic server/client-safe evaluator for all structured learning activity types.
 */
export function evaluateLearningActivity(
  activity: LearningActivityDefinition,
  response: any
): ActivityEvaluationResult {
  const maxPoints = activity.points ?? 10;

  switch (activity.type) {
    case "MULTIPLE_CHOICE": {
      const p = activity.payload as MultipleChoicePayload;
      const selected = Number(response?.selectedIndex);
      const passed = selected === p.correctIndex;
      return {
        passed,
        scorePercent: passed ? 100 : 0,
        earnedPoints: passed ? maxPoints : 0,
        maxPoints,
        feedback: passed
          ? p.explanation || "Great job! That is correct."
          : p.hint || p.explanation || "Not quite—review the concept and try again.",
      };
    }

    case "SHORT_ANSWER": {
      const p = activity.payload as ShortAnswerPayload;
      const given = String(response?.text || "").trim().toLowerCase();
      const accepted = (p.acceptedAnswers || []).map((a) => a.trim().toLowerCase());
      const passed = Boolean(given) && accepted.some((a) => given === a || given.includes(a));
      return {
        passed,
        scorePercent: passed ? 100 : 0,
        earnedPoints: passed ? maxPoints : 0,
        maxPoints,
        feedback: passed
          ? p.explanation || "Well reasoned! Your answer matches the key concept."
          : p.hint || "Try focusing on the core term or principle from the lesson.",
      };
    }

    case "FLASHCARDS": {
      const p = activity.payload as FlashcardsPayload;
      const total = p.cards.length || 1;
      const masteredIds: string[] = Array.isArray(response?.masteredIds) ? response.masteredIds : [];
      const scorePercent = Math.round((Math.min(total, masteredIds.length) / total) * 100);
      const passed = scorePercent >= 70;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        feedback: passed
          ? `Awesome! You reviewed and mastered ${masteredIds.length} of ${total} cards.`
          : `You marked ${masteredIds.length} of ${total} cards as mastered. Flip the remaining cards to build retention.`,
      };
    }

    case "MATCHING": {
      const p = activity.payload as MatchingPayload;
      const mappings: Record<string, string> = response?.mappings || {};
      const total = p.pairs.length || 1;
      let correct = 0;
      for (const pair of p.pairs) {
        if (mappings[pair.id] === pair.right) correct++;
      }
      const scorePercent = Math.round((correct / total) * 100);
      const passed = scorePercent >= 70;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        feedback: passed
          ? `Matched ${correct} of ${total} pairs accurately!`
          : `You matched ${correct} of ${total} pairs. Check the definitions and adjust your remaining matches.`,
      };
    }

    case "ORDERING": {
      const p = activity.payload as OrderingPayload;
      const orderedIds: string[] = Array.isArray(response?.orderedIds) ? response.orderedIds : [];
      const total = p.items.length || 1;
      let inPlace = 0;
      p.items.forEach((item, idx) => {
        if (orderedIds[idx] === item.id) inPlace++;
      });
      const scorePercent = Math.round((inPlace / total) * 100);
      const passed = scorePercent === 100;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        feedback: passed
          ? "Perfect sequence! Every step is in the right order."
          : `${inPlace} of ${total} steps are in the right position. Think about what comes first.`,
      };
    }

    case "SCENARIO": {
      const p = activity.payload as ScenarioPayload;
      const choice = p.choices.find((c) => c.id === response?.choiceId);
      if (!choice) {
        return {
          passed: false,
          scorePercent: 0,
          earnedPoints: 0,
          maxPoints,
          feedback: "Select an option to see how your decision plays out.",
        };
      }
      return {
        passed: choice.isOptimal,
        scorePercent: choice.isOptimal ? 100 : 40,
        earnedPoints: choice.isOptimal ? maxPoints : Math.round(maxPoints * 0.4),
        maxPoints,
        feedback: choice.feedback,
      };
    }

    case "STEP_BY_STEP": {
      const p = activity.payload as StepByStepPayload;
      const answers: Record<string, string> = response?.steps || {};
      const total = p.steps.length || 1;
      let correct = 0;
      for (const step of p.steps) {
        const given = String(answers[step.id] || "").trim().toLowerCase();
        const expected = step.expectedAnswer.trim().toLowerCase();
        if (given && (given === expected || given.includes(expected))) {
          correct++;
        }
      }
      const scorePercent = Math.round((correct / total) * 100);
      const passed = scorePercent >= 70;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        feedback: passed
          ? `Solved ${correct} of ${total} steps cleanly!`
          : `Completed ${correct} of ${total} steps. Use the hints on any step you're unsure about.`,
      };
    }

    case "REFLECTION": {
      const p = activity.payload as ReflectionPayload;
      const text = String(response?.text || "").trim();
      const minLen = p.minLength ?? 20;
      const passed = text.length >= minLen;
      return {
        passed,
        scorePercent: passed ? 100 : Math.round((text.length / minLen) * 100),
        earnedPoints: passed ? maxPoints : 0,
        maxPoints,
        feedback: passed
          ? "Thoughtful reflection saved! Writing out what you learned strengthens long-term retention."
          : `Write at least ${minLen} characters to capture your reflection.`,
      };
    }

    default:
      return {
        passed: false,
        scorePercent: 0,
        earnedPoints: 0,
        maxPoints,
        feedback: "Unsupported activity type.",
      };
  }
}

/**
 * Derives interactive practice activities from a lesson's objectives/title when explicit activities aren't authored yet.
 */
export function buildDefaultLessonActivities(lesson: {
  id: string;
  title: string;
  objectives?: string[];
  description?: string | null;
}): LearningActivityDefinition[] {
  const objectives = (lesson.objectives || []).filter(Boolean);
  const cards =
    objectives.length > 0
      ? objectives.map((obj, i) => ({
          id: `${lesson.id}-obj-${i}`,
          front: `Key Objective ${i + 1}: ${lesson.title}`,
          back: obj,
        }))
      : [
          {
            id: `${lesson.id}-obj-0`,
            front: `Core Concept: ${lesson.title}`,
            back: lesson.description || `Summarize the main takeaway from ${lesson.title} in your own words.`,
          },
        ];

  return [
    {
      id: `${lesson.id}-flashcards`,
      title: `Concept Flashcards: ${lesson.title}`,
      type: "FLASHCARDS",
      topic: lesson.title,
      points: 10,
      payload: { cards },
    },
    {
      id: `${lesson.id}-reflection`,
      title: "Quick Reflection & Takeaway",
      type: "REFLECTION",
      topic: lesson.title,
      points: 10,
      payload: {
        prompt: `In 1–2 sentences, explain what you learned in "${lesson.title}" and how you would apply it.`,
        guidingQuestions: objectives.slice(0, 2),
        minLength: 20,
      },
    },
  ];
}
