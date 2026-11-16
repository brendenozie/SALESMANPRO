import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";

export const GET = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get("companyId");
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "Live sessions & learning paths"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      return formatResponse(false, null, err.message, err.statusCode);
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

export const POST = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const userRole = (auth.user.role || "").toUpperCase();
  if (!["SUPER_ADMIN", "ADMIN", "EDUCATOR", "TEACHER", "TUTOR", "LECTURER"].includes(userRole)) {
    return formatResponse(false, null, "Forbidden: Instructor or Admin role required", 403);
  }

  const body = await request.json();
  const { companyId, action } = body;

  if (!companyId || !action) {
    return formatResponse(false, null, "companyId and action are required", 400);
  }

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "Live sessions & learning paths"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      return formatResponse(false, null, err.message, err.statusCode);
    }
    throw err;
  }

  if (action === "CREATE_LIVE_SESSION") {
    const { title, courseId, scheduledAt, meetingUrl } = body;
    if (!title || !scheduledAt) {
      return formatResponse(false, null, "title and scheduledAt are required", 400);
    }
    const created = await prisma.aIAgentTask.create({
      data: {
        companyId,
        userId: auth.user.id,
        taskType: "LMS_LIVE_SESSION",
        prompt: title,
        status: "COMPLETED",
        result: {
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
        companyId,
        userId: auth.user.id,
        taskType: "LMS_LEARNING_PATH",
        prompt: title,
        status: "COMPLETED",
        result: {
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
