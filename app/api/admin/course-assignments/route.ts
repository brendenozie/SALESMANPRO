import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// // // app/api/course-assignments/route.ts

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(async (req: Request, context: any) => {
  const { searchParams } = new URL(req.url);
  const courseId = searchParams.get("courseId");
  const companyId = context.companyId;
  
  // Pagination params
  const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 100);
  const page = Math.max(parseInt(searchParams.get("page") || "1"), 1);

  if (!courseId && !companyId) {
    return formatResponse(false, null, "courseId or companyId required", 400);
  }

  const whereClause = courseId ? { courseId } : { companyId };

  const cacheKey = buildTenantCacheKey(companyId, "course-assignments", { courseId, limit, page });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}
  const [assignments, totalCount] = await Promise.all([
    prisma.courseAssignment.findMany({
      where: whereClause,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        description: true,
        type: true,
        status: true,
        dueDate: true,
        maxGrade: true,
        isOnline: true,
        durationMinutes: true,
        autoGrade: true,
        courseId: true,
        createdAt: true,
        updatedAt: true,
        classroomId: true,
        isPublished: true,
        academicYearId: true,
        termId: true,
        course: {
          select: {
            title: true,
            CourseEducatorAssignment: {
              take: 1,
              select: { educator: { select: { user: { select: { name: true } } } } }
            }
          }
        },
        classroom: { select: { id: true, name: true, academicLevelId: true } },
        createdBy: { select: { user: { select: { name: true, email: true } } } },
        _count: { select: { submissions: true, courseAssignmentQuestions: true } }
      }
    }),
    prisma.courseAssignment.count({ where: whereClause })
  ]);

  // Flatten the response in one pass
  const responseData = assignments.map(a => ({
    ...a,
    courseTitle: a.course?.title || "N/A",
    courseInstructorName: a.course?.CourseEducatorAssignment?.[0]?.educator?.user?.name || "N/A",
    totalSubmissions: a._count.submissions,
    academicYearId: a.academicYearId,
    termId: a.termId,
    questionCount: a._count.courseAssignmentQuestions,
    createdByName: a.createdBy?.user?.name,
    createdByEmail: a.createdBy?.user?.email,
    course: { id: a.courseId, title: a.course?.title } // Clean object for frontend
  }));

  try {
    await cacheSet(cacheKey, { 
      assignments: responseData, 
      meta: { totalCount, page, limit } 
    }, 60);
  } catch (e) {}

  return formatResponse(true, { 
    assignments: responseData, 
    meta: { totalCount, page, limit } 
  }, null, 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { courseId: "course", classroomId: "classroom", academicYearId: "academicYear", termId: "term", academicLevelId: "academicLevel", createdById: "educator" } });

export const POST = withApiHandler(async (req: Request, context: any) => {
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId;
  const { 
    courseId, title, description, dueDate, maxGrade, createdById, type, status, isOnline, classroomId,
    durationMinutes, autoGrade, academicYearId, termId
  } = body;

  try {
    const newAssignment = await prisma.courseAssignment.create({
      data: {
        title,
        description,
        type: type || "HOMEWORK",
        status: status || "Draft",
        dueDate: dueDate ? new Date(dueDate) : new Date(),
        maxGrade: maxGrade ? parseFloat(maxGrade) : 0,
        academicYear: academicYearId ? { connect: { id: academicYearId } } : undefined,
        term: termId ? { connect: { id: termId } } : undefined,
        isOnline: !!isOnline,
        durationMinutes: durationMinutes ? parseInt(durationMinutes) : null,
        autoGrade: !!autoGrade,
        course: { connect: { id: courseId } },
        company: companyId ? { connect: { id: companyId } } : undefined,
        createdBy: { connect: { id: createdById } },
        classroom: classroomId ? { connect: { id: classroomId } } : undefined,
      },
      // Only include minimal data for the confirmation response
      select: { id: true, title: true, createdAt: true }
    });

    try {
      await cacheDel(`tenant:${companyId}:course-assignments:*`);
      await cacheDel(`admin:course-assignments:*`);
    } catch (e) {}
    return formatResponse(true, newAssignment, "Created", 201);
  } catch (error) {
    return formatResponse(false, null, "Failed to create assignment. Verify IDs.", 400);
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { courseId: "course", classroomId: "classroom", academicYearId: "academicYear", termId: "term", academicLevelId: "academicLevel", createdById: "educator" } });
