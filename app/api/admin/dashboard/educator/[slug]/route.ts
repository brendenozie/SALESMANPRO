import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { isUnset } from "@/lib/isUnset";

  export const GET = withApiHandler(
    async (
      request: NextRequest,
      context,
      routeContext: { params: Promise<{ slug: string }> | { slug: string } }
    ) => {
      const resolvedParams = await Promise.resolve(routeContext.params);
      const slug = resolvedParams?.slug;
      const { searchParams } = new URL(request.url);
      const requestedUserId = searchParams.get("userId");
      const role = (context.user?.role || "").toUpperCase();

      const company = slug
        ? await prisma.company.findUnique({
            where: { slug },
            select: { id: true, slug: true },
          })
        : null;

      if (!company) {
        return formatResponse(false, null, "Store not found", 404);
      }

      if (requestedUserId && requestedUserId !== context.user!.id) {
        if (!["SUPER_ADMIN", "ADMIN", "STAFF"].includes(role)) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
        if (role !== "SUPER_ADMIN") {
          const scope = await resolveAuthorizedCompany(context.user as any, company.id);
          if (!scope.authorized) {
            return NextResponse.json({ error: "Forbidden: Store access denied" }, { status: 403 });
          }
        }
      }

      const userId = requestedUserId || context.user!.id;
      if (!userId) return NextResponse.json({ error: "User ID is required" }, { status: 400 });

      try {
        // 1. Fetch the Educator AND their associated companyId

        const cacheKey = buildTenantCacheKey(`${company.id}:${userId}`, "educator", {});

        try {
          const cached = await cacheGet(cacheKey);
          if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
        } catch (e) { }

        const educator = await prisma.educator.findUnique({
          where: { userId: userId },
          include: {
            user: true,
            Company: true, // Crucial: This gives us the companyId even if not provided in URL
            CourseEducatorAssignment: {
              include: {
                course: {
                  include: {
                    enrollments: { select: { id: true } },
                  }
                }
              }
            },
          }
        });

        if (!educator) return formatResponse(false, null, "Educator not found", 404);

        const effectiveCompanyId = educator.Company?.id;

        if (!effectiveCompanyId) return formatResponse(false, null, "Company ID is required", 400);

        if (effectiveCompanyId !== company.id && role !== "SUPER_ADMIN") {
          return formatResponse(false, null, "Forbidden: Educator does not belong to this store", 403);
        }

        // 2. Fetch Classes/Timetable using the discovered companyId
        const classesScheduled = await prisma.classSchedule.findMany({
          where: {
            educatorId: educator.id,
            companyId: effectiveCompanyId
          },
          include: { course: true, classroom: true },
        orderBy: { startTime: 'asc' },
          take: 100
        });

        // 3. Fetch Assignments
        const assignments = await prisma.courseAssignment.findMany({
          where: {
            createdById: educator.id,
            status: { not: "Archived" }
          },
          include: { course: true },
          orderBy: { dueDate: 'asc' },
          take: 5
        });

        // 4. Fetch Announcements using the discovered companyId
        const announcements = await prisma.announcement.findMany({
          where: {
            companyId: effectiveCompanyId,
            status: "PUBLISHED",
            audience: { in: ["ALL", "STAFF", "EDUCATOR"] }
          },
          orderBy: { publishedAt: 'desc' },
          take: 3
        });

        // 5. Calculate Stats
        const totalStudents = educator.CourseEducatorAssignment.reduce(
          (acc, curr) => acc + (curr.course.enrollments.length || 0), 0
        );

        const assignedCourseIds = educator.CourseEducatorAssignment.map((c) => c.courseId);
        const pendingSubmissionsRaw =
          assignedCourseIds.length > 0
            ? await prisma.assignmentSubmission.findMany({
              where: { courseId: { in: assignedCourseIds }, AND: isUnset("grade") },
              include: {
                student: { select: { firstName: true, lastName: true } },
                assignment: { select: { id: true, title: true } },
                course: { select: { id: true, title: true } },
              },
              orderBy: { submittedAt: "asc" },
              take: 8,
            })
            : [];

        // 6. Final Transform
        const responseData = {
          teacherName: educator.user?.name || "Educator",
          teacherRole: educator.specialty || "Lead Educator",
          teacherStats: [
            { title: 'Total Students', value: totalStudents.toString(), color: 'bg-blue-50' },
            { title: 'Assignments Due', value: assignments.length.toString(), color: 'bg-purple-50' },
            { title: 'Today\'s Classes', value: classesScheduled.length.toString(), color: 'bg-yellow-50' },
          ],
          assignments: assignments.map(a => ({
            id: a.id,
            title: a.title,
            class: a.course.title,
            dueDate: a.dueDate.toLocaleDateString(),
            status: a.isPublished ? 'Published' : 'Draft',
            color: a.isPublished ? 'bg-green-500' : 'bg-yellow-500'
          })),
          recentAnnouncements: announcements.map(ann => ({
            id: ann.id,
            text: ann.summary || ann.title,
            type: ann.type === 'ALERT' ? 'warning' : 'info'
          })),
          pendingMarkingQueue: pendingSubmissionsRaw.map((sub) => ({
            id: sub.id,
            studentName: `${sub.student?.firstName || ""} ${sub.student?.lastName || ""}`.trim() || "Student",
            assignmentTitle: sub.assignment?.title || "Assignment",
            assignmentId: sub.assignmentId,
            courseId: sub.courseId,
            courseTitle: sub.course?.title || "Subject",
            submittedAt: sub.submittedAt.toLocaleDateString(),
          })),
          myClasses: educator.CourseEducatorAssignment.map(cea => ({
            id: cea.course.id,
            name: cea.course.title,
            students: cea.course.enrollments.length,
            schedule: cea.roleInCourse || "Instructor"
          }))
        };

        try {
          await cacheSet(cacheKey, responseData, 60);
        } catch (e) {
          console.error("Failed to cache educator dashboard data:", e);
        }

        return formatResponse(true, responseData, "Educator dashboard data fetched successfully", 200);

      } catch (error) {
        console.error("Educator Fetch Error:", error);
        return formatResponse(false, null, "Internal Server Error", 500);
      }
},
{ requireAuth: true, requireTenant: false, requireRateLimit: true }
);