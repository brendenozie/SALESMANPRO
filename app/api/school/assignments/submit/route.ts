import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json(
        { success: false, message: auth.error || "Authentication required to submit homework." },
        { status: 401 }
      );
    }

    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { studentId, assignmentId, courseId, submissionContent, submissionUrl } = body;

    if (!studentId || !assignmentId || !courseId) {
      return NextResponse.json(
        { success: false, message: "studentId, assignmentId, and courseId are required." },
        { status: 400 }
      );
    }

    // Verify student exists and belongs to the authenticated user (or authorized staff)
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, userId: true, companyId: true, firstName: true, lastName: true },
    });

    if (!student) {
      return NextResponse.json({ success: false, message: "Student record not found." }, { status: 404 });
    }

    const userRole = (auth.user.role || "").toUpperCase();
    const isStaff = ["SUPER_ADMIN", "ADMIN", "PRINCIPAL", "HEAD_TEACHER", "TEACHER", "EDUCATOR"].includes(userRole);
    if (!isStaff && student.userId && student.userId !== auth.user.id) {
      return NextResponse.json(
        { success: false, message: "Forbidden: You can only submit assignments for your own student profile." },
        { status: 403 }
      );
    }
    if (isStaff && auth.user.companyId && student.companyId && student.companyId !== auth.user.companyId && userRole !== "SUPER_ADMIN") {
      return NextResponse.json(
        { success: false, message: "Forbidden: Cross-tenant assignment submission blocked." },
        { status: 403 }
      );
    }

    // Upsert submission
    const existing = await prisma.assignmentSubmission.findFirst({
      where: {
        studentId,
        assignmentId,
      },
    });

    let submission;
    if (existing) {
      submission = await prisma.assignmentSubmission.update({
        where: { id: existing.id },
        data: {
          submissionContent: submissionContent || existing.submissionContent,
          submissionUrl: submissionUrl || existing.submissionUrl,
          submittedAt: new Date(),
        },
      });
    } else {
      submission = await prisma.assignmentSubmission.create({
        data: {
          studentId,
          assignmentId,
          courseId,
          submissionContent: submissionContent || "Completed homework submitted via Student Portal.",
          submissionUrl: submissionUrl || null,
          submittedAt: new Date(),
        },
      });
    }

    return NextResponse.json({
      success: true,
      message: `Homework successfully submitted by ${student.firstName}.`,
      data: submission,
    });
  } catch (error: any) {
    console.error("[HOMEWORK_SUBMISSION_ERROR]", error);
    return NextResponse.json(
      { success: false, message: "Failed to submit assignment." },
      { status: 500 }
    );
  }
}

