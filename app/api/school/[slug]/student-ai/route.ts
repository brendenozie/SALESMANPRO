/**
 * app/api/school/[slug]/student-ai/route.ts
 *
 * Student AI Learning Companion Endpoint.
 * Supports:
 * - GET: Student gamification profile, adaptive recommendations, and published Play Hub activities.
 * - POST: Interactive learning across 9 modes (TEACH_ME, PRACTICE, QUIZ_ME, CHALLENGE_ME,
 *         REVISE_WITH_ME, TELL_ME_A_STORY, SHOW_ME, READ_WITH_ME, EXPLORE) + exercise evaluation.
 */

import { NextRequest, NextResponse } from "next/server";
import { resolveSchoolActorContext } from "@/lib/school/schoolAuthContext";
import {
  StudentLearningCompanionService,
  StudentLearningMode,
} from "@/lib/school/studentLearningCompanionService";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await params;
    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId") || undefined;
    const admissionNumber = url.searchParams.get("admissionNumber") || undefined;
    const loginCode = url.searchParams.get("loginCode") || undefined;

    const ctx = await resolveSchoolActorContext({
      req,
      slug,
      studentId,
      admissionNumber,
      studentLoginCode: loginCode,
      actorRoleHint: studentId || admissionNumber ? "STUDENT" : undefined,
    });

    const profile = await StudentLearningCompanionService.getStudentLearningProfile(
      ctx,
      studentId || ctx.studentId,
    );

    return NextResponse.json({
      success: true,
      profile,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to load Student Learning Companion." },
      { status: err.statusCode || 500 },
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await params;
    const body = await req.json();

    const ctx = await resolveSchoolActorContext({
      req,
      slug,
      companyId: body.companyId,
      studentId: body.studentId,
      admissionNumber: body.admissionNumber,
      studentLoginCode: body.loginCode,
      actorRoleHint: body.studentId || body.admissionNumber ? "STUDENT" : undefined,
    });

    const action = String(body.action || "INTERACT").toUpperCase();

    if (action === "EVALUATE_ANSWER") {
      const result = await StudentLearningCompanionService.evaluateStudentExerciseAnswer(ctx, {
        studentId: body.studentId || ctx.studentId,
        subject: body.subject || "Mathematics",
        topic: body.topic || "Fractions",
        question: body.question || "",
        selectedAnswer: body.selectedAnswer || "",
        correctAnswer: body.correctAnswer || "",
        explanation: body.explanation,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (action === "GENERATE_TOPIC_NOTES") {
      const result = await StudentLearningCompanionService.generateTopicStudyNotes(ctx, {
        studentId: body.studentId || ctx.studentId,
        courseId: body.courseId,
        lessonId: body.lessonId,
        subject: body.subject || "Mathematics",
        topic: body.topic || "Fractions & Equivalent Parts",
        gradeLevel: body.gradeLevel,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (action === "COMPLETE_ASSESSMENT") {
      const result = await StudentLearningCompanionService.completeInteractiveAssessment(ctx, {
        studentId: body.studentId || ctx.studentId,
        assessmentType: body.assessmentType || "LESSON_TOPIC_QUIZ",
        courseId: body.courseId,
        lessonId: body.lessonId,
        assignmentId: body.assignmentId,
        examId: body.examId,
        subject: body.subject || "Mathematics",
        topic: body.topic || "Topic Assessment",
        questions: body.questions || [],
        studentAnswers: body.studentAnswers || {},
      });
      return NextResponse.json({ success: true, ...result });
    }

    const result = await StudentLearningCompanionService.interactWithCompanion(ctx, {
      studentId: body.studentId || ctx.studentId,
      mode: (body.mode || "TEACH_ME") as StudentLearningMode,
      subject: body.subject || "Mathematics",
      topic: body.topic || "Fractions",
      questionOrPrompt: body.questionOrPrompt || body.prompt,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Student AI Learning Companion error." },
      { status: err.statusCode || 500 },
    );
  }
}

