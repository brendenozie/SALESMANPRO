import { findForeignLink, ownsRecords } from "@/lib/auth/tenantRecords";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const putLessonLogic = async (
  request: Request,
  context: { params: { id: string }; companyId?: string },
) => {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    title,
    description,
    content,
    videoUrl,
    duration,
    order,
    moduleId,
    isFreePreview,
    isPublished,
    teacherNotes,
    objectives,
  } = body;

  if (!id) {
    return formatResponse(false, null, "Lesson ID is required", 400);
  }
  if (!(await ownsRecords(context.companyId, "lesson", id))) {
    return formatResponse(false, null, "Lesson not found", 404);
  }
  const foreign = await findForeignLink(context.companyId, { module: moduleId });
  if (foreign) return formatResponse(false, null, `The selected ${foreign} was not found for this company`, 404);

  const updatedLesson = await prisma.lesson.update({
    where: { id },
    data: {
      title,
      description,
      content,
      videoUrl,
      teacherNotes,
      duration:
        duration !== undefined
          ? duration
            ? parseInt(duration)
            : null
          : undefined,
      order: order !== undefined ? parseInt(order) : undefined,
      isFreePreview:
        isFreePreview !== undefined ? Boolean(isFreePreview) : undefined,
      isPublished: isPublished !== undefined ? Boolean(isPublished) : undefined,
      objectives: Array.isArray(objectives) ? objectives : undefined,
      module: moduleId ? { connect: { id: moduleId } } : undefined,
    },
  });

  return formatResponse(
    true,
    updatedLesson,
    "Lesson updated successfully",
    200,
  );
};

const deleteLessonLogic = async (
  request: Request,
  context: { params: { id: string }; companyId?: string },
) => {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  if (!id) {
    return formatResponse(false, null, "Lesson ID is required", 400);
  }
  if (!(await ownsRecords(context.companyId, "lesson", id))) {
    return formatResponse(false, null, "Lesson not found", 404);
  }

  await prisma.lesson.delete({
    where: { id },
  });

  return formatResponse(true, null, "Lesson deleted successfully", 200);
};

export const PUT = withApiHandler(putLessonLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] });
export const DELETE = withApiHandler(deleteLessonLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] });
