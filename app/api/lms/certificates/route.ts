import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import * as crypto from "crypto";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isUnset } from "@/lib/isUnset";

const payloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(async (request: Request, context: any) => {
  const { searchParams } = new URL(request.url);
  const certificateNo = searchParams.get("certificateNo");
  const companyId = searchParams.get("companyId");
  const userId = searchParams.get("userId");

  if (certificateNo) {
    const cert = await prisma.courseCertificate.findUnique({
      where: { certificateNo },
    });
    if (!cert) return formatResponse(false, null, "Certificate not found", 404);
    return formatResponse(true, cert, "Certificate verified", 200);
  }

  const auth = await verifyAuth(request);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  if (!companyId && !userId) {
    return formatResponse(false, null, "companyId, userId, or certificateNo is required", 400);
  }

  if (companyId) {
    const scope = await resolveAuthorizedCompany(auth.user, companyId);
    if (!scope.authorized) {
      return formatResponse(false, null, scope.error || "Forbidden", scope.status);
    }
  }

  const certs = await prisma.courseCertificate.findMany({
    where: {
      ...(companyId ? { companyId } : {}),
      ...(userId ? { userId } : {}),
      AND: isUnset("revokedAt"),
    },
    orderBy: { issuedAt: "desc" },
    take: 100,
  });

  return formatResponse(true, certs, "Certificates fetched", 200);
});

export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = { success: Boolean(context?.user?.id), user: context?.user as any, error: "Unauthorized" };
  if (!auth.success || !auth.user?.id) return formatResponse(false, null, "Authentication required", 401);
  const parsedBody = await parseJsonBody(request, payloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const requestedCompanyId = context.companyId || context.user?.companyId || body.companyId;
  const scope = await resolveAuthorizedCompany(auth.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;
  const {
    courseId, enrollmentId, userId, studentId, recipientName, courseTitle, adminOverride } = body;

  if (!courseId || !recipientName || !courseTitle) {
    return formatResponse(
      false,
      null,
      "courseId, recipientName, and courseTitle are required",
      400
    );
  }

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "Course certificates"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      const modelErrorMsg = err.message || "Education model restriction";
      return formatResponse(false, null, modelErrorMsg, err.statusCode);
    }
    throw err;
  }

  const targetUserId = userId || auth.user?.id;

  // Server-side completion verification: cannot issue a certificate unless completed
  const enrollment = await prisma.courseEnrollment.findFirst({
    where: {
      courseId,
      companyId,
      ...(enrollmentId
        ? { id: enrollmentId }
        : {
            OR: [
              ...(targetUserId ? [{ userId: targetUserId }] : []),
              ...(studentId ? [{ studentId }] : []),
            ],
          }),
    },
  });

  const totalLessons = await prisma.lesson.count({
    where: { module: { courseId } },
  });

  const completedLessons = targetUserId
    ? await prisma.userProgress.count({
        where: {
          userId: targetUserId,
          companyId,
          progressPercentage: { gte: 100 },
          lesson: { module: { courseId } },
        },
      })
    : 0;

  const isCompletedByEnrollment =
    !!enrollment && (enrollment.status === "COMPLETED" || enrollment.progress >= 100);
  const isCompletedByLessons = totalLessons > 0 && completedLessons >= totalLessons;

  const callerRole = String(auth.user?.role || "").toUpperCase();
  const canAdminOverride = Boolean(adminOverride) && ["SUPER_ADMIN", "ADMIN", "EDUCATOR", "TEACHER", "TUTOR", "LECTURER"].includes(callerRole);

  if (!isCompletedByEnrollment && !isCompletedByLessons && !canAdminOverride) {
    return formatResponse(
      false,
      { completedLessons, totalLessons, enrollmentProgress: enrollment?.progress ?? 0 },
      "Course completion requirements not met. Complete all lessons before issuing a certificate.",
      403
    );
  }

  // Gate on published QUIZ assessments if the course has any
  const requiredQuizzes = await prisma.courseAssignment.findMany({
    where: { courseId, type: "QUIZ", status: "Published" },
    select: { id: true, title: true, maxGrade: true },
    take: 100,
  });

  if (requiredQuizzes.length > 0 && targetUserId) {
    const linkedStudent = await prisma.student.findFirst({
      where: { userId: targetUserId, companyId },
      select: { id: true },
    });
    const effectiveStudentId = studentId || linkedStudent?.id;
    const submissions = effectiveStudentId
      ? await prisma.assignmentSubmission.findMany({
          where: {
            studentId: effectiveStudentId,
            assignmentId: { in: requiredQuizzes.map((q) => q.id) },
          },
          select: { assignmentId: true, grade: true },
          take: 200,
        })
      : [];

    const subMap = new Map(submissions.map((s) => [s.assignmentId, s.grade ?? 0]));
    const unpassed = requiredQuizzes.filter((q) => {
      const passingMark = (q.maxGrade || 100) * 0.5;
      return (subMap.get(q.id) ?? -1) < passingMark;
    });

    if (unpassed.length > 0) {
      return formatResponse(
        false,
        { unpassedQuizzes: unpassed.map((q) => q.title) },
        `Complete and pass all required quizzes (${unpassed.map((q) => q.title).join(", ")}) before claiming your certificate.`,
        403
      );
    }
  }

  // Prevent duplicate active certificates for the same learner + course
  const existingCert = await prisma.courseCertificate.findFirst({
    where: {
      companyId,
      courseId,
      AND: isUnset("revokedAt"),
      OR: [
        ...(targetUserId ? [{ userId: targetUserId }] : []),
        ...(studentId ? [{ studentId }] : []),
      ],
    },
  });

  if (existingCert) {
    return formatResponse(true, existingCert, "Certificate already issued", 200);
  }

  const certificateNo = `CERT-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const created = await prisma.courseCertificate.create({
    data: {
      certificateNo,
      companyId,
      courseId,
      enrollmentId: enrollment?.id || enrollmentId || null,
      userId: targetUserId || null,
      studentId: studentId || null,
      recipientName,
      courseTitle,
    },
  });

  return formatResponse(true, created, "Certificate issued", 201);
});

export const DELETE = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const callerRole = String(auth.user.role || "").toUpperCase();
  if (!["SUPER_ADMIN", "ADMIN", "EDUCATOR", "TEACHER", "TUTOR", "LECTURER"].includes(callerRole)) {
    return formatResponse(false, null, "Forbidden: Admin or Instructor role required", 403);
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Valid certificate id is required", 400);
  }

  const existing = await prisma.courseCertificate.findUnique({
    where: { id: id! },
    select: { id: true, companyId: true },
  });
  if (!existing) {
    return formatResponse(false, null, "Certificate not found", 404);
  }

  const scope = await resolveAuthorizedCompany(auth.user, existing.companyId);
  if (!scope.authorized) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }

  const revoked = await prisma.courseCertificate.update({
    where: { id: existing.id },
    data: { revokedAt: new Date() },
  });

  return formatResponse(true, revoked, "Certificate revoked", 200);
});
