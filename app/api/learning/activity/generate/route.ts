import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { generateIntelligentInteractiveActivity } from "@/lib/learning-engine/serverActivityGenerator";
import { validateInteractiveActivitySchema } from "@/lib/learning-engine/activityEngine";

const generateRequestSchema = z.object({
  companyId: z.string().optional(),
  title: z.string().optional(),
  subject: z.string().optional(),
  topic: z.string().min(2, "topic is required"),
  gradeLevel: z.string().optional(),
  description: z.string().optional(),
  learningObjectives: z.array(z.string()).optional(),
  preferredType: z.string().optional(),
  difficulty: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).optional(),
  saveToDatabase: z.boolean().optional(),
  activityTypeId: z.string().optional(),
});

export const POST = withApiHandler(async (request: NextRequest, context: any) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const parsed = await parseJsonBody(request, generateRequestSchema);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const activityDef = await generateIntelligentInteractiveActivity(
    {
      title: body.title,
      subject: body.subject,
      topic: body.topic,
      gradeLevel: body.gradeLevel,
      description: body.description,
      learningObjectives: body.learningObjectives,
      preferredType: body.preferredType as any,
      difficulty: body.difficulty,
    },
    {
      companyId,
      userId: auth.user.id,
    }
  );

  const validation = validateInteractiveActivitySchema(activityDef);
  if (!validation.valid) {
    return formatResponse(
      false,
      { errors: validation.errors },
      "Generated activity failed structured interaction validation",
      422
    );
  }

  let savedRecord: any = null;
  if (body.saveToDatabase) {
    let typeId = body.activityTypeId;
    if (!typeId) {
      let interactiveType = await prisma.activityType.findFirst({
        where: { companyId, slug: "interactive-learning" },
      });
      if (!interactiveType) {
        interactiveType = await prisma.activityType.create({
          data: {
            companyId,
            name: "Interactive Learning",
            slug: "interactive-learning",
            icon: "🎯",
            color: "#4F46E5",
          },
        });
      }
      typeId = interactiveType.id;
    }

    savedRecord = await prisma.activity.create({
      data: {
        companyId,
        activityTypeId: typeId,
        title: activityDef.title,
        description: activityDef.description ?? null,
        instructions: activityDef.instructions ?? null,
        durationMins: 15,
        isPublished: true,
        isAiGenerated: true,
        createdById: auth.user.id,
        content: {
          interactiveDefinition: activityDef,
          subject: activityDef.subject,
          topic: activityDef.topic,
          gradeLevel: activityDef.gradeLevel,
          learningObjectives: activityDef.learningObjectives,
        } as any,
      },
      include: {
        activityType: true,
      },
    });
  }

  return formatResponse(
    true,
    {
      activity: activityDef,
      savedRecord,
      validation,
    },
    "Interactive activity generated and validated",
    200
  );
});
