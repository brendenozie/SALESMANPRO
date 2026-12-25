import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { courseScope, findEnrolment, LMS_MANAGE, LMS_MODELS, LmsError, requireCourseAccess, staffAccess, staffCourse } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";
import { issueCertificate, recountProgress } from "@/lib/lms/progress";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isUnset } from "@/lib/isUnset";

const payloadSchema = z.object({
  courseId: z.string(),
  companyId: z.string().optional().nullable(),
  userId: z.string().optional().nullable(),
  recipientName: z.string().max(200).optional().nullable(),
  recipientEmail: z.string().max(200).optional().nullable(),
  adminOverride: z.boolean().optional(),
}).passthrough();

export const GET = withApiHandler(async (request: Request) =>
  answer(async () => {
    const { searchParams } = new URL(request.url);
    const certificateNo = searchParams.get("certificateNo");
    const companyId = searchParams.get("companyId");

    // Anyone may check a certificate they were shown. They learn what is printed on it and nothing more.
    if (certificateNo) {
      const cert = await prisma.courseCertificate.findUnique({
        where: { certificateNo: certificateNo.trim().toUpperCase() },
        select: { certificateNo: true, recipientName: true, courseTitle: true, issuedAt: true, revokedAt: true },
      });
      if (!cert || cert.revokedAt) return formatResponse(false, null, "Certificate not found or revoked", 404);
      return formatResponse(true, cert, "Certificate verified", 200);
    }

    const user = (await verifyAuth(request)).user;
    if (!user?.id) throw new LmsError("Please sign in", 401);
    const auth = companyId ? await staffAccess(user, companyId) : null;
    const scope = auth ? await courseScope(auth, companyId!) : {};
    const mine = auth
      ? Object.keys(scope).length
        ? { courseId: { in: (await prisma.course.findMany({ where: { AND: [{ companyId: companyId! }, scope] }, select: { id: true } })).map((c) => c.id) } }
        : {}
      : { userId: user.id };
    const certs = await prisma.courseCertificate.findMany({
      where: { ...(companyId && isValidObjectId(companyId) ? { companyId } : {}), ...mine, AND: isUnset("revokedAt") },
      orderBy: { issuedAt: "desc" },
      take: 100,
    });
    return formatResponse(true, certs, "Certificates fetched", 200);
  }),
  // The route policy file asks for a sign-in on this address, which its other methods need.
  { requireAuth: false, routeAccess: { skipPolicyCheck: true } },
);

export const POST = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsed = await parseJsonBody(request, payloadSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;

    // Issued by the academy to a named person, whether or not they studied here online.
    if (body.adminOverride) {
      const course = isValidObjectId(body.courseId) ? await prisma.course.findUnique({ where: { id: body.courseId }, select: { companyId: true } }) : null;
      if (!course) throw new LmsError("Course not found", 404);
      const auth = await staffAccess(context.user, course.companyId, LMS_MANAGE);
      if (!auth) throw new LmsError("Forbidden: Admin or Instructor role required", 403);
      await assertEducationModel(course.companyId, [...LMS_MODELS], "Course certificates");
      await staffCourse(auth, course.companyId, body.courseId);
      const email = body.recipientEmail?.trim().toLowerCase();
      const learner = email
        ? await prisma.user.findUnique({ where: { email }, select: { id: true } })
        : isValidObjectId(body.userId) ? { id: body.userId! } : null;
      const enrollment = learner ? await findEnrolment(learner.id, body.courseId) : null;
      if ((email || body.userId) && !enrollment) throw new LmsError("That person is not enrolled in this course.", 404);
      const { certificate, created } = await issueCertificate({
        companyId: course.companyId, courseId: body.courseId, userId: learner?.id, studentId: enrollment?.studentId, enrollmentId: enrollment?.id, recipientName: body.recipientName || undefined, byStaff: true,
      });
      return formatResponse(true, certificate, created ? "Certificate issued" : "Certificate already issued", created ? 201 : 200);
    }

    // Claimed by the learner. Name, course and completion come from our records.
    const access = await requireCourseAccess(context.user, body.courseId);
    await assertEducationModel(access.course.companyId, [...LMS_MODELS], "Course certificates");
    const tally = await recountProgress(access, context.user.id);
    const approved = tally.enrollment?.status === "COMPLETED"; // marked complete by the academy
    if (!tally.enrollment || (!tally.finished && !approved)) {
      throw new LmsError(
        tally.missingQuizzes.length
          ? `Pass all required quizzes (${tally.missingQuizzes.join(", ")}) before claiming your certificate.`
          : "Course completion requirements not met. Complete all lessons before claiming your certificate.",
        403,
        { completedLessons: tally.completedLessons, totalLessons: tally.totalLessons, unpassedQuizzes: tally.missingQuizzes },
      );
    }
    const { certificate, created } = await issueCertificate({
      companyId: access.course.companyId, courseId: access.course.id, userId: context.user.id, studentId: tally.enrollment.studentId, enrollmentId: tally.enrollment.id,
    });
    return formatResponse(true, certificate, created ? "Certificate issued" : "Certificate already issued", created ? 201 : 200);
  }),
);

export const DELETE = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const id = new URL(request.url).searchParams.get("id");
    const existing = isValidObjectId(id) ? await prisma.courseCertificate.findUnique({ where: { id: id! }, select: { id: true, companyId: true, courseId: true } }) : null;
    const auth = existing ? await staffAccess(context.user, existing.companyId, LMS_MANAGE) : null;
    if (!existing || !auth) throw new LmsError("Certificate not found", 404);
    await staffCourse(auth, existing.companyId, existing.courseId);
    const revoked = await prisma.courseCertificate.update({ where: { id: existing.id }, data: { revokedAt: new Date() } });
    return formatResponse(true, revoked, "Certificate revoked", 200);
  }),
);
