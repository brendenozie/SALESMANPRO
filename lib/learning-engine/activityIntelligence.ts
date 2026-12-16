import { centralAIService } from "@/lib/ai/aiService";
import { AICapability, AIExecutionContext } from "@/lib/ai/types";
import {
  ActivityDifficulty,
  buildMasteringFractionsActivity,
  InteractiveActivityType,
  LearningActivityDefinition,
  validateInteractiveActivitySchema,
} from "./activityEngine";

export interface ActivityGenerationRequest {
  title?: string;
  subject?: string;
  topic: string;
  gradeLevel?: string;
  learningObjectives?: string[];
  description?: string;
  preferredType?: InteractiveActivityType;
  difficulty?: ActivityDifficulty;
  language?: string;
}

export interface InteractionSelection {
  recommendedType: InteractiveActivityType;
  concept: string;
  reason: string;
}

/**
 * Activity Intelligence Layer:
 * Inspects the learning objective, subject, and topic to select the most
 * pedagogically effective interaction pattern instead of guessing randomly.
 */
export function selectInteractionPatternForObjective(
  input: ActivityGenerationRequest
): InteractionSelection {
  if (input.preferredType) {
    return {
      recommendedType: input.preferredType,
      concept: input.topic || input.title || "Core Concept",
      reason: `Explicitly requested ${input.preferredType} interaction pattern.`,
    };
  }

  const corpus = [
    input.title || "",
    input.subject || "",
    input.topic || "",
    input.description || "",
    ...(input.learningObjectives || []),
  ]
    .join(" ")
    .toLowerCase();

  if (corpus.includes("fraction") || corpus.includes("equivalent part")) {
    return {
      recommendedType: "MULTI_STAGE",
      concept: "Equivalent Fractions & Parts of a Whole",
      reason:
        "Fractions require visual part-whole models, equivalence matching, and conceptual checks in sequence.",
    };
  }

  if (
    /\b(order|sequenc|chronolog|timeline|steps to|steps of|life cycle|process|first.*then|arrange)\b/.test(
      corpus
    )
  ) {
    return {
      recommendedType: "ORDERING",
      concept: input.topic || "Sequencing & Process Order",
      reason:
        "Procedural and chronological objectives require learners to arrange steps or events in valid order.",
    };
  }

  if (
    /\b(diagram|label|anatomy|parts of|cell|plant|water cycle|solar system|organ|map)\b/.test(
      corpus
    )
  ) {
    return {
      recommendedType: "DIAGRAM_LABELING",
      concept: input.topic || "Visual Structure & Labeling",
      reason:
        "Spatial and structural concepts are best learned by identifying and labeling regions directly on a diagram.",
    };
  }

  if (
    /\b(categoriz|classif|group|sort|living vs|solid.*liquid|vertebrate|noun.*verb|odd.*even)\b/.test(
      corpus
    )
  ) {
    return {
      recommendedType: "CATEGORIZATION",
      concept: input.topic || "Classification & Grouping",
      reason:
        "Classification objectives are reinforced when learners actively sort items into distinct categories.",
    };
  }

  if (
    /\b(number line|geometry|perimeter|area|angle|measure|arithmetic|add|subtract|multiply|divide|equation|math)\b/.test(
      corpus
    )
  ) {
    return {
      recommendedType: "INTERACTIVE_MATH",
      concept: input.topic || "Mathematical Reasoning",
      reason:
        "Quantitative and geometric concepts benefit from manipulatable visual math models and immediate answer checking.",
    };
  }

  if (
    /\b(spell|phonics|vocabulary|grammar|word|sentence|verb|noun|adjective|synonym|antonym)\b/.test(
      corpus
    )
  ) {
    return {
      recommendedType: "WORD_LANGUAGE",
      concept: input.topic || "Language & Literacy",
      reason:
        "Language acquisition is strengthened through active word construction, spelling tiles, and grammar identification.",
    };
  }

  if (/\b(fill in|blank|complete the|missing)\b/.test(corpus)) {
    return {
      recommendedType: "FILL_IN_THE_BLANK",
      concept: input.topic || "Recall & Completion",
      reason:
        "Cloze / fill-in-the-blank tasks test active recall in context rather than passive recognition.",
    };
  }

  if (/\b(true or false|fact or myth|true\/false|verify)\b/.test(corpus)) {
    return {
      recommendedType: "TRUE_FALSE",
      concept: input.topic || "Fact Verification",
      reason:
        "True/False statements with immediate explanations rapidly surface and correct misconceptions.",
    };
  }

  if (
    /\b(scenario|decision|ethic|sharing|kindness|conflict|safety|dilemma|choose|what should)\b/.test(
      corpus
    )
  ) {
    return {
      recommendedType: "SCENARIO",
      concept: input.topic || "Decision Making & Applied Judgment",
      reason:
        "Applied social, ethical, and real-world judgment is best practiced through branching scenarios and consequences.",
    };
  }

  if (/\b(match|pair|connect|associate|definition)\b/.test(corpus)) {
    return {
      recommendedType: "MATCHING",
      concept: input.topic || "Concept Pairing",
      reason:
        "Associative learning objectives are best practiced by pairing concepts with their definitions or examples.",
    };
  }

  if (/\b(flashcard|memorize|recall|terms|review)\b/.test(corpus)) {
    return {
      recommendedType: "FLASHCARDS",
      concept: input.topic || "Active Recall",
      reason:
        "Spaced-repetition flashcards build durable memory for key terms and definitions.",
    };
  }

  return {
    recommendedType: "MULTIPLE_CHOICE",
    concept: input.topic || "Conceptual Understanding",
    reason:
      "Multiple-choice checks with targeted explanations verify comprehension and address misconceptions.",
  };
}

