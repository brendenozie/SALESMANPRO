// app/api/courses/[id]/route.ts
// Handles API requests for:
// - GET /api/courses/[id]
// - PUT /api/courses/[id]
// - DELETE /api/courses/[id]

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { formatResponse } from "@/lib/formatResponse";
import { schoolStaffAccess } from "@/lib/school/portalAccess";
import { writableFields } from "@/lib/auth/tenantRecords";

import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
/**
 * GET /api/courses/[id]
 * Fetch a single course by ID.
 */
const getHandler = async (request: Request, context: any) => {
  const { params } = context;

  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    const course = await prisma.course.findUnique({
      where: { id },
      include: {
        academicLevels: { include: { academicLevel: true } },
        CourseMaterial: true,
      },
    });

    // People of the course's own school: its staff, and pupils and parents linked to it.
    const mine = { where: { userId: context.user.id, companyId: course?.companyId || "" }, select: { id: true } };
    const belongs =
      course?.companyId &&
      ((await schoolStaffAccess(context.user, course.companyId)) || (await prisma.student.findFirst(mine)) || (await prisma.parent.findFirst(mine)));
    if (!course || !belongs) return formatResponse(false, null, "Course not found", 404);

    return formatResponse(true, course);
  } catch (error) {
    console.error("Error fetching course:", error);
    return formatResponse(false, null, "Failed to fetch course", 500);
  }
};

/**
 * PUT /api/courses/[id]
 * Update an existing course by ID.
 */
const putHandler = async (request: Request, context: any) => {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId || context.user?.companyId;

  try {
    const parsed_body = await parseJsonBody(request, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { academicLevelIds, ...dataToUpdate } = body as { academicLevelIds?: string[]; [key: string]: any };

    const existingCourse = await prisma.course.findUnique({ where: { id }, select: { id: true, companyId: true } });
    if (!existingCourse) return formatResponse(false, null, "Course not found", 404);
    const scope = await resolveAuthorizedCompany(context.user, existingCourse.companyId);
    if (!scope.authorized) return formatResponse(false, null, "Forbidden", 403);
    // Update direct fields
    await prisma.course.update({
      where: { id },
      data: writableFields("course", dataToUpdate),
    });

    // Handle academic level relations
    if (academicLevelIds !== undefined) {
      const existingAcademicLevels = await prisma.courseAcademicLevel.findMany({
        where: { courseId: id },
        select: { academicLevelId: true },
        take: 100,
      });

      const existingLevelIds = new Set(existingAcademicLevels.map((al) => al.academicLevelId));
      const newLevelIds = new Set<string>(academicLevelIds || []);

      // Remove old links
      const levelsToRemove = [...existingLevelIds].filter((levelId) => !newLevelIds.has(levelId));
      if (levelsToRemove.length > 0) {
        await prisma.courseAcademicLevel.deleteMany({
          where: { courseId: id, academicLevelId: { in: levelsToRemove } },
        });
      }

      // Add new links
      const levelsToAdd = [...newLevelIds].filter((levelId) => !existingLevelIds.has(levelId));
      if (levelsToAdd.length > 0) {
        const courseCompany = await prisma.course.findUnique({
          where: { id },
          select: { companyId: true },
        });

        if (courseCompany?.companyId) {
          await prisma.courseAcademicLevel.createMany({
            data: levelsToAdd.map((levelId) => ({
              courseId: id,
              academicLevelId: levelId,
              companyId: courseCompany.companyId,
            })),
          });
        }
      }
    }

    // Re-fetch latest
    const finalCourse = await prisma.course.findUnique({
      where: { id },
      include: {
        academicLevels: { include: { academicLevel: true } },
        CourseMaterial: true,
      },
    });

    return formatResponse(true, finalCourse);
  } catch (error: any) {
    console.error("Error updating course:", error);
    if (error.code === "P2002" && error.meta?.target?.includes("code")) {
      return formatResponse(false, null, "Course with this code already exists", 409);
    }
    return formatResponse(false, null, "Failed to update course", 500);
  }
};

/**
 * DELETE /api/courses/[id]
 * Delete a course by ID.
 */
const deleteHandler = async (request: Request, { params }: { params: { id: string } }) => {

  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    await prisma.courseAcademicLevel.deleteMany({ where: { courseId: id } });
    await prisma.courseMaterial.deleteMany({ where: { courseId: id } });

    const deletedCourse = await prisma.course.delete({ where: { id } });

    return formatResponse(true, { message: "Course deleted successfully", course: deletedCourse });
  } catch (error) {
    console.error("Error deleting course:", error);
    return formatResponse(false, null, "Failed to delete course", 500);
  }
};

// Export withApiHandler wrappers
export const GET = withApiHandler(getHandler);
export const PUT = withApiHandler(putHandler, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "course", academicLevelIds: "academicLevel" } });
export const DELETE = withApiHandler(deleteHandler, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "course" } });

