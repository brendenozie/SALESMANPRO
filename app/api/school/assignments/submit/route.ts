import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { studentId, assignmentId, courseId, submissionContent, submissionUrl } = body;

    if (!studentId || !assignmentId || !courseId) {
      return NextResponse.json(
        { success: false, message: "studentId, assignmentId, and courseId are required." },
        { status: 400 }
      );
    }

    // Verify student exists
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, firstName: true, lastName: true },
    });

    if (!student) {
      return NextResponse.json({ success: false, message: "Student record not found." }, { status: 404 });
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
      { success: false, message: error.message || "Failed to submit assignment." },
      { status: 500 }
    );
  }
}

