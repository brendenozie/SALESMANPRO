import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { ACTIVE_ENROLMENT, LMS_MANAGE, LMS_MODELS, LmsError, staffAccess, staffCourse } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";
import { notifyLearners } from "@/lib/lms/notifications";
import { learnerSessions } from "@/lib/lms/learnerPortal";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();

export const GET = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const companyId = new URL(request.url).searchParams.get("companyId") || context.user?.companyId;
    if (!isValidObjectId(companyId)) throw new LmsError("Valid companyId is required", 400);
    await assertEducationModel(companyId, [...LMS_MODELS], "Live sessions & learning paths");
    // Learners see the sessions of courses they are on. A meeting link is part of what they paid for.
    if (!(await staffAccess(context.user, companyId))) {
      return formatResponse(true, { sessions: await learnerSessions(companyId, context.user.id), paths: [] }, "Your live sessions", 200);
    }
    const [sessions, paths] = await Promise.all(
      ["LMS_LIVE_SESSION", "LMS_LEARNING_PATH"].map((taskType) => prisma.aIAgentTask.findMany({ where: { companyId, taskType }, orderBy: { createdAt: "desc" }, take: 100 })),
    );
    return formatResponse(true, { sessions, paths }, "Sessions and learning paths retrieved", 200);
  }),
);

export const POST = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsedBody = await parseJsonBody(request, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const companyId = context.companyId;
    await assertEducationModel(companyId, [...LMS_MODELS], "Live sessions & learning paths");

    const lmsAgent = await prisma.aIAgent.upsert({
      where: { companyId_agentKey: { companyId, agentKey: "LMS_OPERATIONS_ASSISTANT" } },
      update: {},
      create: { companyId, agentKey: "LMS_OPERATIONS_ASSISTANT", name: "LMS Operations Assistant", description: "Tracks LMS reviews, live sessions, and learning paths." },
      select: { id: true },
    });

    if (body.action === "CREATE_LIVE_SESSION") {
      const title = String(body.title || "").trim();
      const when = new Date(body.scheduledAt);
      if (!title || Number.isNaN(when.getTime())) throw new LmsError("title and a valid scheduledAt are required", 400);
      if (when.getTime() < Date.now() - 60_000) throw new LmsError("Choose a time in the future.", 400);
      const meetingUrl = String(body.meetingUrl || "").trim();
      if (meetingUrl && !/^https:\/\/\S+$/i.test(meetingUrl)) throw new LmsError("The meeting link must start with https://", 400);
      const course = body.courseId ? await staffCourse(context.authContext, companyId, body.courseId) : null;
      const created = await prisma.aIAgentTask.create({
        data: {
          agentId: lmsAgent.id, companyId, userId: context.user.id, taskType: "LMS_LIVE_SESSION", title, status: "COMPLETED",
          output: { title, courseId: course?.id || null, scheduledAt: when.toISOString(), meetingUrl, hostName: context.user.name || "Instructor" },
        },
      });
      const learners = await prisma.courseEnrollment.findMany({
        where: { companyId, ...(course ? { courseId: course.id } : {}), status: { in: [...ACTIVE_ENROLMENT] }, userId: { not: null } },
        select: { userId: true }, take: 5000,
      });
      await notifyLearners({
        companyId, courseId: course?.id, userIds: learners.map((l) => l.userId), path: "/courses/profile?tab=sessions", key: `lms-session:${created.id}`,
        title: `Live session: ${title}`, message: `${course ? `"${course.title}": ` : ""}${title} is on ${when.toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Nairobi" })} (Nairobi time). Join from your account.`,
      });
      return formatResponse(true, created, "Live session scheduled", 201);
    }

    if (body.action === "CREATE_LEARNING_PATH") {
      const title = String(body.title || "").trim();
      const wanted: string[] = Array.isArray(body.courseIds) ? body.courseIds.filter((id: any) => isValidObjectId(id)) : [];
      if (!title || wanted.length === 0) throw new LmsError("title and courseIds array are required", 400);
      const own = await prisma.course.findMany({ where: { companyId, id: { in: wanted } }, select: { id: true } });
      if (own.length !== new Set(wanted).size) throw new LmsError("Course not found", 404);
      const created = await prisma.aIAgentTask.create({
        data: { agentId: lmsAgent.id, companyId, userId: context.user.id, taskType: "LMS_LEARNING_PATH", title, status: "COMPLETED", output: { title, description: String(body.description || ""), courseIds: wanted } },
      });
      return formatResponse(true, created, "Learning path created", 201);
    }

    throw new LmsError("Unsupported action", 400);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_MANAGE },
);

export const DELETE = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const id = new URL(request.url).searchParams.get("id");
    const existing = isValidObjectId(id)
      ? await prisma.aIAgentTask.findFirst({ where: { id: id!, companyId: context.companyId, taskType: { in: ["LMS_LIVE_SESSION", "LMS_LEARNING_PATH"] } }, select: { id: true } })
      : null;
    if (!existing) throw new LmsError("Session or learning path not found", 404);
    await prisma.aIAgentTask.delete({ where: { id: existing.id } });
    return formatResponse(true, { id: existing.id }, "Deleted successfully", 200);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_MANAGE },
);
