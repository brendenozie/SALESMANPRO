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
import prisma from "@/server/db/prismadb";
import { resolveSchoolActorContext, SchoolActorContext, SchoolAuthorizationError } from "@/lib/school/schoolAuthContext";
import {
  StudentLearningCompanionService,
  StudentLearningMode,
} from "@/lib/school/studentLearningCompanionService";
import { recordActivityOutcome } from "@/lib/learning-engine/engagementAndMasteryService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
/** The pupil a request is about. Staff name one of theirs; a pupil is always themselves. */
async function ensureTargetStudentId(
  ctx: SchoolActorContext,
  explicitStudentId?: string
): Promise<string | undefined> {
  if (ctx.role === "STUDENT") return ctx.studentId;
  if (explicitStudentId) {
    const pupil = await prisma.student.findFirst({
      where: { id: explicitStudentId, companyId: ctx.companyId },
      select: { id: true },
    });
    if (pupil && (ctx.role !== "PARENT" || ctx.linkedChildIds.includes(pupil.id))) return pupil.id;
  }
  throw new SchoolAuthorizationError("Choose a pupil you are allowed to help.", 403);
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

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

    const targetStudentId = await ensureTargetStudentId(ctx, studentId);
    const profile = await StudentLearningCompanionService.getStudentLearningProfile(
      ctx,
      targetStudentId,
    );

    return NextResponse.json({
      success: true,
      profile,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: "Failed to load Student Learning Companion." },
      { status: err.statusCode || 500 },
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    const ctx = await resolveSchoolActorContext({
      req,
      slug,
      companyId: body.companyId,
      studentId: body.studentId,
      admissionNumber: body.admissionNumber,
      studentLoginCode: body.loginCode,
      actorRoleHint: body.studentId || body.admissionNumber ? "STUDENT" : undefined,
    });

    const targetStudentId = await ensureTargetStudentId(ctx, body.studentId);
    const action = String(body.action || "INTERACT").toUpperCase();

    if (action === "EVALUATE_ANSWER") {
      const result = await StudentLearningCompanionService.evaluateStudentExerciseAnswer(ctx, {
        studentId: targetStudentId,
        subject: body.subject || "Mathematics",
        topic: body.topic || "Fractions",
        question: body.question || "",
        selectedAnswer: body.selectedAnswer || "",
        correctAnswer: body.correctAnswer || "",
        explanation: body.explanation,
      });

      if (ctx.userId) {
        await recordActivityOutcome({
          companyId: ctx.companyId,
          userId: ctx.userId,
          contextType: "SCHOOL",
          activity: {
            id: `companion-${body.subject || "math"}-${body.topic || "topic"}`,
            title: `${body.subject || "Subject"}: ${body.topic || "Topic"}`,
            topic: `${body.subject || "Subject"} — ${body.topic || "Topic"}`,
            type: "MULTIPLE_CHOICE",
            points: 15,
            payload: {
              question: body.question || "",
              options: [body.correctAnswer || "Correct", body.selectedAnswer || "Selected"],
              correctIndex: 0,
            },
          },
          response: { selectedIndex: result.isCorrect ? 0 : 1 },
        }).catch(() => { });
      }

      return NextResponse.json({ success: true, ...result });
    }

    if (action === "GENERATE_TOPIC_NOTES") {
      const result = await StudentLearningCompanionService.generateTopicStudyNotes(ctx, {
        studentId: targetStudentId,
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
        studentId: targetStudentId,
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
      studentId: targetStudentId,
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
      { success: false, error: err.code === "ASSESSMENT_UNAVAILABLE" ? err.message : "Student AI Learning Companion error." },
      { status: err.statusCode || 500 },
    );
  }
}

