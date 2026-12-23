import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const assignmentPatchSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  description: z.string().max(10000).optional().nullable(),
  dueDate: z.string().optional().nullable(),
  maxGrade: z.union([z.number(), z.string()]).optional(),
  courseId: z.string().optional(),
});

export const GET = withApiHandler(async (_req, context) => {
  const { params } = context;
  if (!isValidObjectId(params?.id)) {
    return formatResponse(false, null, "Invalid assignment ID", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const cacheKey = buildTenantCacheKey(companyId, `course-assignments:${params.id}`, {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const assignment = await prisma.courseAssignment.findFirst({
    where: { id: params.id, companyId },
    select: {
      id: true,
      title: true,
      description: true,
      dueDate: true,
      maxGrade: true,
      createdAt: true,
      updatedAt: true,
      courseId: true,
      course: {
        select: {
          title: true,
          CourseEducatorAssignment: {
            take: 1,
            select: { educator: { select: { user: { select: { name: true } } } } },
          },
          academicLevels: {
            select: { academicLevel: { select: { id: true, name: true, sortOrder: true } } },
          },
        },
      },
      _count: { select: { submissions: true } },
    },
  });

  if (!assignment) return formatResponse(false, null, "Assignment not found", 404);

  const responseData = {
    ...assignment,
    courseTitle: assignment.course?.title || "N/A",
    courseInstructorName: assignment.course?.CourseEducatorAssignment?.[0]?.educator?.user?.name || "N/A",
    courseAcademicLevels:
      assignment.course?.academicLevels
        .map((al) => al.academicLevel)
        .sort((a, b) => (a?.sortOrder || 0) - (b?.sortOrder || 0)) || [],
    totalSubmissions: assignment._count.submissions,
  };

  try {
    await cacheSet(cacheKey, responseData, 60);
  } catch (e) {}

  return formatResponse(true, responseData, null, 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { id: "courseAssignment", courseId: "course" } });

export const PATCH = withApiHandler(async (req: Request, context) => {
  const { params } = context;
  if (!isValidObjectId(params?.id)) {
    return formatResponse(false, null, "Invalid assignment ID", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const parsed_body = await parseJsonBody(req, assignmentPatchSchema);
  if (!parsed_body.success) return parsed_body.response;
  const { title, description, dueDate, maxGrade, courseId } = parsed_body.data;

  try {
    const existing = await prisma.courseAssignment.findFirst({
      where: { id: params.id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Assignment not found", 404);
    }

    const updated = await prisma.courseAssignment.update({
      where: { id: params.id },
      data: {
        ...(title !== undefined ? { title } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(courseId !== undefined ? { courseId } : {}),
        ...(maxGrade !== undefined ? { maxGrade: parseFloat(String(maxGrade)) } : {}),
        ...(dueDate ? { dueDate: new Date(dueDate) } : {}),
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:course-assignments:*`);
      await cacheDel(`admin:course-assignments:*`);
    } catch (e) {}
    return formatResponse(true, updated, "Updated successfully", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Assignment not found", 404);
    }
    throw error;
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "courseAssignment", courseId: "course" } });

export const DELETE = withApiHandler(async (_req, context) => {
  const { params } = context;
  if (!isValidObjectId(params?.id)) {
    return formatResponse(false, null, "Invalid assignment ID", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  try {
    const existing = await prisma.courseAssignment.findFirst({
      where: { id: params.id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Assignment not found", 404);
    }

    await prisma.courseAssignment.delete({ where: { id: params.id } });

    try {
      await cacheDel(`tenant:${companyId}:course-assignments:*`);
      await cacheDel(`admin:course-assignments:*`);
    } catch (e) {}
    return formatResponse(true, null, "Deleted successfully", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Assignment not found", 404);
    }
    throw error;
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "courseAssignment", courseId: "course" } });
