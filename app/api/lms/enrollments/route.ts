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

export const GET = withApiHandler(async (request: Request) => {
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
    await assertEducationModel(companyId, [...ALLOWED_LMS_MODELS], "Enrolments console");
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      return formatResponse(false, null, err.message || "Education model restriction", err.statusCode);
    }
    throw err;
  }

  const courseId = searchParams.get("courseId");
  const status = searchParams.get("status");

  const enrollments = await prisma.courseEnrollment.findMany({
    where: {
      course: { companyId },
      ...(courseId && isValidObjectId(courseId) ? { courseId } : {}),
      ...(status && ["ENROLLED", "COMPLETED", "DROPPED"].includes(status) ? { status: status as any } : {}),
    },
    orderBy: { enrolledAt: "desc" },
    take: 500,
    select: {
      id: true,
      courseId: true,
      userId: true,
      studentId: true,
      consumerId: true,
      orderId: true,
      progress: true,
      lessonsCompleted: true,
      status: true,
      enrolledAt: true,
      course: { select: { id: true, title: true, code: true, price: true } },
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          contactEmail: true,
          user: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });

  const orderIds = Array.from(new Set(enrollments.map((e) => e.orderId).filter(Boolean))) as string[];
  const userIds = Array.from(new Set(enrollments.map((e) => e.userId).filter(Boolean))) as string[];

  const [orders, users] = await Promise.all([
    orderIds.length > 0
      ? prisma.customerOrder.findMany({
          where: { companyId, id: { in: orderIds } },
          select: { id: true, status: true, paymentStatus: true, totalFinalPrice: true, totalPrice: true },
        })
      : Promise.resolve([]),
    userIds.length > 0
      ? prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, email: true },
        })
      : Promise.resolve([]),
  ]);

  const orderById = new Map(orders.map((o) => [o.id, o]));
  const userById = new Map(users.map((u) => [u.id, u]));

  const mapped = enrollments.map((e) => {
    const linkedUser = e.userId ? userById.get(e.userId) : null;
    const learnerName =
      e.student?.user?.name ||
      `${e.student?.firstName || ""} ${e.student?.lastName || ""}`.trim() ||
      linkedUser?.name ||
      "Online Learner";
    const learnerEmail =
      e.student?.user?.email ||
      e.student?.contactEmail ||
      linkedUser?.email ||
      "";
    const order = e.orderId ? orderById.get(e.orderId) : null;

    return {
      id: e.id,
      courseId: e.courseId,
      courseTitle: e.course?.title || "Course",
      courseCode: e.course?.code || "",
      coursePrice: Number(e.course?.price || 0),
      userId: e.userId || e.student?.user?.id || null,
      learnerName,
      learnerEmail,
      progress: Number(e.progress || 0),
      lessonsCompleted: Number(e.lessonsCompleted || 0),
      status: e.status,
      enrolledAt: e.enrolledAt.toISOString(),
      orderId: e.orderId || null,
      paymentStatus: order?.paymentStatus || (Number(e.course?.price || 0) === 0 ? "FREE" : "MANUAL"),
      orderAmount: order ? Number(order.totalFinalPrice ?? order.totalPrice ?? 0) : 0,
    };
  });

  return formatResponse(true, mapped, "Enrolments retrieved", 200);
});

