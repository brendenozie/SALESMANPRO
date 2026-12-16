export type InteractiveActivityType =
  | "MULTIPLE_CHOICE"
  | "SHORT_ANSWER"
  | "FLASHCARDS"
  | "MATCHING"
  | "ORDERING"
  | "SCENARIO"
  | "STEP_BY_STEP"
  | "REFLECTION"
  | "FILL_IN_THE_BLANK"
  | "INTERACTIVE_MATH"
  | "CATEGORIZATION"
  | "TRUE_FALSE"
  | "DIAGRAM_LABELING"
  | "WORD_LANGUAGE"
  | "MULTI_STAGE";

export type ActivityDifficulty = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";

export interface ActivityScoringConfig {
  maxPoints: number;
  passingScorePercent?: number;
  allowRetry?: boolean;
  maxAttempts?: number;
}

export interface ActivityCompletionCriteria {
  minScorePercent?: number;
  requireAllStages?: boolean;
}

export interface ActivityAccessibilityConfig {
  readAloud?: boolean;
  keyboardNavigable?: boolean;
  highContrastSupported?: boolean;
  hintsEnabled?: boolean;
}

export interface ActivityIntelligenceMeta {
  concept: string;
  selectedPatternReason: string;
  generatedBy: "INTELLIGENCE_LAYER" | "AI" | "TEACHER" | "LEGACY_ADAPTER";
}

export interface MultipleChoicePayload {
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  hint?: string;
  visualFraction?: { numerator: number; denominator: number; shape?: "circle" | "bar" };
}

export interface ShortAnswerPayload {
  question: string;
  acceptedAnswers: string[];
  explanation?: string;
  hint?: string;
}

export interface FlashcardsPayload {
  mode?: "flip" | "memory" | "both";
  cards: Array<{
    id: string;
    front: string;
    back: string;
    hint?: string;
    category?: string;
  }>;
}

export interface MatchingPayload {
  instruction?: string;
  pairs: Array<{
    id: string;
    left: string;
    right: string;
    hint?: string;
    image?: string;
    leftVisual?: { numerator: number; denominator: number; shape?: "circle" | "bar" };
    rightVisual?: { numerator: number; denominator: number; shape?: "circle" | "bar" };
  }>;
}

export interface OrderingPayload {
  instruction?: string;
  items: Array<{ id: string; label: string; hint?: string }>; // Correct order
}

export interface ScenarioChoice {
  id: string;
  label: string;
  isOptimal: boolean;
  feedback: string;
  consequence?: string;
  nextNodeId?: string;
}

