import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { cacheDel } from "@/lib/cache";
import { courseWriteRefusal } from "@/lib/lms/teaching";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import { saveLessonAuthoredActivities } from "@/lib/learning-engine/lessonActivitiesStore";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const ALLOWED_LMS_MODELS = ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"] as const;

export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = await verifyAuth(request);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId;
  const {
    moduleId,
    title,
    description,
    content,
    videoUrl,
    duration,
    order,
    isFreePreview,
    isPublished,
    objectives,
    teacherNotes,
  } = body;

  if (!moduleId || !title) {
    return formatResponse(false, null, "moduleId and title are required", 400);
  }

  const mod = await prisma.module.findUnique({
    where: { id: moduleId },
    select: { id: true, companyId: true, courseId: true },
  });

  if (!mod) return formatResponse(false, null, "Module not found", 404);
  if (companyId && mod.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: cross-tenant lesson creation", 403);
  }

  {
    const refusal = await courseWriteRefusal(context.authContext, mod.companyId, mod.courseId, {});
    if (refusal) return formatResponse(false, null, refusal.message, refusal.status);
  }
  try {
    await assertEducationModel(mod.companyId, [...ALLOWED_LMS_MODELS], "Course curriculum builder");
  } catch (error: any) {
    if (error instanceof EducationModelError) {
      const errMessage = error.message;
      return formatResponse(false, null, errMessage, error.statusCode);
    }
    throw error;
  }

  const existingCount = await prisma.lesson.count({ where: { moduleId } });
  const created = await prisma.lesson.create({
    data: {
      moduleId,
      title,
      description: description || null,
      content: content || null,
      videoUrl: videoUrl || null,
      duration: duration !== undefined && duration !== null ? Number(duration) : null,
      order: typeof order === "number" ? order : existingCount + 1,
      isFreePreview: Boolean(isFreePreview ?? false),
      isPublished: Boolean(isPublished ?? false),
      objectives: Array.isArray(objectives) ? objectives : [],
      teacherNotes: teacherNotes || null,
    },
  });

  if (Array.isArray(body.activities)) {
    await saveLessonAuthoredActivities(mod.companyId, created.id, body.activities);
  }

  try {
    await cacheDel(`tenant:${mod.companyId}:course:curriculum:${mod.courseId}`);
  } catch {}

  return formatResponse(true, created, "Lesson created", 201);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { moduleId: "module", courseId: "course" } });
