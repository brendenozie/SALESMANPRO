// app/api/admin/courses/[id]/curriculum/route.ts
import prisma from "@/server/db/prismadb";
import { cacheGet, cacheSet } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";

export const GET = withApiHandler(async (request, context) => {
  const { params } = context;
  const courseId = params?.id || params?.courseId;
  if (!courseId || !isValidObjectId(courseId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const cacheKey = `tenant:${companyId}:course:curriculum:${courseId}`;

  // 1. Check Cache
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched from cache", 200);
  } catch (e) {
    console.error("Cache Error:", e);
  }

  // 2. Fetch Nested Curriculum Data scoped strictly to authorized tenant
  const curriculum = await prisma.course.findFirst({
    where: { id: courseId, companyId },
    select: {
      id: true,
      title: true,
      code: true,
      modules: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          title: true,
          description: true,
          order: true,
          lessons: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              title: true,
              duration: true,
              objectives: true,
              videoUrl: true,
              assignments: {
                select: {
                  id: true,
                  title: true,
                  type: true,
                  status: true,
                },
              },
              materials: {
                select: {
                  id: true,
                  title: true,
                  fileUrl: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!curriculum) {
    return formatResponse(false, null, "Course curriculum not found", 404);
  }

  // 3. Set Cache & Return
  try {
    await cacheSet(cacheKey, curriculum, 300);
  } catch (e) { }

  return formatResponse(true, curriculum, "Curriculum fetched successfully", 200);
});
