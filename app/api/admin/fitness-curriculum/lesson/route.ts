import { findForeignLink } from "@/lib/auth/tenantRecords";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const postLessonLogic = async (request: Request, context: { companyId?: string }) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    title,
    description,
    content,
    videoUrl,
    duration,
    moduleId,
    order,
    isFreePreview,
    isPublished,
    teacherNotes,
    objectives,
  } = body;

  if (!title || !moduleId) {
    return formatResponse(false, null, "Title and moduleId are required", 400);
  }

  const foreign = await findForeignLink(context.companyId, { module: moduleId });
  if (foreign) return formatResponse(false, null, `The selected ${foreign} was not found for this company`, 404);

  const newLesson = await prisma.lesson.create({
    data: {
      title,
      description,
      content,
      videoUrl,
      duration: duration ? parseInt(duration) : null,
      order: order !== undefined ? parseInt(order) : 1,
      isFreePreview: Boolean(isFreePreview),
      isPublished: Boolean(isPublished),
      teacherNotes,
      objectives: Array.isArray(objectives) ? objectives : [],
      module: { connect: { id: moduleId } },
    },
  });

  return formatResponse(true, newLesson, "Lesson created successfully", 201);
};

export const POST = withApiHandler(postLessonLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] });