/**
 * Deterministic fallback generator that produces a 100% valid, interactive
 * LearningActivityDefinition for any interaction type without external AI calls.
 */
export function buildDeterministicActivityFromObjective(
  input: ActivityGenerationRequest,
  id = `act-${Date.now()}`
): LearningActivityDefinition {
  const selection = selectInteractionPatternForObjective(input);
  const type = selection.recommendedType;
  const title = input.title || `${input.topic} — Interactive Practice`;
  const subject = input.subject || "General Studies";
  const gradeLevel = input.gradeLevel || "Grade 5";
  const objectives =
    input.learningObjectives && input.learningObjectives.length > 0
      ? input.learningObjectives
      : [`Understand and apply key concepts in ${input.topic}`];

  const base = {
    id,
    title,
    description:
      input.description ||
      `Interactive ${type.toLowerCase().replace(/_/g, " ")} activity focused on ${input.topic}.`,
    subject,
    topic: input.topic,
    gradeLevel,
    learningObjectives: objectives,
    difficulty: input.difficulty || "INTERMEDIATE",
    points: 20,
    scoring: {
      maxPoints: 20,
      passingScorePercent: 70,
      allowRetry: true,
      maxAttempts: 5,
    },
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
      concept: selection.concept,
      selectedPatternReason: selection.reason,
      generatedBy: "INTELLIGENCE_LAYER" as const,
    },
  };

  if (type === "MULTI_STAGE" && /fraction|equivalent/i.test(`${title} ${input.topic}`)) {
    return buildMasteringFractionsActivity(id, title, base.description);
  }

  switch (type) {
    case "MATCHING":
      return {
        ...base,
        type: "MATCHING",
        instructions: "Match each item on the left with its correct partner on the right.",
        payload: {
          instruction: `Match each ${input.topic} concept with its definition or equivalent.`,
          pairs: [
            { id: "p1", left: `${input.topic} — Core Principle`, right: "Foundational rule or relationship" },
            { id: "p2", left: `${input.topic} — Key Example`, right: "Practical real-world instance" },
            { id: "p3", left: `${input.topic} — Unit / Measure`, right: "Standard way to quantify it" },
          ],
        },
      };

    case "FILL_IN_THE_BLANK":
      return {
        ...base,
        type: "FILL_IN_THE_BLANK",
        instructions: "Fill in each blank with the accurate word, number, or expression.",
        payload: {
          prompt: `Complete the statement about ${input.topic}:`,
          segments: [
            { type: "text", value: `In ${input.topic}, a ` },
            {
              type: "blank",
              blankId: "b1",
              acceptedAnswers: ["fraction", "ratio", "concept", "value"],
              inputType: "text",
              placeholder: "key term",
              hint: "Think about the main subject of this lesson.",
            },
            { type: "text", value: " represents a structured relationship between parts and a whole." },
          ],
          explanation: `Understanding the core terminology in ${input.topic} helps you apply it accurately.`,
        },
      };

    case "ORDERING":
      return {
        ...base,
        type: "ORDERING",
        instructions: "Drag or move the steps into the correct logical sequence.",
        payload: {
          instruction: `Arrange the steps for ${input.topic} from first to last.`,
          items: [
            { id: "step-1", label: `1. Identify the goal and given information in ${input.topic}` },
            { id: "step-2", label: "2. Apply the core method or rule carefully" },
            { id: "step-3", label: "3. Verify the result against the learning objective" },
          ],
        },
      };

    case "INTERACTIVE_MATH":
      return {
        ...base,
        type: "INTERACTIVE_MATH",
        instructions: "Use the visual math model to solve the problem.",
        payload: {
          mode: "NUMBER_LINE",
          prompt: `Explore ${input.topic} on the number line and enter the target value.`,
          question: "What value is halfway between 0 and 1 on the number line?",
          visualConfig: {
            numberLine: {
              min: 0,
              max: 1,
              step: 0.25,
              targetValue: 0.5,
              markers: [
                { value: 0, label: "0" },
                { value: 0.5, label: "?" },
                { value: 1, label: "1" },
              ],
            },
          },
          answerType: "fraction",
          acceptedAnswers: ["1/2", "0.5", "2/4"],
          explanation: "Halfway between 0 and 1 is 1/2 (or 0.5).",
          hint: "Count the equal intervals between 0 and 1.",
        },
      };

    case "CATEGORIZATION":
      return {
        ...base,
        type: "CATEGORIZATION",
        instructions: "Sort each item into the category where it belongs.",
        payload: {
          instruction: `Classify these items related to ${input.topic}.`,
          categories: [
            { id: "cat-a", label: "Proper Fractions (< 1)" },
            { id: "cat-b", label: "Whole or Improper (>= 1)" },
          ],
          items: [
            { id: "i1", label: "1/2", categoryId: "cat-a" },
            { id: "i2", label: "3/4", categoryId: "cat-a" },
            { id: "i3", label: "4/4", categoryId: "cat-b" },
            { id: "i4", label: "5/3", categoryId: "cat-b" },
          ],
          explanation: "Proper fractions have a numerator smaller than the denominator.",
        },
      };

    case "TRUE_FALSE":
      return {
        ...base,
        type: "TRUE_FALSE",
        instructions: "Decide whether each statement is True or False.",
        payload: {
          statements: [
            {
              id: "tf-1",
              statement: `In ${input.topic}, understanding the underlying principle helps solve new problems.`,
              isTrue: true,
              explanation: "Conceptual understanding transfers across different problem formats.",
            },
            {
              id: "tf-2",
              statement: "Memorizing answers without checking why they work guarantees mastery.",
              isTrue: false,
              explanation: "True mastery requires reasoning and verifying your steps.",
            },
          ],
        },
      };

    case "DIAGRAM_LABELING":
      return {
        ...base,
        type: "DIAGRAM_LABELING",
        instructions: "Click each marker on the diagram and assign the correct label.",
        payload: {
          title: `${input.topic} — Interactive Diagram`,
          instruction: "Tap a numbered point on the diagram and choose its matching label.",
          diagramType: "plant",
          hotspots: [
            { id: "h1", x: 50, y: 18, label: "Flower", description: "Produces seeds for reproduction" },
            { id: "h2", x: 35, y: 48, label: "Leaf", description: "Captures sunlight for photosynthesis" },
            { id: "h3", x: 50, y: 60, label: "Stem", description: "Transports water and nutrients" },
            { id: "h4", x: 50, y: 85, label: "Roots", description: "Absorbs water and anchors the plant" },
          ],
        },
      };

    case "WORD_LANGUAGE":
      return {
        ...base,
        type: "WORD_LANGUAGE",
        instructions: "Build or select the correct word to complete the language challenge.",
        payload: {
          mode: "WORD_CONSTRUCTION",
          prompt: `Arrange the letter tiles to spell the key term for ${input.topic}:`,
          targetWord: "FRACTION",
          scrambledTiles: ["N", "F", "O", "R", "I", "A", "T", "C"],
          acceptedAnswers: ["FRACTION"],
          explanation: "A fraction names part of a whole.",
          hint: "Starts with F and ends with N.",
        },
      };

    case "SCENARIO":
      return {
        ...base,
        type: "SCENARIO",
        instructions: "Read the scenario carefully and choose the best course of action.",
        payload: {
          scenario: `During a group project on ${input.topic}, two teammates disagree on how to verify their answer.`,
          question: "What is the most constructive way to resolve the disagreement?",
          choices: [
            {
              id: "c1",
              label: "Test both approaches step by step together and compare the evidence.",
              isOptimal: true,
              feedback: "Excellent collaboration and scientific thinking!",
              consequence: "The team discovers the right method and everyone understands why.",
            },
            {
              id: "c2",
              label: "Ignore the disagreement and guess an answer quickly.",
              isOptimal: false,
              feedback: "Guessing skips the learning opportunity.",
              consequence: "The team misses a chance to verify their work.",
            },
          ],
          reflectionPrompt: "Why does checking evidence together lead to better learning?",
        },
      };

    case "FLASHCARDS":
      return {
        ...base,
        type: "FLASHCARDS",
        instructions: "Flip each card to review the concept, or switch to Memory Match mode.",
        payload: {
          mode: "both",
          cards: objectives.map((obj, idx) => ({
            id: `fc-${idx + 1}`,
            front: `${input.topic} — Key Concept ${idx + 1}`,
            back: obj,
          })),
        },
      };

    default:
      return {
        ...base,
        type: "MULTIPLE_CHOICE",
        instructions: "Select the best answer and check your reasoning.",
        payload: {
          question: `Which statement best demonstrates mastery of ${input.topic}?`,
          options: [
            `Applying the core rule of ${input.topic} to solve a new problem accurately`,
            "Skipping steps and guessing without checking",
            "Ignoring the learning objective",
            "Repeating only the title without examples",
          ],
          correctIndex: 0,
          explanation: `Applying the core rule of ${input.topic} to new problems shows true understanding.`,
          hint: "Look for the option that describes active understanding and verification.",
        },
      };
  }
}

