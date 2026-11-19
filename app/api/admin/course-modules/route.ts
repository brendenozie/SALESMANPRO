import prisma from "@/server/db/prismadb";
import { withAuthAndRateLimit } from "@/lib/hooks/withAuthAndRateLimit";
import { formatResponse } from "@/lib/formatResponse";
import { cacheDel } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const ALLOWED_LMS_MODELS = ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"] as const;

export const GET = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("courseId");
  const companyId = searchParams.get("companyId");

  if (!courseId && !companyId) {
    return formatResponse(false, null, "courseId or companyId is required", 400);
  }

  const modules = await prisma.module.findMany({
    take: 200,
    where: {
      ...(courseId ? { courseId } : {}),
      ...(companyId ? { companyId } : {}),
    },
    include: {
      lessons: {
        orderBy: { order: "asc" },
      },
    },
    orderBy: { order: "asc" },
  });

  return formatResponse(true, modules, "Modules fetched", 200);
});

export const POST = withApiHandler(async (request, context: any) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const { title, description, order, courseId, isPublished, lessons } = body;

  if (!title || !courseId || !companyId) {
    return formatResponse(false, null, "Missing required Module fields (title, courseId, companyId)", 400);
  }

  try {
    await assertEducationModel(companyId, [...ALLOWED_LMS_MODELS], "Course curriculum builder");
    const existingCount = await prisma.module.count({ where: { courseId } });
    const nextOrder = typeof order === "number" ? order : existingCount + 1;

    const newModule = await prisma.module.create({
      data: {
        title,
        description,
        order: nextOrder,
        isPublished: Boolean(isPublished ?? false),
        courseId,
        companyId,
        ...(Array.isArray(lessons) && lessons.length > 0
          ? {
            lessons: {
              create: lessons.map((lesson: any, index: number) => ({
                title: lesson.title,
                description: lesson.description,
                content: lesson.content,
                videoUrl: lesson.videoUrl,
                duration: lesson.duration ? Number(lesson.duration) : null,
                order: typeof lesson.order === "number" ? lesson.order : index + 1,
                isFreePreview: Boolean(lesson.isFreePreview ?? false),
                isPublished: Boolean(lesson.isPublished ?? false),
                objectives: lesson.objectives || [],
                teacherNotes: lesson.teacherNotes,
              })),
            },
          }
          : {}),
      },
      include: {
        lessons: { orderBy: { order: "asc" } },
      },
    });

    try {
      await cacheDel(`course:curriculum:${courseId}`);
    } catch { }

    return formatResponse(true, newModule, "Module created successfully", 201);
  } catch (error: any) {
    if (error instanceof EducationModelError) {
      const errMessage = error.message;
      return formatResponse(false, null, errMessage, error.statusCode);
    }
    console.error("Module Creation Error:", error);
    return formatResponse(false, null, "Failed to create module", 500);
  }
});
