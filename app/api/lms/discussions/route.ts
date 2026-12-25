import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { courseScope, LMS_MANAGE, LMS_MODELS, LmsError, requireCourseAccess, staffAccess, staffCourse } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";
import { teacherRecord } from "@/lib/lms/teaching";
import { notifyAcademy, notifyLearners } from "@/lib/lms/notifications";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({ courseId: z.string(), content: z.string().trim().min(1).max(4000) }).passthrough();

const present = (p: any, topic: { id: string; courseId?: string | null; courseTitle?: string }) => ({
  id: p.id, topicId: topic.id, courseId: topic.courseId, courseTitle: topic.courseTitle || "Course", content: p.content,
  authorName: p.createdBy?.name || "Learner", authorRole: p.createdBy?.role || "STUDENT", createdAt: (p.createdAt || new Date()).toISOString(),
});

export const GET = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const { searchParams } = new URL(request.url);
    const courseId = searchParams.get("courseId");
    let where: any;
    if (courseId) {
      const access = await requireCourseAccess(context.user, courseId);
      if (access.staff) await staffCourse(access.staff, access.course.companyId, courseId);
      where = { courseId };
    } else {
      // Every course at once is for the people who run them.
      const companyId = searchParams.get("companyId") || context.user?.companyId;
      const auth = isValidObjectId(companyId) ? await staffAccess(context.user, companyId!) : null;
      if (!auth) throw new LmsError("Forbidden", 403);
      where = { companyId, course: { is: { AND: [{ companyId }, await courseScope(auth, companyId)] } } };
    }
    const topics = await prisma.discussionTopic.findMany({
      where,
      include: { course: { select: { title: true } }, posts: { orderBy: { createdAt: "desc" }, take: 50, include: { createdBy: { select: { id: true, name: true, role: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return formatResponse(true, topics.flatMap((t) => t.posts.map((p) => present(p, { id: t.id, courseId: t.courseId, courseTitle: t.course?.title }))), "Course Q&A fetched", 200);
  }),
);

export const POST = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsed = await parseJsonBody(request, payloadSchema);
    if (!parsed.success) return parsed.response;
    const { courseId, content } = parsed.data;
    const access = await requireCourseAccess(context.user, courseId);
    const { companyId, title } = access.course;
    await assertEducationModel(companyId, [...LMS_MODELS], "Course Q&A");
    if (access.staff) await staffCourse(access.staff, companyId, courseId);

    let topic = await prisma.discussionTopic.findFirst({ where: { companyId, courseId }, select: { id: true } });
    if (!topic) {
      const educatorId = await teacherRecord(companyId, courseId);
      topic = await prisma.discussionTopic.create({
        data: { companyId, courseId, title: "Course Q&A", content: "Ask questions and discuss course lessons with your instructor and peers.", createdById: educatorId },
        select: { id: true },
      });
    }

    const post = await prisma.discussionPost.create({
      data: { topicId: topic.id, companyId, createdById: context.user.id, content },
      include: { createdBy: { select: { id: true, name: true, role: true } } },
    });
    const author = post.createdBy?.name || "A learner";
    if (access.staff) {
      const asked = await prisma.discussionPost.findMany({ where: { topicId: topic.id, createdById: { not: context.user.id } }, select: { createdById: true }, distinct: ["createdById"], take: 500 });
      const learners = await prisma.courseEnrollment.findMany({ where: { courseId, userId: { in: asked.map((a) => a.createdById) } }, select: { userId: true } });
      await notifyLearners({ companyId, courseId, userIds: learners.map((l) => l.userId), key: `lms-answer:${post.id}`, title: `Reply in ${title}`, message: `${author}: ${content.slice(0, 400)}` });
    } else {
      await notifyAcademy({ companyId, courseId, page: "discussions", key: `lms-question:${post.id}`, title: `Question about ${title}`, message: `${author}: ${content.slice(0, 300)}`, exceptUserId: context.user.id });
    }
    return formatResponse(true, present(post, { id: topic.id, courseId, courseTitle: title }), "Question posted", 201);
  }),
);

export const DELETE = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const id = new URL(request.url).searchParams.get("id");
    const post = isValidObjectId(id)
      ? await prisma.discussionPost.findUnique({ where: { id: id! }, select: { id: true, companyId: true, createdById: true, topic: { select: { courseId: true } } } })
      : null;
    if (!post?.companyId) throw new LmsError("Discussion post not found", 404);
    if (post.createdById !== context.user.id) {
      const auth = await staffAccess(context.user, post.companyId, LMS_MANAGE);
      if (!auth) throw new LmsError("Forbidden: Admin or Instructor role required", 403);
      if (post.topic?.courseId) await staffCourse(auth, post.companyId, post.topic.courseId);
    }
    await prisma.discussionPost.delete({ where: { id: post.id } });
    return formatResponse(true, { id: post.id }, "Discussion post deleted", 200);
  }),
);
