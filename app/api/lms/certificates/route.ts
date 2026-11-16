import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import * as crypto from "crypto";

export const GET = withApiHandler(async (request: Request) => {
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

  const certs = await prisma.courseCertificate.findMany({
    where: {
      ...(companyId ? { companyId } : {}),
      ...(userId ? { userId } : {}),
      revokedAt: null,
    },
    orderBy: { issuedAt: "desc" },
  });

  return formatResponse(true, certs, "Certificates fetched", 200);
});

export const POST = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const body = await request.json();
  const { companyId, courseId, enrollmentId, userId, studentId, recipientName, courseTitle } = body;

  if (!companyId || !courseId || !recipientName || !courseTitle) {
    return formatResponse(
      false,
      null,
      "companyId, courseId, recipientName, and courseTitle are required",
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
      return formatResponse(false, null, err.message, err.statusCode);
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

  if (!isCompletedByEnrollment && !isCompletedByLessons) {
    return formatResponse(
      false,
      { completedLessons, totalLessons, enrollmentProgress: enrollment?.progress ?? 0 },
      "Course completion requirements not met. Complete all lessons before issuing a certificate.",
      403
    );
  }

  // Prevent duplicate active certificates for the same learner + course
  const existingCert = await prisma.courseCertificate.findFirst({
    where: {
      companyId,
      courseId,
      revokedAt: null,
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
