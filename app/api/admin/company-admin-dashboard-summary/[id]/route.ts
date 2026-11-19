import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// // app/api/courses/[id]/route.ts

import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Shared Selection for consistent responses
const COURSE_FULL_SELECT = {
  id: true,
  title: true,
  description: true,
  imageUrl: true,
  credits: true,
  code: true,
  rating: true,
  companyId: true,
  departmentId: true,
  createdAt: true,
  updatedAt: true,
  department: { select: { name: true } },
  academicLevels: {
    select: { academicLevel: { select: { id: true, name: true, sortOrder: true } } }
  },
  CourseEducatorAssignment: {
    select: {
      roleInCourse: true,
      educator: { select: { id: true, user: { select: { name: true, email: true } } } }
    }
  },
  _count: {
    select: { enrollments: true, CourseMaterial: true, assignmentSubmission: true }
  }
};

// Data Formatter
const formatCourse = (course: any) => ({
  ...course,
  departmentName: course.department?.name || 'N/A',
  totalLessons: course._count.CourseMaterial,
  studentsEnrolled: course._count.enrollments,
  academicLevels: course.academicLevels
    .map((al: any) => al.academicLevel)
    .sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0)),
  educators: course.CourseEducatorAssignment.map((cea: any) => ({
    id: cea.educator.id,
    name: cea.educator.user?.name || 'N/A',
    email: cea.educator.user?.email || 'N/A',
    role: cea.roleInCourse
  }))
});

// --- GET Handler ---
async function handleGet(_req: Request, context: { params: { id: string } }) {
  
    const cacheKey = buildTenantCacheKey(context.params.id, "company-admin-dashboard-summary", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}
  const course = await prisma.course.findUnique({
    where: { id: context.params.id },
    select: COURSE_FULL_SELECT
  });

  try {
    if (course) {
      await cacheSet(cacheKey, course, 60);
    }
  } catch (e) {}

  if (!course) return formatResponse(false, null, "Course not found", 404);
  return formatResponse(true, formatCourse(course));
}

// --- PATCH Handler ---
async function handlePatch(request: Request, context: { params: { id: string } }) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { academicLevelIds, educatorIds, ...data } = body;

  try {
    // OPTIMIZATION: One trip update with relational "set"
    const updated = await prisma.course.update({
      where: { id },
      data: {
        ...data,
        // Replace old assignments with new ones atomically
        academicLevels: academicLevelIds ? {
          deleteMany: {},
          create: academicLevelIds.map((alId: string) => ({ academicLevelId: alId }))
        } : undefined,
        CourseEducatorAssignment: educatorIds ? {
          deleteMany: {},
          create: educatorIds.map((eId: string) => ({ educatorId: eId }))
        } : undefined
      },
      select: COURSE_FULL_SELECT
    });

    
    try {
      await cacheDel(`tenant:${context.params.id}:company-admin-dashboard-summary:*`);
      await cacheDel(`admin:company-admin-dashboard-summary:*`);
    } catch (e) {}
    return formatResponse(true, formatCourse(updated), "Course updated successfully");
  } catch (error: any) {
    if (error.code === 'P2002') return formatResponse(false, null, "Course code already exists", 409);
    if (error.code === 'P2025') return formatResponse(false, null, "Course not found", 404);
    throw error;
  }
}

// --- DELETE Handler ---
async function handleDelete(_req: Request, context: { params: { id: string } }) {
  try {
    await prisma.course.delete({ where: { id: context.params.id } });
    
    try {
      await cacheDel(`tenant:${context.params.id}:company-admin-dashboard-summary:*`);
      await cacheDel(`admin:company-admin-dashboard-summary:*`);
    } catch (e) {}
    return formatResponse(true, null, "Course deleted successfully");
  } catch (error: any) {
    if (error.code === 'P2025') return formatResponse(false, null, "Course not found", 404);
    if (error.code === 'P2003') return formatResponse(false, null, "Course is in use and cannot be deleted", 409);
    throw error;
  }
}

export const GET = withApiHandler(handleGet);
// Scoped to context.companyId
export const PATCH = withApiHandler(handlePatch);
export const DELETE = withApiHandler(handleDelete);
// import { NextResponse } from "next/server";