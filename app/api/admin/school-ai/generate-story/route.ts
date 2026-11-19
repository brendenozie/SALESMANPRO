/**
 * POST /api/admin/school-ai/generate-story
 *
 * Generates a children's story draft for the younger student activity system.
 * Can be saved as an Activity in the early learning system after teacher approval.
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { schoolAIService, StoryGenerationInput } from "@/lib/school/schoolAIService";
import { resolveSchoolActorContext, assertSchoolRole } from "@/lib/school/schoolAuthContext";
import { v4 as uuidv4 } from "uuid";
import { enforceAiStudioAccess } from "@/lib/subscriptions/enforce-limits";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (request: NextRequest, context) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      title,
      theme,
      ageGroup,
      pageCount,
      moralLesson,
      characters,
      setting,
      language,
      companyId: bodyCompanyId,
    } = body;

    if (!theme || !ageGroup || !pageCount) {
      return formatResponse(
        false,
        null,
        "theme, ageGroup, and pageCount are required",
        400
      );
    }

    const actor = await resolveSchoolActorContext({
      req: request,
      companyId: bodyCompanyId,
      userId: context.user?.id,
      educatorId: body.educatorId,
      educatorLoginCode: body.educatorLoginCode,
    });
    assertSchoolRole(actor, ["SCHOOL_ADMIN", "TEACHER"], "generate early-learning children's stories");

    const companyId = context.companyId || actor.companyId;
    const aiCheck = await enforceAiStudioAccess(companyId);
    if (!aiCheck.allowed) {
      return formatResponse(false, { upgradeRequired: aiCheck.upgradeRequired }, aiCheck.message, 403);
    }

    const input: StoryGenerationInput = {
      title,
      theme,
      ageGroup,
      pageCount: Math.min(Math.max(Number(pageCount), 4), 12),
      moralLesson,
      characters,
      setting,
      language: language ?? "English",
    };

    const draft = await schoolAIService.generateStory(
      input,
      actor.companyId,
      actor.actorId,
      `story_gen_${uuidv4()}`
    );

    return formatResponse(
      true,
      {
        ...draft,
        isDraft: true,
        hint: "Each page includes an illustrationPrompt you can send to the AI Image Generator to create visuals.",
      },
      "Story draft generated",
      200
    );
  },
  { requireAuth: true }
);