export interface ScenarioPayload {
  scenario: string;
  question: string;
  choices: ScenarioChoice[];
  reflectionPrompt?: string;
  nodes?: Array<{
    id: string;
    situation: string;
    question: string;
    choices: ScenarioChoice[];
  }>;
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

export interface FillInTheBlankSegment {
  type: "text" | "blank";
  value?: string;
  blankId?: string;
  acceptedAnswers?: string[];
  inputType?: "text" | "number" | "math";
  placeholder?: string;
  hint?: string;
}

export interface FillInTheBlankPayload {
  prompt: string;
  segments: FillInTheBlankSegment[];
  explanation?: string;
  hint?: string;
}

export interface FractionVisualShape {
  id: string;
  label?: string;
  numerator: number;
  denominator: number;
  shape?: "circle" | "bar" | "grid";
  interactive?: boolean;
}

export interface InteractiveMathPayload {
  mode: "FRACTION_VISUAL" | "NUMBER_LINE" | "ARITHMETIC" | "GEOMETRY" | "MEASUREMENT";
  prompt: string;
  question?: string;
  visualConfig: {
    shapes?: FractionVisualShape[];
    numberLine?: {
      min: number;
      max: number;
      step: number;
      targetValue?: number;
      markers?: Array<{ value: number; label: string }>;
    };
    geometry?: {
      shape: "rectangle" | "triangle" | "circle" | "square";
      dimensions: Record<string, number>;
      unit: string;
    };
  };
  answerType: "fraction" | "number" | "multiple_choice" | "visual_shade";
  options?: string[];
  acceptedAnswers?: string[];
  targetFraction?: { numerator: number; denominator: number };
  explanation?: string;
  hint?: string;
}

export interface CategorizationPayload {
  instruction?: string;
  categories: Array<{ id: string; label: string; description?: string; color?: string }>;
  items: Array<{ id: string; label: string; categoryId: string; hint?: string }>;
  explanation?: string;
}

export interface TrueFalsePayload {
  statements: Array<{
    id: string;
    statement: string;
    isTrue: boolean;
    explanation: string;
    hint?: string;
  }>;
}

export interface DiagramLabelingPayload {
  instruction?: string;
  title?: string;
  diagramType:
    | "cell"
    | "plant"
    | "water_cycle"
    | "fraction_parts"
    | "geometry_angles"
    | "solar_system"
    | "custom_svg"
    | "image";
  imageUrl?: string;
  hotspots: Array<{
    id: string;
    x: number; // 0-100 percentage
    y: number; // 0-100 percentage
    label: string;
    description?: string;
  }>;
}

export interface WordLanguagePayload {
  mode:
    | "SPELLING"
    | "WORD_CONSTRUCTION"
    | "SENTENCE_COMPLETION"
    | "GRAMMAR_IDENTIFICATION"
    | "VOCABULARY_MATCH";
  prompt: string;
  targetWord?: string;
  scrambledTiles?: string[];
  sentenceParts?: string[];
  options?: string[];
  correctAnswer?: string;
  acceptedAnswers?: string[];
  explanation?: string;
  hint?: string;
}

export interface MultiStageItem {
  id: string;
  stageNumber: number;
  title: string;
  subtitle?: string;
  stageType: "VISUAL_LEARNING" | "INTERACTIVE_PRACTICE" | "CHALLENGE" | "ASSESSMENT";
  isGraded?: boolean;
  activity: LearningActivityDefinition;
}

export interface MultiStagePayload {
  stages: MultiStageItem[];
}

export type ActivityPayload =
  | MultipleChoicePayload
  | ShortAnswerPayload
  | FlashcardsPayload
  | MatchingPayload
  | OrderingPayload
  | ScenarioPayload
  | StepByStepPayload
  | ReflectionPayload
  | FillInTheBlankPayload
  | InteractiveMathPayload
  | CategorizationPayload
  | TrueFalsePayload
  | DiagramLabelingPayload
  | WordLanguagePayload
  | MultiStagePayload;

export interface LearningActivityDefinition {
  id: string;
  title: string;
  description?: string;
  subject?: string;
  topic?: string;
  gradeLevel?: string;
  ageRange?: { min?: number; max?: number };
  learningObjectives?: string[];
  instructions?: string;
  type: InteractiveActivityType;
  points?: number;
  scoring?: ActivityScoringConfig;
  difficulty?: ActivityDifficulty;
  completionCriteria?: ActivityCompletionCriteria;
  accessibility?: ActivityAccessibilityConfig;
  hints?: string[];
  intelligenceMeta?: ActivityIntelligenceMeta;
  payload: ActivityPayload;
}

export interface ActivityEvaluationResult {
  passed: boolean;
  scorePercent: number;
  earnedPoints: number;
  maxPoints: number;
  feedback: string;
  correctCount?: number;
  totalCount?: number;
  areasForPractice?: string[];
  itemResults?: Record<string, boolean>;
}

export interface SchemaValidationResult {
  valid: boolean;
  errors: string[];
}

function normalizeMathOrText(val: unknown): string {
  return String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function parseFractionNumeric(str: string): number | null {
  const cleaned = str.trim();
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/);
  if (match) {
    const num = Number(match[1]);
    const den = Number(match[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
  }
  const asNum = Number(cleaned);
  return Number.isFinite(asNum) && cleaned !== "" ? asNum : null;
}

function answersMatch(givenRaw: unknown, acceptedList: string[]): boolean {
  const given = normalizeMathOrText(givenRaw);
  if (!given) return false;
  const givenNumeric = parseFractionNumeric(given);

  return acceptedList.some((accRaw) => {
    const acc = normalizeMathOrText(accRaw);
    if (!acc) return false;
    if (given === acc) return true;
    if (givenNumeric !== null) {
      const accNumeric = parseFractionNumeric(acc);
      if (accNumeric !== null && Math.abs(givenNumeric - accNumeric) < 1e-6) {
        return true;
      }
    }
    return given.includes(acc);
  });
}

/**
 * Validates that a LearningActivityDefinition contains real structured interaction data
 * (not just a title, description, and instructions).
 */
export function validateInteractiveActivitySchema(
  activity: Partial<LearningActivityDefinition> | null | undefined
): SchemaValidationResult {
  const errors: string[] = [];
  if (!activity || typeof activity !== "object") {
    return { valid: false, errors: ["Activity definition must be an object."] };
  }
  if (!activity.id || typeof activity.id !== "string") {
    errors.push("Activity id is required.");
  }
  if (!activity.title || typeof activity.title !== "string" || activity.title.trim().length < 2) {
    errors.push("Activity title is required.");
  }
  if (!activity.type) {
    errors.push("Activity interaction type is required.");
  }
  const payload = activity.payload as any;
  if (!payload || typeof payload !== "object") {
    errors.push("Structured interaction payload is required.");
    return { valid: false, errors };
  }

  switch (activity.type) {
    case "MULTIPLE_CHOICE":
      if (!payload.question || !Array.isArray(payload.options) || payload.options.length < 2) {
        errors.push("MULTIPLE_CHOICE requires a question and at least 2 options.");
      }
      if (
        typeof payload.correctIndex !== "number" ||
        payload.correctIndex < 0 ||
        payload.correctIndex >= (payload.options?.length ?? 0)
      ) {
        errors.push("MULTIPLE_CHOICE requires a valid correctIndex.");
      }
      break;
    case "SHORT_ANSWER":
      if (!payload.question || !Array.isArray(payload.acceptedAnswers) || payload.acceptedAnswers.length === 0) {
        errors.push("SHORT_ANSWER requires a question and at least 1 acceptedAnswer.");
      }
      break;
    case "FLASHCARDS":
      if (!Array.isArray(payload.cards) || payload.cards.length === 0) {
        errors.push("FLASHCARDS requires at least 1 card.");
      }
      break;
    case "MATCHING":
      if (!Array.isArray(payload.pairs) || payload.pairs.length < 2) {
        errors.push("MATCHING requires at least 2 pairs.");
      }
      break;
    case "ORDERING":
      if (!Array.isArray(payload.items) || payload.items.length < 2) {
        errors.push("ORDERING requires at least 2 items.");
      }
      break;
    case "SCENARIO":
      if (!payload.scenario || !Array.isArray(payload.choices) || payload.choices.length < 2) {
        errors.push("SCENARIO requires scenario text and at least 2 choices.");
      }
      break;
    case "STEP_BY_STEP":
      if (!payload.problem || !Array.isArray(payload.steps) || payload.steps.length === 0) {
        errors.push("STEP_BY_STEP requires a problem and at least 1 step.");
      }
      break;
    case "REFLECTION":
      if (!payload.prompt) {
        errors.push("REFLECTION requires a prompt.");
      }
      break;
    case "FILL_IN_THE_BLANK": {
      const blanks = Array.isArray(payload.segments)
        ? payload.segments.filter((s: FillInTheBlankSegment) => s.type === "blank")
        : [];
      if (blanks.length === 0) {
        errors.push("FILL_IN_THE_BLANK requires at least 1 blank segment.");
      } else if (blanks.some((b: FillInTheBlankSegment) => !b.acceptedAnswers?.length)) {
        errors.push("Every blank in FILL_IN_THE_BLANK must define acceptedAnswers.");
      }
      break;
    }
    case "INTERACTIVE_MATH":
      if (!payload.prompt || !payload.visualConfig) {
        errors.push("INTERACTIVE_MATH requires prompt and visualConfig.");
      }
      if (
        !payload.acceptedAnswers?.length &&
        !payload.options?.length &&
        !payload.targetFraction
      ) {
        errors.push("INTERACTIVE_MATH requires acceptedAnswers, options, or targetFraction.");
      }
      break;
    case "CATEGORIZATION":
      if (
        !Array.isArray(payload.categories) ||
        payload.categories.length < 2 ||
        !Array.isArray(payload.items) ||
        payload.items.length < 2
      ) {
        errors.push("CATEGORIZATION requires at least 2 categories and 2 items.");
      }
      break;
    case "TRUE_FALSE":
      if (!Array.isArray(payload.statements) || payload.statements.length === 0) {
        errors.push("TRUE_FALSE requires at least 1 statement.");
      }
      break;
    case "DIAGRAM_LABELING":
      if (!Array.isArray(payload.hotspots) || payload.hotspots.length < 2) {
        errors.push("DIAGRAM_LABELING requires at least 2 hotspots.");
      }
      break;
    case "WORD_LANGUAGE":
      if (
        !payload.prompt ||
        (!payload.targetWord && !payload.acceptedAnswers?.length && !payload.correctAnswer)
      ) {
        errors.push("WORD_LANGUAGE requires prompt and targetWord, correctAnswer, or acceptedAnswers.");
      }
      break;
    case "MULTI_STAGE":
      if (!Array.isArray(payload.stages) || payload.stages.length < 1) {
        errors.push("MULTI_STAGE requires at least 1 stage.");
      } else {
        payload.stages.forEach((st: MultiStageItem, idx: number) => {
          const sub = validateInteractiveActivitySchema(st?.activity);
          if (!sub.valid) {
            errors.push(`Stage ${idx + 1}: ${sub.errors.join(" ")}`);
          }
        });
      }
      break;
    default:
      errors.push(`Unsupported interaction type: ${String(activity.type)}`);
  }

  return { valid: errors.length === 0, errors };
}

export function isPublishableInteractiveActivity(
  activity: Partial<LearningActivityDefinition> | null | undefined
): boolean {
  return validateInteractiveActivitySchema(activity).valid;
}

/**
 * Deterministic server/client-safe evaluator for all structured learning activity types.
 */
export function evaluateLearningActivity(
  activity: LearningActivityDefinition,
  response: any
): ActivityEvaluationResult {
  const maxPoints = activity.scoring?.maxPoints ?? activity.points ?? 10;
  const passingThreshold = activity.scoring?.passingScorePercent ?? 70;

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
        correctCount: passed ? 1 : 0,
        totalCount: 1,
        feedback: passed
          ? p.explanation || "Great job! That is correct."
          : p.hint || p.explanation || "Not quite—review the concept and try again.",
        areasForPractice: passed ? [] : [activity.topic || activity.title],
      };
    }

    case "SHORT_ANSWER": {
      const p = activity.payload as ShortAnswerPayload;
      const passed = answersMatch(response?.text, p.acceptedAnswers || []);
      return {
        passed,
        scorePercent: passed ? 100 : 0,
        earnedPoints: passed ? maxPoints : 0,
        maxPoints,
        correctCount: passed ? 1 : 0,
        totalCount: 1,
        feedback: passed
          ? p.explanation || "Well reasoned! Your answer matches the key concept."
          : p.hint || "Try focusing on the core term or principle from the lesson.",
        areasForPractice: passed ? [] : [activity.topic || activity.title],
      };
    }

    case "FLASHCARDS": {
      const p = activity.payload as FlashcardsPayload;
      const total = p.cards.length || 1;
      const masteredIds: string[] = Array.isArray(response?.masteredIds) ? response.masteredIds : [];
      const scorePercent = Math.round((Math.min(total, masteredIds.length) / total) * 100);
      const passed = scorePercent >= passingThreshold;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        correctCount: Math.min(total, masteredIds.length),
        totalCount: total,
        feedback: passed
          ? `Awesome! You reviewed and mastered ${masteredIds.length} of ${total} cards.`
          : `You marked ${masteredIds.length} of ${total} cards as mastered. Flip the remaining cards to build retention.`,
        areasForPractice: passed ? [] : [activity.topic || activity.title],
      };
    }

