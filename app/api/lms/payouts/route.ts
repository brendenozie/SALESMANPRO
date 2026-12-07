import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const ALLOWED_LMS_MODELS = ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"] as const;
const payloadSchema = z.object({}).passthrough();

async function ensureLmsAgent(companyId: string) {
  return prisma.aIAgent.upsert({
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
      description: "Tracks LMS reviews, live sessions, learning paths, and instructor payouts.",
    },
    select: { id: true },
  });
}

export const GET = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const { searchParams } = new URL(request.url);
  const scope = await resolveAuthorizedCompany(auth.user, searchParams.get("companyId"));
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  try {
    await assertEducationModel(companyId, [...ALLOWED_LMS_MODELS], "Instructor payouts");
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      return formatResponse(false, null, err.message || "Education model restriction", err.statusCode);
    }
    throw err;
  }

  const [educators, enrollments, payoutTasks, shareTasks] = await Promise.all([
    prisma.educator.findMany({
      where: { user: { companyId } },
      select: {
        id: true,
        user: { select: { name: true, email: true } },
        CourseEducatorAssignment: {
          select: { courseId: true, course: { select: { title: true } } },
        },
      },
    }),
    prisma.courseEnrollment.findMany({
      where: { course: { companyId }, orderId: { not: null } },
      select: { courseId: true, orderId: true },
    }),
    prisma.aIAgentTask.findMany({
      where: { companyId, taskType: "LMS_INSTRUCTOR_PAYOUT" },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.aIAgentTask.findMany({
      where: { companyId, taskType: "LMS_INSTRUCTOR_SHARE_CONFIG" },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  const orderIds = Array.from(new Set(enrollments.map((e) => e.orderId).filter(Boolean))) as string[];
  const orders = orderIds.length
    ? await prisma.customerOrder.findMany({
        where: { companyId, id: { in: orderIds } },
        select: { id: true, status: true, totalFinalPrice: true, totalPrice: true },
      })
    : [];

  const orderById = new Map(orders.map((o) => [o.id, o]));
  const grossByCourseId = new Map<string, number>();
  let totalGross = 0;
  let totalRefundedOrCancelled = 0;

  for (const enr of enrollments) {
    if (!enr.orderId) continue;
    const ord = orderById.get(enr.orderId);
    if (!ord) continue;
    const amt = Number(ord.totalFinalPrice ?? ord.totalPrice ?? 0);
    if (ord.status === "CANCELLED") {
      totalRefundedOrCancelled += amt;
      continue;
    }
    totalGross += amt;
    grossByCourseId.set(enr.courseId, (grossByCourseId.get(enr.courseId) || 0) + amt);
  }

  const shareByEducator = new Map<string, number>();
  for (const st of shareTasks as any[]) {
    const eid = st.output?.educatorId;
    const pct = Number(st.output?.sharePct);
    if (eid && !shareByEducator.has(eid) && !Number.isNaN(pct)) {
      shareByEducator.set(eid, Math.min(100, Math.max(0, pct)));
    }
  }

  const paidByEducator = new Map<string, number>();
  const payouts = (payoutTasks as any[]).map((pt) => {
    const eid = pt.output?.educatorId || "";
    const amount = Number(pt.output?.amount || 0);
    if (eid) {
      paidByEducator.set(eid, (paidByEducator.get(eid) || 0) + amount);
    }
    return {
      id: pt.id,
      educatorId: eid,
      educatorName: pt.output?.educatorName || "Instructor",
      amount,
      reference: pt.output?.reference || "",
      note: pt.output?.note || "",
      createdAt: pt.createdAt.toISOString(),
    };
  });

  const instructorLedger = educators.map((ed) => {
    const sharePct = shareByEducator.get(ed.id) ?? 70;
    const grossRevenue = ed.CourseEducatorAssignment.reduce(
      (sum, a) => sum + (grossByCourseId.get(a.courseId) || 0),
      0
    );
    const earnedShare = Math.round((grossRevenue * sharePct) / 100);
    const totalPaid = Math.round(paidByEducator.get(ed.id) || 0);
    const balanceOwed = Math.max(0, earnedShare - totalPaid);
    return {
      id: ed.id,
      name: ed.user?.name || "Instructor",
      email: ed.user?.email || "",
      coursesCount: ed.CourseEducatorAssignment.length,
      sharePct,
      grossRevenue,
      earnedShare,
      totalPaid,
      balanceOwed,
    };
  });

  return formatResponse(
    true,
    {
      summary: {
        totalGross,
        totalRefundedOrCancelled,
        totalInstructorEarned: instructorLedger.reduce((s, i) => s + i.earnedShare, 0),
        totalPaidOut: instructorLedger.reduce((s, i) => s + i.totalPaid, 0),
      },
      instructors: instructorLedger,
      payouts,
    },
    "Instructor payouts retrieved",
    200
  );
});

export const POST = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const userRole = String(auth.user.role || "").toUpperCase();
  if (!["SUPER_ADMIN", "ADMIN", "FINANCE", "FINANCE_OFFICER"].includes(userRole)) {
    return formatResponse(false, null, "Forbidden: Admin or Finance role required", 403);
  }

  const parsedBody = await parseJsonBody(request, payloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;

  const scope = await resolveAuthorizedCompany(auth.user, body.companyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  try {
    await assertEducationModel(companyId, [...ALLOWED_LMS_MODELS], "Instructor payouts");
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      return formatResponse(false, null, err.message || "Education model restriction", err.statusCode);
    }
    throw err;
  }

  const { action, educatorId } = body;
  if (!isValidObjectId(educatorId)) {
    return formatResponse(false, null, "Valid educatorId is required", 400);
  }

  const educator = await prisma.educator.findFirst({
    where: { id: educatorId, user: { companyId } },
    select: { id: true, user: { select: { name: true } } },
  });
  if (!educator) {
    return formatResponse(false, null, "Instructor not found for this academy", 404);
  }

  const agent = await ensureLmsAgent(companyId);

  if (action === "SET_SHARE") {
    const sharePct = Math.min(100, Math.max(0, Number(body.sharePct)));
    if (Number.isNaN(sharePct)) {
      return formatResponse(false, null, "Valid sharePct (0-100) is required", 400);
    }
    const saved = await prisma.aIAgentTask.create({
      data: {
        agentId: agent.id,
        companyId,
        userId: auth.user.id,
        taskType: "LMS_INSTRUCTOR_SHARE_CONFIG",
        title: `Share ${sharePct}% for ${educator.user?.name || "Instructor"}`,
        status: "COMPLETED",
        output: { educatorId, sharePct },
      },
    });
    return formatResponse(true, saved, "Revenue share updated", 200);
  }

  if (action === "CREATE_PAYOUT") {
    const amount = Number(body.amount);
    if (!amount || amount <= 0) {
      return formatResponse(false, null, "Positive payout amount is required", 400);
    }
    const created = await prisma.aIAgentTask.create({
      data: {
        agentId: agent.id,
        companyId,
        userId: auth.user.id,
        taskType: "LMS_INSTRUCTOR_PAYOUT",
        title: `Payout ${amount} to ${educator.user?.name || "Instructor"}`,
        status: "COMPLETED",
        output: {
          educatorId,
          educatorName: educator.user?.name || "Instructor",
          amount,
          reference: String(body.reference || "").trim(),
          note: String(body.note || "").trim(),
        },
      },
    });
    return formatResponse(true, created, "Instructor payout recorded", 201);
  }

  return formatResponse(false, null, "Unsupported payout action", 400);
});