export const POST = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const parsedBody = await parseJsonBody(request, payloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const scope = await resolveAuthorizedCompany(auth.user, body.companyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  const userRole = (auth.user.role || "").toUpperCase();
  if (!["SUPER_ADMIN", "ADMIN", "EDUCATOR", "TEACHER", "TUTOR", "LECTURER"].includes(userRole)) {
    return formatResponse(false, null, "Forbidden: Admin or Instructor role required", 403);
  }

  try {
    await assertEducationModel(companyId, [...ALLOWED_LMS_MODELS], "Manual enrolment");
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      return formatResponse(false, null, err.message || "Education model restriction", err.statusCode);
    }
    throw err;
  }

  const { courseId, email } = body;
  if (!isValidObjectId(courseId) || !email || typeof email !== "string") {
    return formatResponse(false, null, "Valid courseId and learner email are required", 400);
  }

  const course = await prisma.course.findFirst({
    where: { id: courseId, companyId },
    select: { id: true, title: true },
  });
  if (!course) {
    return formatResponse(false, null, "Course not found for this academy", 404);
  }

  const cleanEmail = email.trim().toLowerCase();
  const targetUser = await prisma.user.findUnique({
    where: { email: cleanEmail },
    select: { id: true, name: true, email: true },
  });

  if (!targetUser) {
    return formatResponse(false, null, `No registered user found with email ${cleanEmail}`, 404);
  }

  const existing = await prisma.courseEnrollment.findFirst({
    where: { companyId, courseId, userId: targetUser.id },
  });

  if (existing) {
    const reactivated = await prisma.courseEnrollment.update({
      where: { id: existing.id },
      data: { status: "ENROLLED" },
    });
    return formatResponse(true, reactivated, "Learner enrolment reactivated", 200);
  }

  const created = await prisma.courseEnrollment.create({
    data: {
      companyId,
      courseId,
      userId: targetUser.id,
      status: "ENROLLED",
      progress: 0,
      lessonsCompleted: 0,
    },
  });

  await prisma.notification
    .create({
      data: {
        companyId,
        eventType: "COURSE_ENROLMENT",
        resourceType: "course",
        resourceId: courseId,
        title: `Enrolled in ${course.title}`,
        message: `You have been enrolled in "${course.title}". Start learning anytime from your dashboard.`,
        recipients: {
          create: { userId: targetUser.id },
        },
      },
    })
    .catch(() => null);

  return formatResponse(true, created, "Learner enrolled successfully", 201);
});

export const PATCH = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const parsedBody = await parseJsonBody(request, payloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;

  const { id, status, resetProgress, nudge } = body;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Valid enrollment id is required", 400);
  }

  const existing = await prisma.courseEnrollment.findUnique({
    where: { id },
    include: { course: { select: { id: true, companyId: true, title: true } } },
  });
  if (!existing || !existing.course?.companyId) {
    return formatResponse(false, null, "Enrollment not found", 404);
  }

  const scope = await resolveAuthorizedCompany(auth.user, existing.course.companyId);
  if (!scope.authorized) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }

  if (nudge) {
    if (existing.userId) {
      await prisma.notification
        .create({
          data: {
            companyId: existing.course.companyId,
            eventType: "COURSE_REMINDER",
            resourceType: "course",
            resourceId: existing.course.id,
            title: `Continue learning: ${existing.course.title}`,
            message: `You are currently at ${existing.progress}% in "${existing.course.title}". Jump back in to complete your next lesson!`,
            recipients: {
              create: { userId: existing.userId },
            },
          },
        })
        .catch(() => null);
    }
    return formatResponse(true, { nudged: true }, "Re-engagement reminder sent", 200);
  }

  const updateData: any = {};
  if (resetProgress) {
    updateData.progress = 0;
    updateData.lessonsCompleted = 0;
    updateData.status = "ENROLLED";
  } else if (status && ["ENROLLED", "COMPLETED", "DROPPED"].includes(status)) {
    updateData.status = status;
    if (status === "COMPLETED") {
      updateData.progress = 100;
    }
  }

  const updated = await prisma.courseEnrollment.update({
    where: { id: existing.id },
    data: updateData,
  });

  return formatResponse(true, updated, "Enrollment updated", 200);
});

export const DELETE = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Valid enrollment id is required", 400);
  }

  const existing = await prisma.courseEnrollment.findUnique({
    where: { id: id! },
    include: { course: { select: { companyId: true } } },
  });
  if (!existing || !existing.course?.companyId) {
    return formatResponse(false, null, "Enrollment not found", 404);
  }

  const scope = await resolveAuthorizedCompany(auth.user, existing.course.companyId);
  if (!scope.authorized) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }

  await prisma.courseEnrollment.delete({ where: { id: existing.id } });
  return formatResponse(true, { id: existing.id }, "Learner un-enrolled", 200);
});
