import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(async (request: Request, context: any) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const { searchParams } = new URL(request.url);
  const requestedCompanyId = searchParams.get("companyId");
  const courseId = searchParams.get("courseId");

  const scope = await resolveAuthorizedCompany(auth.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  const topics = await prisma.discussionTopic.findMany({
    where: {
      companyId,
      ...(courseId && isValidObjectId(courseId) ? { courseId } : {}),
    },
    include: {
      course: { select: { id: true, title: true } },
      posts: {
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          createdBy: { select: { id: true, name: true, role: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const posts = topics.flatMap((t) =>
    t.posts.map((p) => ({
      id: p.id,
      topicId: t.id,
      courseId: t.courseId,
      courseTitle: (t as any).course?.title || "Course",
      content: p.content,
      authorName: p.createdBy?.name || "Learner",
      authorRole: p.createdBy?.role || "STUDENT",
      createdAt: p.createdAt?.toISOString() || new Date().toISOString(),
    }))
  );

  return formatResponse(true, posts, "Course Q&A fetched", 200);
});

export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = { success: Boolean(context?.user?.id), user: context?.user as any, error: "Unauthorized" };
  if (!auth.success || !auth.user?.id) return formatResponse(false, null, "Authentication required", 401);
  const parsedBody = await parseJsonBody(request, payloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const { courseId, content } = body;

  if (!companyId || !courseId || !content?.trim()) {
    return formatResponse(false, null, "companyId, courseId, and content are required", 400);
  }

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "Course Q&A"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      const modelErrorMsg = err.message || "Education model restriction";
      return formatResponse(false, null, modelErrorMsg, err.statusCode);
    }
    throw err;
  }

  // Find or create the course Q&A DiscussionTopic
  let topic = await prisma.discussionTopic.findFirst({
    where: { companyId, courseId },
  });

  if (!topic) {
    let educator = await prisma.educator.findFirst({
      where: { companyId },
      select: { id: true },
    });
    if (!educator) {
      educator = await prisma.educator.create({
        data: {
          companyId,
          userId: auth.user.id,
          loginCode: Math.floor(100000 + Math.random() * 900000).toString(),
        },
        select: { id: true },
      });
    }
    topic = await prisma.discussionTopic.create({
      data: {
        companyId,
        courseId,
        title: "Course Q&A",
        content: "Ask questions and discuss course lessons with your instructor and peers.",
        createdById: educator.id,
      },
    });
  }

  const post = await prisma.discussionPost.create({
    data: {
      topicId: topic.id,
      companyId,
      createdById: auth.user.id,
      content: content.trim(),
    },
    include: {
      createdBy: { select: { id: true, name: true, role: true } },
    },
  });

  return formatResponse(
    true,
    {
      id: post.id,
      topicId: topic.id,
      content: post.content,
      authorName: post.createdBy?.name || "Learner",
      authorRole: post.createdBy?.role || "STUDENT",
      createdAt: post.createdAt?.toISOString() || new Date().toISOString(),
    },
    "Question posted",
    201
  );
});

export const DELETE = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Valid post id is required", 400);
  }

  const post = await prisma.discussionPost.findUnique({
    where: { id: id! },
    select: { id: true, companyId: true, createdById: true },
  });
  if (!post || !post.companyId) {
    return formatResponse(false, null, "Discussion post not found", 404);
  }

  const scope = await resolveAuthorizedCompany(auth.user, post.companyId);
  const userRole = String(auth.user.role || "").toUpperCase();
  const isAdmin = ["SUPER_ADMIN", "ADMIN", "EDUCATOR", "TEACHER", "TUTOR", "LECTURER"].includes(userRole);
  if (!scope.authorized && post.createdById !== auth.user.id) {
    return formatResponse(false, null, "Forbidden", 403);
  }
  if (post.createdById !== auth.user.id && !isAdmin) {
    return formatResponse(false, null, "Forbidden: Admin or Instructor role required", 403);
  }

  await prisma.discussionPost.delete({ where: { id: post.id } });
  return formatResponse(true, { id: post.id }, "Discussion post deleted", 200);
});
