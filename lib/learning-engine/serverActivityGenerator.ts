import { centralAIService } from "@/lib/ai/aiService";
import { AICapability, AIExecutionContext } from "@/lib/ai/types";
import {
  buildMasteringFractionsActivity,
  InteractiveActivityType,
  LearningActivityDefinition,
  validateInteractiveActivitySchema,
} from "./activityEngine";
import {
  ActivityGenerationRequest,
  buildDeterministicActivityFromObjective,
  selectInteractionPatternForObjective,
} from "./activityIntelligence";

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
 * Server-only AI generator: produces a complete, validated interactive
 * LearningActivityDefinition using CentralAIService + Activity Intelligence Layer.
 * Falls back to deterministic generation if AI output is incomplete or unavailable.
 */
export async function generateIntelligentInteractiveActivity(
  input: ActivityGenerationRequest,
  aiContext?: { companyId: string; userId: string; idempotencyKey?: string }
): Promise<LearningActivityDefinition> {
  const selection = selectInteractionPatternForObjective(input);
  const actId = `ai-act-${Date.now()}`;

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