    case "MATCHING": {
      const p = activity.payload as MatchingPayload;
      const mappings: Record<string, string> = response?.mappings || {};
      const total = p.pairs.length || 1;
      let correct = 0;
      const itemResults: Record<string, boolean> = {};
      for (const pair of p.pairs) {
        const ok = mappings[pair.id] === pair.right;
        itemResults[pair.id] = ok;
        if (ok) correct++;
      }
      const scorePercent = Math.round((correct / total) * 100);
      const passed = scorePercent >= passingThreshold;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        correctCount: correct,
        totalCount: total,
        itemResults,
        feedback: passed
          ? `Matched ${correct} of ${total} pairs accurately!`
          : `You matched ${correct} of ${total} pairs. Check the highlighted items and adjust your remaining matches.`,
        areasForPractice: passed ? [] : [activity.topic || activity.title],
      };
    }

    case "ORDERING": {
      const p = activity.payload as OrderingPayload;
      const orderedIds: string[] = Array.isArray(response?.orderedIds) ? response.orderedIds : [];
      const total = p.items.length || 1;
      let inPlace = 0;
      const itemResults: Record<string, boolean> = {};
      p.items.forEach((item, idx) => {
        const ok = orderedIds[idx] === item.id;
        itemResults[item.id] = ok;
        if (ok) inPlace++;
      });
      const scorePercent = Math.round((inPlace / total) * 100);
      const passed = scorePercent === 100;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        correctCount: inPlace,
        totalCount: total,
        itemResults,
        feedback: passed
          ? "Perfect sequence! Every step is in the right order."
          : `${inPlace} of ${total} steps are in the right position. Think about what comes first.`,
        areasForPractice: passed ? [] : [activity.topic || activity.title],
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
          correctCount: 0,
          totalCount: 1,
          feedback: "Select an option to see how your decision plays out.",
        };
      }
      return {
        passed: choice.isOptimal,
        scorePercent: choice.isOptimal ? 100 : 40,
        earnedPoints: choice.isOptimal ? maxPoints : Math.round(maxPoints * 0.4),
        maxPoints,
        correctCount: choice.isOptimal ? 1 : 0,
        totalCount: 1,
        feedback: choice.consequence ? `${choice.feedback} ${choice.consequence}` : choice.feedback,
        areasForPractice: choice.isOptimal ? [] : [activity.topic || activity.title],
      };
    }

    case "STEP_BY_STEP": {
      const p = activity.payload as StepByStepPayload;
      const answers: Record<string, string> = response?.steps || {};
      const total = p.steps.length || 1;
      let correct = 0;
      const itemResults: Record<string, boolean> = {};
      for (const step of p.steps) {
        const ok = answersMatch(answers[step.id], [step.expectedAnswer]);
        itemResults[step.id] = ok;
        if (ok) correct++;
      }
      const scorePercent = Math.round((correct / total) * 100);
      const passed = scorePercent >= passingThreshold;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        correctCount: correct,
        totalCount: total,
        itemResults,
        feedback: passed
          ? `Solved ${correct} of ${total} steps cleanly!`
          : `Completed ${correct} of ${total} steps. Use the hints on any step you're unsure about.`,
        areasForPractice: passed ? [] : [activity.topic || activity.title],
      };
    }

    case "REFLECTION": {
      const p = activity.payload as ReflectionPayload;
      const text = String(response?.text || "").trim();
      const minLen = p.minLength ?? 20;
      const passed = text.length >= minLen;
      return {
        passed,
        scorePercent: passed ? 100 : Math.min(99, Math.round((text.length / minLen) * 100)),
        earnedPoints: passed ? maxPoints : 0,
        maxPoints,
        correctCount: passed ? 1 : 0,
        totalCount: 1,
        feedback: passed
          ? "Thoughtful reflection saved! Writing out what you learned strengthens long-term retention."
          : `Write at least ${minLen} characters to capture your reflection.`,
      };
    }

    case "FILL_IN_THE_BLANK": {
      const p = activity.payload as FillInTheBlankPayload;
      const blanks = p.segments.filter((s) => s.type === "blank" && s.blankId);
      const total = blanks.length || 1;
      const givenMap: Record<string, string> = response?.blanks || {};
      let correct = 0;
      const itemResults: Record<string, boolean> = {};
      for (const b of blanks) {
        const id = b.blankId!;
        const ok = answersMatch(givenMap[id], b.acceptedAnswers || []);
        itemResults[id] = ok;
        if (ok) correct++;
      }
      const scorePercent = Math.round((correct / total) * 100);
      const passed = scorePercent >= passingThreshold;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        correctCount: correct,
        totalCount: total,
        itemResults,
        feedback: passed
          ? p.explanation || `Great work! You filled in ${correct} of ${total} blanks correctly.`
          : p.hint || `You got ${correct} of ${total} blanks right. Check the highlighted blanks and try again.`,
        areasForPractice: passed ? [] : [activity.topic || activity.title],
      };
    }

    case "INTERACTIVE_MATH": {
      const p = activity.payload as InteractiveMathPayload;
      let passed = false;
      if (p.answerType === "visual_shade" && p.targetFraction) {
        const shaded = Number(response?.shadedNumerator ?? 0);
        const den = Number(response?.denominator ?? p.targetFraction.denominator);
        if (den > 0) {
          passed =
            Math.abs(shaded / den - p.targetFraction.numerator / p.targetFraction.denominator) < 1e-6;
        }
      } else if (p.answerType === "multiple_choice" && Array.isArray(p.options) && p.acceptedAnswers?.length) {
        const chosen =
          typeof response?.selectedIndex === "number"
            ? p.options[response.selectedIndex]
            : response?.answer;
        passed = answersMatch(chosen, p.acceptedAnswers);
      } else {
        passed = answersMatch(response?.answer ?? response?.text, p.acceptedAnswers || []);
      }

      return {
        passed,
        scorePercent: passed ? 100 : 0,
        earnedPoints: passed ? maxPoints : 0,
        maxPoints,
        correctCount: passed ? 1 : 0,
        totalCount: 1,
        feedback: passed
          ? p.explanation || "Spot on! Your mathematical reasoning is accurate."
          : p.hint || p.explanation || "Not quite yet—use the visual model to check your value and retry.",
        areasForPractice: passed ? [] : [activity.topic || activity.title],
      };
    }

    case "CATEGORIZATION": {
      const p = activity.payload as CategorizationPayload;
      const assignments: Record<string, string> = response?.assignments || {};
      const total = p.items.length || 1;
      let correct = 0;
      const itemResults: Record<string, boolean> = {};
      for (const item of p.items) {
        const ok = assignments[item.id] === item.categoryId;
        itemResults[item.id] = ok;
        if (ok) correct++;
      }
      const scorePercent = Math.round((correct / total) * 100);
      const passed = scorePercent >= passingThreshold;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        correctCount: correct,
        totalCount: total,
        itemResults,
        feedback: passed
          ? p.explanation || `Nicely sorted! ${correct} of ${total} items are in the right category.`
          : `${correct} of ${total} items are correctly categorized. Review the properties of each group and try again.`,
        areasForPractice: passed ? [] : [activity.topic || activity.title],
      };
    }

    case "TRUE_FALSE": {
      const p = activity.payload as TrueFalsePayload;
      const answers: Record<string, boolean> = response?.answers || {};
      const total = p.statements.length || 1;
      let correct = 0;
      const itemResults: Record<string, boolean> = {};
      for (const st of p.statements) {
        const ok = answers[st.id] === st.isTrue;
        itemResults[st.id] = ok;
        if (ok) correct++;
      }
      const scorePercent = Math.round((correct / total) * 100);
      const passed = scorePercent >= passingThreshold;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        correctCount: correct,
        totalCount: total,
        itemResults,
        feedback: passed
          ? `Great reasoning! You answered ${correct} of ${total} statements correctly.`
          : `You got ${correct} of ${total} right. Read the explanations for each statement to sharpen your understanding.`,
        areasForPractice: passed ? [] : [activity.topic || activity.title],
      };
    }

    case "DIAGRAM_LABELING": {
      const p = activity.payload as DiagramLabelingPayload;
      const labels: Record<string, string> = response?.labels || {};
      const total = p.hotspots.length || 1;
      let correct = 0;
      const itemResults: Record<string, boolean> = {};
      for (const hs of p.hotspots) {
        const ok = normalizeMathOrText(labels[hs.id]) === normalizeMathOrText(hs.label);
        itemResults[hs.id] = ok;
        if (ok) correct++;
      }
      const scorePercent = Math.round((correct / total) * 100);
      const passed = scorePercent >= passingThreshold;
      return {
        passed,
        scorePercent,
        earnedPoints: Math.round((scorePercent / 100) * maxPoints),
        maxPoints,
        correctCount: correct,
        totalCount: total,
        itemResults,
        feedback: passed
          ? `Well labeled! You identified ${correct} of ${total} diagram parts.`
          : `You identified ${correct} of ${total} parts. Tap each marker to inspect its description and try again.`,
        areasForPractice: passed ? [] : [activity.topic || activity.title],
      };
    }

    case "WORD_LANGUAGE": {
      const p = activity.payload as WordLanguagePayload;
      const given = response?.word ?? response?.answer ?? response?.text ?? "";
      const accepted = [
        ...(p.acceptedAnswers || []),
        ...(p.targetWord ? [p.targetWord] : []),
        ...(p.correctAnswer ? [p.correctAnswer] : []),
      ];
      const passed = answersMatch(given, accepted);
      return {
        passed,
        scorePercent: passed ? 100 : 0,
        earnedPoints: passed ? maxPoints : 0,
        maxPoints,
        correctCount: passed ? 1 : 0,
        totalCount: 1,
        feedback: passed
          ? p.explanation || "Excellent language work! Your answer is correct."
          : p.hint || p.explanation || "Check the spelling or grammar clue and try again.",
        areasForPractice: passed ? [] : [activity.topic || activity.title],
      };
    }

    case "MULTI_STAGE": {
      const p = activity.payload as MultiStagePayload;
      const stageResponses: Record<string, any> = response?.stages || {};
      let totalEarned = 0;
      let totalMax = 0;
      let correctStages = 0;
      const areasForPractice: string[] = [];
      const itemResults: Record<string, boolean> = {};

      for (const stage of p.stages) {
        const stageRes = stageResponses[stage.id];
        if (stage.isGraded === false || stage.stageType === "VISUAL_LEARNING") {
          const explored = Boolean(stageRes?.explored ?? stageRes?.completed ?? true);
          itemResults[stage.id] = explored;
          if (explored) correctStages++;
          continue;
        }
        const evalSub = evaluateLearningActivity(stage.activity, stageRes);
        totalEarned += evalSub.earnedPoints;
        totalMax += evalSub.maxPoints;
        itemResults[stage.id] = evalSub.passed;
        if (evalSub.passed) {
          correctStages++;
        } else {
          areasForPractice.push(stage.title);
        }
      }

      const gradedStagesCount = p.stages.filter(
        (s) => s.isGraded !== false && s.stageType !== "VISUAL_LEARNING"
      ).length;
      const scorePercent =
        totalMax > 0
          ? Math.round((totalEarned / totalMax) * 100)
          : Math.round((correctStages / Math.max(1, p.stages.length)) * 100);
      const passed = scorePercent >= passingThreshold;

      return {
        passed,
        scorePercent,
        earnedPoints: totalMax > 0 ? Math.round((scorePercent / 100) * maxPoints) : maxPoints,
        maxPoints,
        correctCount: correctStages,
        totalCount: gradedStagesCount || p.stages.length,
        itemResults,
        areasForPractice,
        feedback: passed
          ? `Outstanding! You completed all stages with ${scorePercent}% mastery.`
          : `You scored ${scorePercent}%. Review ${areasForPractice.join(", ") || "the practice stages"} to boost your mastery.`,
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
 * Safely adapts any legacy Prisma Activity record (or raw AI JSON) into a structured,
 * interactive LearningActivityDefinition without discarding existing educational content.
 */
export function adaptLegacyActivityToUniversal(record: {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  points?: number | null;
  ageGroup?: string | null;
  activityType?: { slug?: string; name?: string } | null;
  content?: any;
}): LearningActivityDefinition {
  const c = (record.content && typeof record.content === "object" ? record.content : {}) as any;
  const slug = record.activityType?.slug || c.categorySlug || "";
  const titleLower = (record.title || "").toLowerCase();

  // Already a valid structured LearningActivityDefinition stored inside content.interactiveDefinition
  if (c.interactiveDefinition && isPublishableInteractiveActivity(c.interactiveDefinition)) {
    return {
      ...c.interactiveDefinition,
      id: record.id,
      title: record.title || c.interactiveDefinition.title,
      description: record.description ?? c.interactiveDefinition.description,
      instructions: record.instructions ?? c.interactiveDefinition.instructions,
    };
  }

  // Already has direct type + payload at root of content
  if (c.type && c.payload && isPublishableInteractiveActivity({ id: record.id, title: record.title, type: c.type, payload: c.payload })) {
    return {
      id: record.id,
      title: record.title,
      description: record.description || undefined,
      instructions: record.instructions || undefined,
      topic: c.topic || record.title,
      subject: c.subject,
      gradeLevel: c.gradeLevel || record.ageGroup || undefined,
      points: record.points ?? c.points ?? 15,
      type: c.type,
      payload: c.payload,
      learningObjectives: Array.isArray(c.learningObjectives) ? c.learningObjectives : undefined,
      intelligenceMeta: {
        concept: c.topic || record.title,
        selectedPatternReason: "Loaded from structured activity content",
        generatedBy: "LEGACY_ADAPTER",
      },
    };
  }

  // Legacy puzzle-play / matching pairs
  if (Array.isArray(c.pairs) && c.pairs.length >= 2) {
    return {
      id: record.id,
      title: record.title,
      description: record.description || undefined,
      instructions: record.instructions || "Match each item on the left to its partner on the right.",
      topic: record.title,
      points: record.points ?? 15,
      type: "MATCHING",
      intelligenceMeta: {
        concept: record.title,
        selectedPatternReason: "Adapted from legacy matching pairs",
        generatedBy: "LEGACY_ADAPTER",
      },
      payload: {
        instruction: record.instructions || "Tap or drag to match each pair.",
        pairs: c.pairs.map((p: any, i: number) => ({
          id: String(p.id || `pair-${i}`),
          left: String(p.word || p.question || p.left || `Item ${i + 1}`),
          right: String(p.image || p.answer || p.right || `Match ${i + 1}`),
          hint: p.hint,
        })),
      },
    };
  }

  // Legacy make-friends / scenario options
  if (c.scenario && Array.isArray(c.options) && c.options.length >= 2) {
    return {
      id: record.id,
      title: record.title,
      description: record.description || undefined,
      instructions: record.instructions || "Read the scenario and choose the best response.",
      topic: record.title,
      points: record.points ?? 15,
      type: "SCENARIO",
      intelligenceMeta: {
        concept: record.title,
        selectedPatternReason: "Adapted from legacy scenario activity",
        generatedBy: "LEGACY_ADAPTER",
      },
      payload: {
        scenario: String(c.scenario),
        question: c.title || "What is the best choice in this situation?",
        choices: c.options.map((o: any, i: number) => ({
          id: String(o.id || `opt-${i}`),
          label: String(o.text || o.label || o),
          isOptimal: Boolean(o.isPositive ?? o.isOptimal ?? i === 0),
          feedback: String(o.feedback || "Great reflection on your choice!"),
        })),
        reflectionPrompt: c.reflection,
      },
    };
  }

  // Legacy story-time with comprehension questions
  if (Array.isArray(c.comprehensionQuestions) && c.comprehensionQuestions.length > 0) {
    const q = c.comprehensionQuestions[0];
    return {
      id: record.id,
      title: record.title,
      description: record.description || undefined,
      instructions: record.instructions || "Answer the comprehension check based on the story.",
      topic: record.title,
      points: record.points ?? 15,
      type: "MULTIPLE_CHOICE",
      intelligenceMeta: {
        concept: record.title,
        selectedPatternReason: "Adapted from story comprehension question",
        generatedBy: "LEGACY_ADAPTER",
      },
      payload: {
        question: String(q.question || `What did we learn in "${record.title}"?`),
        options: Array.isArray(q.options) ? q.options : ["Option A", "Option B"],
        correctIndex: typeof q.answer === "number" ? q.answer : 0,
        explanation: "Great job reading carefully and understanding the story!",
      },
    };
  }

  // Fraction-related legacy description-only record -> upgrade automatically to interactive fractions!
  if (titleLower.includes("fraction") || (record.description || "").toLowerCase().includes("equivalent fraction")) {
    return buildMasteringFractionsActivity(record.id, record.title, record.description || undefined);
  }

  // Generic fallback for any legacy description-only record (e.g. drawing/sing-along/text)
  const promptText =
    record.instructions ||
    record.description ||
    `Reflect on "${record.title}" and summarize the key idea you practiced.`;
  return {
    id: record.id,
    title: record.title,
    description: record.description || undefined,
    instructions: record.instructions || undefined,
    topic: record.title,
    points: record.points ?? 10,
    type: slug === "story-time" ? "REFLECTION" : "REFLECTION",
    intelligenceMeta: {
      concept: record.title,
      selectedPatternReason: "Adapted from legacy unstructured activity",
      generatedBy: "LEGACY_ADAPTER",
    },
    payload: {
      prompt: promptText,
      guidingQuestions: Array.isArray(c.prompts) ? c.prompts.slice(0, 3) : undefined,
      minLength: 15,
    },
  };
}

/**
 * Canonical multi-stage "Mastering Fractions and Equivalent Parts" experience.
 */
export function buildMasteringFractionsActivity(
  id = "mastering-fractions-equivalent-parts",
  title = "Mastering Fractions and Equivalent Parts",
  description = "A fraction represents a part of a whole number, and equivalent fractions are different fractions that name the exact same amount or value. Explore visual models, match equivalent fractions, and solve interactive challenges to earn points!"
): LearningActivityDefinition {
  return {
    id,
    title,
    description,
    subject: "Mathematics",
    topic: "Equivalent Fractions",
    gradeLevel: "Grade 4 - Grade 6",
    learningObjectives: [
      "Understand that a fraction represents equal parts of a whole",
      "Recognize visually why 1/2, 2/4, and 3/6 represent the exact same amount",
      "Match equivalent fractions accurately",
      "Identify and construct equivalent fractions by scaling numerator and denominator",
    ],
    instructions:
      "Complete all 3 interactive stages: explore the visual fraction models, match equivalent fractions, and solve the fraction challenge.",
    type: "MULTI_STAGE",
    points: 40,
    scoring: {
      maxPoints: 40,
      passingScorePercent: 70,
      allowRetry: true,
      maxAttempts: 5,
    },
    difficulty: "INTERMEDIATE",
    completionCriteria: {
      minScorePercent: 70,
      requireAllStages: true,
    },
    accessibility: {
      readAloud: true,
      keyboardNavigable: true,
      highContrastSupported: true,
      hintsEnabled: true,
    },
    intelligenceMeta: {
      concept: "Equivalent Fractions",
      selectedPatternReason:
        "Visual fraction models build conceptual intuition before symbolic matching and problem-solving.",
      generatedBy: "INTELLIGENCE_LAYER",
    },
    payload: {
      stages: [
        {
          id: "stage-1-visual",
          stageNumber: 1,
          title: "Stage 1: Visual Fraction Explorer",
          subtitle: "See why 1/2, 2/4, and 3/6 cover the exact same amount of a whole",
          stageType: "VISUAL_LEARNING",
          isGraded: false,
          activity: {
            id: `${id}-stage-1`,
            title: "Visualizing Equivalent Fractions",
            topic: "Equivalent Fractions",
            type: "INTERACTIVE_MATH",
            points: 10,
            payload: {
              mode: "FRACTION_VISUAL",
              prompt:
                "Compare 1/2, 2/4, and 3/6 below. Then tap the segments in the interactive shape to shade an equivalent fraction for 1/2!",
              question: "Shade 2 out of 4 equal parts (2/4) to match 1/2:",
              visualConfig: {
                shapes: [
                  { id: "vis-1-2", label: "1/2 (1 of 2 parts)", numerator: 1, denominator: 2, shape: "bar", interactive: false },
                  { id: "vis-2-4", label: "2/4 (2 of 4 parts)", numerator: 2, denominator: 4, shape: "bar", interactive: true },
                  { id: "vis-3-6", label: "3/6 (3 of 6 parts)", numerator: 3, denominator: 6, shape: "circle", interactive: false },
                ],
              },
              answerType: "visual_shade",
              targetFraction: { numerator: 1, denominator: 2 },
              acceptedAnswers: ["2/4", "1/2", "3/6"],
              explanation:
                "Even though the whole is cut into more pieces (2, 4, or 6), the shaded portion is always exactly half of the whole!",
              hint: "Click 2 of the 4 parts in the 2/4 bar so half of the bar is shaded.",
            },
          },
        },
        {
          id: "stage-2-matching",
          stageNumber: 2,
          title: "Stage 2: Equivalent Fractions Match",
          subtitle: "Drag or tap to match each fraction on the left with its equivalent on the right",
          stageType: "INTERACTIVE_PRACTICE",
          isGraded: true,
          activity: {
            id: `${id}-stage-2`,
            title: "Match Equivalent Fractions",
            topic: "Equivalent Fractions",
            type: "MATCHING",
            points: 15,
            payload: {
              instruction: "Match each fraction to its equivalent fraction.",
              pairs: [
                {
                  id: "f1",
                  left: "1/2",
                  right: "3/6",
                  hint: "Multiply top and bottom of 1/2 by 3",
                  leftVisual: { numerator: 1, denominator: 2, shape: "bar" },
                  rightVisual: { numerator: 3, denominator: 6, shape: "bar" },
                },
                {
                  id: "f2",
                  left: "2/3",
                  right: "4/6",
                  hint: "Multiply top and bottom of 2/3 by 2",
                  leftVisual: { numerator: 2, denominator: 3, shape: "bar" },
                  rightVisual: { numerator: 4, denominator: 6, shape: "bar" },
                },
                {
                  id: "f3",
                  left: "3/4",
                  right: "6/8",
                  hint: "Multiply top and bottom of 3/4 by 2",
                  leftVisual: { numerator: 3, denominator: 4, shape: "bar" },
                  rightVisual: { numerator: 6, denominator: 8, shape: "bar" },
                },
                {
                  id: "f4",
                  left: "1/4",
                  right: "2/8",
                  hint: "Multiply top and bottom of 1/4 by 2",
                  leftVisual: { numerator: 1, denominator: 4, shape: "bar" },
                  rightVisual: { numerator: 2, denominator: 8, shape: "bar" },
                },
              ],
            },
          },
        },
        {
          id: "stage-3-challenge",
          stageNumber: 3,
          title: "Stage 3: Equivalent Fraction Challenge",
          subtitle: "Select the fraction that names the exact same amount",
          stageType: "CHALLENGE",
          isGraded: true,
          activity: {
            id: `${id}-stage-3`,
            title: "Which fraction is equivalent to 1/2?",
            topic: "Equivalent Fractions",
            type: "MULTIPLE_CHOICE",
            points: 15,
            payload: {
              question: "Which fraction is equivalent to 1/2?",
              options: ["2/3", "3/6", "4/5", "3/8"],
              correctIndex: 1,
              visualFraction: { numerator: 1, denominator: 2, shape: "circle" },
              explanation:
                "3/6 is equivalent to 1/2 because 3 is half of 6 (1 × 3 = 3 and 2 × 3 = 6).",
              hint: "Look for the fraction where the numerator (top) is exactly half of the denominator (bottom).",
            },
          },
        },
      ],
    },
  };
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
  const titleLower = (lesson.title || "").toLowerCase();
  const objText = (lesson.objectives || []).join(" ").toLowerCase();

  if (titleLower.includes("fraction") || objText.includes("fraction")) {
    return [
      buildMasteringFractionsActivity(`${lesson.id}-fractions`, lesson.title, lesson.description || undefined),
      {
        id: `${lesson.id}-reflection`,
        title: "Quick Reflection & Takeaway",
        type: "REFLECTION",
        topic: lesson.title,
        points: 10,
        payload: {
          prompt: `In 1–2 sentences, explain why two fractions like 1/2 and 2/4 are equivalent.`,
          guidingQuestions: (lesson.objectives || []).slice(0, 2),
          minLength: 20,
        },
      },
    ];
  }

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
      payload: { mode: "both", cards },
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
