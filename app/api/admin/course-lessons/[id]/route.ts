import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { cacheDel } from "@/lib/cache";
import { courseWriteRefusal } from "@/lib/lms/teaching";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import { saveLessonAuthoredActivities } from "@/lib/learning-engine/lessonActivitiesStore";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const ALLOWED_LMS_MODELS = ["SCHOOL", "ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"] as const;

export const PATCH = withApiHandler(
  async (request: Request, context: any) => {
    const auth = await verifyAuth(request);
    if (!auth.success) return formatResponse(false, null, auth.error, 401);

    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const companyId = context.companyId;
    const {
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

    const existing = await prisma.lesson.findUnique({
      where: { id },
      include: { module: { select: { companyId: true, courseId: true } } },
    });

    if (!existing) return formatResponse(false, null, "Lesson not found", 404);
    if (companyId && existing.module.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: cross-tenant lesson access", 403);
    }

    {
      const refusal = await courseWriteRefusal(context.authContext, existing.module.companyId, existing.module.courseId, {});
      if (refusal) return formatResponse(false, null, refusal.message, refusal.status);
    }
    try {
      await assertEducationModel(existing.module.companyId, [...ALLOWED_LMS_MODELS], "Course curriculum builder");
    } catch (error: any) {
      if (error instanceof EducationModelError) {
        const errMessage = error.message;
        return formatResponse(false, null, errMessage, error.statusCode);
      }
      throw error;
    }

    const updated = await prisma.lesson.update({
      where: { id },
      data: {
        ...(title !== undefined ? { title } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(content !== undefined ? { content } : {}),
        ...(videoUrl !== undefined ? { videoUrl } : {}),
        ...(duration !== undefined ? { duration: duration === null ? null : Number(duration) } : {}),
        ...(order !== undefined ? { order: Number(order) } : {}),
        ...(isFreePreview !== undefined ? { isFreePreview: Boolean(isFreePreview) } : {}),
        ...(isPublished !== undefined ? { isPublished: Boolean(isPublished) } : {}),
        ...(objectives !== undefined ? { objectives } : {}),
        ...(teacherNotes !== undefined ? { teacherNotes } : {}),
      },
    });

    if (Array.isArray(body.activities)) {
      await saveLessonAuthoredActivities(existing.module.companyId, id, body.activities);
    }

    try {
      await cacheDel(`tenant:${existing.module.companyId}:course:curriculum:${existing.module.courseId}`);
    } catch {}

    return formatResponse(true, updated, "Lesson updated", 200);
  }, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "lesson", courseId: "course" } }
);

export const DELETE = withApiHandler(
  async (request: Request, context: any) => {
    const auth = await verifyAuth(request);
    if (!auth.success) return formatResponse(false, null, auth.error, 401);

    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const { searchParams } = new URL(request.url);
    const companyId = context.companyId;

    const existing = await prisma.lesson.findUnique({
      where: { id },
      include: { module: { select: { companyId: true, courseId: true } } },
    });

    if (!existing) return formatResponse(false, null, "Lesson not found", 404);
    if (companyId && existing.module.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: cross-tenant lesson access", 403);
    }

    {
      const refusal = await courseWriteRefusal(context.authContext, existing.module.companyId, existing.module.courseId, {});
      if (refusal) return formatResponse(false, null, refusal.message, refusal.status);
    }
    try {
      await assertEducationModel(existing.module.companyId, [...ALLOWED_LMS_MODELS], "Course curriculum builder");
    } catch (error: any) {
      if (error instanceof EducationModelError) {
        const errMessage = error.message;
        return formatResponse(false, null, errMessage, error.statusCode);
      }
      throw error;
    }

    await prisma.lesson.delete({ where: { id } });

    try {
      await cacheDel(`tenant:${existing.module.companyId}:course:curriculum:${existing.module.courseId}`);
    } catch {}

    return formatResponse(true, { deletedId: id }, "Lesson deleted", 200);
  }, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "lesson", courseId: "course" } }
);
