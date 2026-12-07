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
  const scope = await resolveAuthorizedCompany(auth.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "Live sessions & learning paths"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      const modelErrorMsg = err.message || "Education model restriction";
      return formatResponse(false, null, modelErrorMsg, err.statusCode);
    }
    throw err;
  }

  const [sessions, paths] = await Promise.all([
    prisma.aIAgentTask.findMany({
      where: { companyId, taskType: "LMS_LIVE_SESSION" },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.aIAgentTask.findMany({
      where: { companyId, taskType: "LMS_LEARNING_PATH" },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return formatResponse(true, { sessions, paths }, "Sessions and learning paths retrieved", 200);
});

export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = { success: Boolean(context?.user?.id), user: context?.user as any, error: "Unauthorized" };
  if (!auth.success || !auth.user?.id) return formatResponse(false, null, "Authentication required", 401);
  const parsedBody = await parseJsonBody(request, payloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const requestedCompanyId = context.companyId || context.user?.companyId || body.companyId;
  const { action } = body;

  const scope = await resolveAuthorizedCompany(auth.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  if (!action) {
    return formatResponse(false, null, "action is required", 400);
  }

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "Live sessions & learning paths"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      const modelErrorMsg = err.message || "Education model restriction";
      return formatResponse(false, null, modelErrorMsg, err.statusCode);
    }
    throw err;
  }

  const lmsAgent = await prisma.aIAgent.upsert({
    where: {
      companyId_agentKey: {
        companyId,
        agentKey: "LMS_OPERATIONS_ASSISTANT",
      },
    },
    update: {},
    create: {
      companyId,
      agentKey: "LMS_OPERATIONS_ASSISTANT",
      name: "LMS Operations Assistant",
      description: "Tracks LMS reviews, live sessions, and learning paths.",
    },
    select: { id: true },
  });

  if (action === "CREATE_LIVE_SESSION") {
    const { title, courseId, scheduledAt, meetingUrl } = body;
    if (!title || !scheduledAt) {
      return formatResponse(false, null, "title and scheduledAt are required", 400);
    }
    const created = await prisma.aIAgentTask.create({
      data: {
        agentId: lmsAgent.id,
        companyId,
        userId: auth.user.id,
        taskType: "LMS_LIVE_SESSION",
        title,
        status: "COMPLETED",
        output: {
          title,
          courseId: courseId || null,
          scheduledAt,
          meetingUrl: meetingUrl || "",
          hostName: auth.user.name || "Instructor",
        },
      },
    });
    return formatResponse(true, created, "Live session scheduled", 201);
  }

  if (action === "CREATE_LEARNING_PATH") {
    const { title, description, courseIds } = body;
    if (!title || !Array.isArray(courseIds) || courseIds.length === 0) {
      return formatResponse(false, null, "title and courseIds array are required", 400);
    }
    const created = await prisma.aIAgentTask.create({
      data: {
        agentId: lmsAgent.id,
        companyId,
        userId: auth.user.id,
        taskType: "LMS_LEARNING_PATH",
        title,
        status: "COMPLETED",
        output: {
          title,
          description: description || "",
          courseIds,
        },
      },
    });
    return formatResponse(true, created, "Learning path created", 201);
  }

  return formatResponse(false, null, "Unsupported action", 400);
});

export const DELETE = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const requestedCompanyId = searchParams.get("companyId");

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Valid id is required", 400);
  }

  const existing = await prisma.aIAgentTask.findUnique({
    where: { id: id! },
    select: { id: true, companyId: true, taskType: true },
  });

  if (!existing || !["LMS_LIVE_SESSION", "LMS_LEARNING_PATH"].includes(existing.taskType || "")) {
    return formatResponse(false, null, "Session or learning path not found", 404);
  }

  const scope = await resolveAuthorizedCompany(auth.user, requestedCompanyId || existing.companyId);
  if (!scope.authorized || scope.companyId !== existing.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status === 200 ? 403 : scope.status);
  }

  try {
    await assertEducationModel(
      existing.companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "Live sessions & learning paths"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      return formatResponse(false, null, err.message || "Education model restriction", err.statusCode);
    }
    throw err;
  }

  await prisma.aIAgentTask.delete({ where: { id: existing.id } });
  return formatResponse(true, { id: existing.id }, "Deleted successfully", 200);
});
