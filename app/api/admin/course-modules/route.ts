import prisma from "@/server/db/prismadb";
import { withAuthAndRateLimit } from "@/lib/hooks/withAuthAndRateLimit";
import { formatResponse } from "@/lib/formatResponse";
import { cacheDel } from "@/lib/cache";
import { courseWriteRefusal } from "@/lib/lms/teaching";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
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
  const requestedCompanyId = searchParams.get("companyId");

  if (!courseId && !requestedCompanyId) {
    return formatResponse(false, null, "courseId or companyId is required", 400);
  }

  let effectiveCompanyId = requestedCompanyId;
  if (!effectiveCompanyId && courseId) {
    const c = await prisma.course.findUnique({ where: { id: courseId }, select: { companyId: true } });
    effectiveCompanyId = c?.companyId || null;
  }

  const scope = await resolveAuthorizedCompany(auth.user, effectiveCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  const modules = await prisma.module.findMany({
    take: 200,
    where: {
      ...(courseId ? { courseId } : {}),
      companyId,
    },
    include: {
      lessons: {
        orderBy: { order: "asc" },
      },
    },
    orderBy: { order: "asc" },
  });

  return formatResponse(true, modules, "Modules fetched", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { courseId: "course" } });

export const POST = withApiHandler(async (request, context: any) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const requestedCompanyId = context.companyId || context.user?.companyId || body.companyId;
  const { title, description, order, courseId, isPublished, lessons } = body;

  const scope = await resolveAuthorizedCompany(context.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  if (!title || !courseId) {
    return formatResponse(false, null, "Missing required Module fields (title, courseId)", 400);
  }

  {
    const refusal = await courseWriteRefusal(context.authContext, companyId, courseId, {});
    if (refusal) return formatResponse(false, null, refusal.message, refusal.status);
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
      await cacheDel(`tenant:${companyId}:course:curriculum:${courseId}`);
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
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { courseId: "course" } });