function getSchemaShapeForType(type: InteractiveActivityType): string {
  switch (type) {
    case "MULTI_STAGE":
      return `{"stages":[{"id":"stage-1","stageNumber":1,"title":"string","subtitle":"string","stageType":"VISUAL_LEARNING|INTERACTIVE_PRACTICE|CHALLENGE","isGraded":false,"activity":{"id":"s1","title":"string","type":"INTERACTIVE_MATH|MATCHING|MULTIPLE_CHOICE","points":10,"payload":{...}}}]}`;
    case "MATCHING":
      return `{"instruction":"string","pairs":[{"id":"p1","left":"string","right":"string","hint":"string"}]}`;
    case "MULTIPLE_CHOICE":
      return `{"question":"string","options":["string","string","string","string"],"correctIndex":0,"explanation":"string","hint":"string"}`;
    case "FILL_IN_THE_BLANK":
      return `{"prompt":"string","segments":[{"type":"text","value":"string"},{"type":"blank","blankId":"b1","acceptedAnswers":["string"],"inputType":"text|number|math","hint":"string"}],"explanation":"string","hint":"string"}`;
    case "ORDERING":
      return `{"instruction":"string","items":[{"id":"i1","label":"string"},{"id":"i2","label":"string"},{"id":"i3","label":"string"}]}`;
    case "INTERACTIVE_MATH":
      return `{"mode":"FRACTION_VISUAL|NUMBER_LINE|ARITHMETIC|GEOMETRY","prompt":"string","question":"string","visualConfig":{"shapes":[{"id":"s1","label":"1/2","numerator":1,"denominator":2,"shape":"bar","interactive":true}]},"answerType":"fraction|number|multiple_choice|visual_shade","options":["string"],"acceptedAnswers":["string"],"explanation":"string","hint":"string"}`;
    case "CATEGORIZATION":
      return `{"instruction":"string","categories":[{"id":"c1","label":"string"},{"id":"c2","label":"string"}],"items":[{"id":"i1","label":"string","categoryId":"c1"},{"id":"i2","label":"string","categoryId":"c2"}],"explanation":"string"}`;
    case "TRUE_FALSE":
      return `{"statements":[{"id":"s1","statement":"string","isTrue":true,"explanation":"string","hint":"string"}]}`;
    case "DIAGRAM_LABELING":
      return `{"title":"string","instruction":"string","diagramType":"plant|cell|water_cycle|fraction_parts|geometry_angles|solar_system","hotspots":[{"id":"h1","x":50,"y":20,"label":"string","description":"string"}]}`;
    case "WORD_LANGUAGE":
      return `{"mode":"SPELLING|WORD_CONSTRUCTION|SENTENCE_COMPLETION|GRAMMAR_IDENTIFICATION","prompt":"string","targetWord":"string","scrambledTiles":["A","B"],"options":["string"],"correctAnswer":"string","acceptedAnswers":["string"],"explanation":"string","hint":"string"}`;
    case "SCENARIO":
      return `{"scenario":"string","question":"string","choices":[{"id":"c1","label":"string","isOptimal":true,"feedback":"string","consequence":"string"}],"reflectionPrompt":"string"}`;
    case "FLASHCARDS":
      return `{"mode":"both","cards":[{"id":"c1","front":"string","back":"string","hint":"string"}]}`;
    default:
      return `{"question":"string","options":["string","string"],"correctIndex":0,"explanation":"string"}`;
  }
}

/**
 * Generates a complete, validated interactive LearningActivityDefinition using AI +
 * the Activity Intelligence Layer. Guarantees a valid interactive schema even if AI fails.
 */
export async function generateIntelligentInteractiveActivity(
  input: ActivityGenerationRequest,
  aiContext?: { companyId: string; userId: string; idempotencyKey?: string }
): Promise<LearningActivityDefinition> {
  const selection = selectInteractionPatternForObjective(input);
  const actId = `ai-act-${Date.now()}`;

  // Canonical Mastering Fractions experience when topic is equivalent fractions
  if (
    selection.recommendedType === "MULTI_STAGE" &&
    /fraction|equivalent/i.test(`${input.title || ""} ${input.topic}`)
  ) {
    return buildMasteringFractionsActivity(
      actId,
      input.title || "Mastering Fractions and Equivalent Parts",
      input.description
    );
  }

  if (!aiContext) {
    return buildDeterministicActivityFromObjective(input, actId);
  }

  const shape = getSchemaShapeForType(selection.recommendedType);
  const prompt = `Generate a complete, student-ready interactive educational activity.
Subject: ${input.subject || "General"}
Topic: ${input.topic}
Title: ${input.title || input.topic}
Grade Level: ${input.gradeLevel || "Grade 5"}
Learning Objectives: ${(input.learningObjectives || [input.topic]).join("; ")}
Selected Interaction Type: ${selection.recommendedType} (Reason: ${selection.reason})
Language: ${input.language || "English"}

CRITICAL RULES:
1. Do NOT return only a title, description, or instructions. You MUST generate the full interactive payload (questions, options, pairs, blanks, categories, hotspots, explanations, and hints).
2. Return strictly valid JSON matching:
{
  "title": "string",
  "description": "string",
  "instructions": "string",
  "points": 20,
  "difficulty": "BEGINNER|INTERMEDIATE|ADVANCED",
  "payload": ${shape}
}`;

  try {
    const execCtx: AIExecutionContext = {
      companyId: aiContext.companyId,
      userId: aiContext.userId,
      source: "WEB",
      feature: "universal_learning_engine",
      capability: AICapability.TEXT,
      idempotencyKey: aiContext.idempotencyKey,
    };
    const res = await centralAIService.generateText(
      {
        prompt,
        systemPrompt:
          "You are an expert instructional designer. Always return strictly valid JSON with complete interactive payloads.",
        jsonSchema: true,
        maxTokens: 1600,
      },
      execCtx
    );

    const parsed = (res.json as any) || JSON.parse(res.text);
    const candidate: LearningActivityDefinition = {
      id: actId,
      title: parsed.title || input.title || input.topic,
      description: parsed.description || input.description,
      subject: input.subject,
      topic: input.topic,
      gradeLevel: input.gradeLevel,
      learningObjectives: input.learningObjectives,
      instructions: parsed.instructions || "Complete the interactive activity below.",
      type: selection.recommendedType,
      points: typeof parsed.points === "number" ? parsed.points : 20,
      difficulty: parsed.difficulty || input.difficulty || "INTERMEDIATE",
      scoring: {
        maxPoints: typeof parsed.points === "number" ? parsed.points : 20,
        passingScorePercent: 70,
        allowRetry: true,
      },
      accessibility: {
        readAloud: true,
        keyboardNavigable: true,
        highContrastSupported: true,
        hintsEnabled: true,
      },
      intelligenceMeta: {
        concept: selection.concept,
        selectedPatternReason: selection.reason,
        generatedBy: "AI",
      },
      payload: parsed.payload,
    };

    const validation = validateInteractiveActivitySchema(candidate);
    if (validation.valid) {
      return candidate;
    }
  } catch {
    // Fall back to deterministic generator
  }

  return buildDeterministicActivityFromObjective(input, actId);
}
