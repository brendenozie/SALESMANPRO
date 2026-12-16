/**
 * app/api/school/ai/command/route.ts
 *
 * Unified School AI Command Centre API
 * Supports:
 * - GET: Role-aware live context, Teacher's Daily Copilot, School Operations Brief,
 *        Pending Approvals, Recent Tasks, Courses, Grades/Levels, and Fee Arrears.
 * - POST: Natural-language instructions, structured academic/finance/admin operations,
 *         approval execution, and instant PDF export.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolveSchoolActorContext } from "@/lib/school/schoolAuthContext";
import { SchoolOperationsService } from "@/lib/school/schoolOperationsService";
import { generateDocument } from "@/lib/documents/engine";
import { DocumentType } from "@/lib/documents/types";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const url = new URL(req.url);
    const companyId = url.searchParams.get("companyId") || undefined;
    const slug = url.searchParams.get("slug") || undefined;

    const ctx = await resolveSchoolActorContext({
      req,
      companyId,
      slug,
    });

    const [
      courses,
      academicLevels,
      classrooms,
      academicYears,
      terms,
      tasks,
      approvals,
      activities,
      students,
      exams,
    ] = await Promise.all([
      prisma.course.findMany({
        where: {
          companyId: ctx.companyId,
          ...(ctx.role === "TEACHER" && ctx.assignedCourseIds.length > 0
            ? { id: { in: ctx.assignedCourseIds } }
            : {}),
        },
        include: {
          academicLevels: {
            include: { academicLevel: { select: { id: true, name: true } } },
          },
          modules: {
            orderBy: { order: "asc" },
            include: {
              lessons: {
                select: { id: true, title: true, isPublished: true, order: true },
                orderBy: { order: "asc" },
              },
            },
          },
        },
        take: 50,
      }),
      prisma.academicLevel.findMany({
        where: { companyId: ctx.companyId },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.classroom.findMany({
        where: {
          companyId: ctx.companyId,
          ...(ctx.role === "TEACHER" && ctx.assignedClassroomIds.length > 0
            ? { id: { in: ctx.assignedClassroomIds } }
            : {}),
        },
        include: { academicLevel: { select: { id: true, name: true } } },
      }),
      prisma.academicYear.findMany({
        where: { companyId: ctx.companyId },
        orderBy: { startDate: "desc" },
        take: 6,
      }),
      prisma.term.findMany({
        where: { companyId: ctx.companyId },
        orderBy: { startDate: "desc" },
        take: 12,
      }),
      prisma.aIAgentTask.findMany({
        where: {
          companyId: ctx.companyId,
          ...(ctx.role === "TEACHER" ? { userId: ctx.userId || ctx.actorId } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.aIAgentApproval.findMany({
        where: { companyId: ctx.companyId },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.activity.findMany({
        where: { companyId: ctx.companyId, isPublished: true },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      ["SCHOOL_ADMIN", "TEACHER", "FINANCE"].includes(ctx.role)
        ? prisma.student.findMany({
            where: { companyId: ctx.companyId },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              admissionNumber: true,
              currentClass: true,
              academicLevel: true,
              parentId: true,
            },
            orderBy: { firstName: "asc" },
            take: 150,
          })
        : Promise.resolve([]),
      ["SCHOOL_ADMIN", "TEACHER"].includes(ctx.role)
        ? prisma.exam.findMany({
            where: {
              companyId: ctx.companyId,
              ...(ctx.role === "TEACHER" && ctx.assignedCourseIds.length > 0
                ? { courseId: { in: ctx.assignedCourseIds } }
                : {}),
            },
            select: {
              id: true,
              title: true,
              courseId: true,
              academicLevelId: true,
              termId: true,
              isPublished: true,
              totalPoints: true,
            },
            orderBy: { id: "desc" },
            take: 30,
          })
        : Promise.resolve([]),
    ]);

    let teacherBriefing = null;
    let operationsBrief = null;

    if (ctx.role === "SCHOOL_ADMIN" || ctx.role === "TEACHER") {
      teacherBriefing = await SchoolOperationsService.getTeacherDailyBriefing(ctx).catch(
        () => null,
      );
    }
    if (ctx.role === "SCHOOL_ADMIN" || ctx.role === "FINANCE") {
      operationsBrief = await SchoolOperationsService.getSchoolOperationsBrief(ctx).catch(
        () => null,
      );
    }

    return NextResponse.json({
      success: true,
      actor: {
        id: ctx.actorId,
        name: ctx.actorName,
        role: ctx.role,
        companyId: ctx.companyId,
        companySlug: ctx.companySlug,
        companyName: ctx.companyName,
        assignedCourseIds: ctx.assignedCourseIds,
        assignedClassroomIds: ctx.assignedClassroomIds,
      },
      teacherBriefing,
      operationsBrief,
      courses,
      academicLevels,
      classrooms,
      academicYears,
      terms,
      tasks,
      approvals,
      activities,
      students,
      exams,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: "Failed to load School AI Command Centre state.",
      },
      { status: err.statusCode || 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const ctx = await resolveSchoolActorContext({
      req,
      companyId: body.companyId,
      slug: body.slug,
      actorRoleHint: body.actorRoleHint,
      educatorId: body.educatorId,
      educatorLoginCode: body.educatorLoginCode,
    });

    const action = String(body.action || "NATURAL_COMMAND").toUpperCase();

    if (action === "NATURAL_COMMAND") {
      const res = await SchoolOperationsService.executeNaturalLanguageCommand(
        ctx,
        body.instruction || body.prompt || "",
        {
          courseId: body.courseId,
          academicLevelId: body.academicLevelId,
          classroomId: body.classroomId,
          termId: body.termId,
          examId: body.examId,
        },
      );
      return NextResponse.json({ success: true, ...res });
    }

    if (action === "CREATE_LESSON_PLAN") {
      const res = await SchoolOperationsService.createAndSaveLessonPlan(ctx, body);
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "CREATE_SCHEME_OF_WORK") {
      const res = await SchoolOperationsService.generateSchemeOfWork(ctx, body);
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "CREATE_INTERACTIVE_CONCEPT") {
      const res = await SchoolOperationsService.createInteractiveConceptPackage(ctx, body);
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "CREATE_PLAYGROUP_ACTIVITY") {
      const res = await SchoolOperationsService.createPlaygroupActivitySuite(ctx, body);
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "GENERATE_PLAYGROUP_PRAISE") {
      const res = await SchoolOperationsService.generatePlaygroupSubmissionPraise(ctx, body);
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "CREATE_ASSIGNMENT") {
      const res = await SchoolOperationsService.createAndSaveAssignment(ctx, body);
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "CREATE_REMEDIAL_ASSIGNMENT") {
      const res = await SchoolOperationsService.generateRemedialAssignmentForWeakStudents(
        ctx,
        body,
      );
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "CREATE_EXAM") {
      const res = await SchoolOperationsService.createDraftExamWithQuestions(ctx, body);
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "IDENTIFY_ARREARS") {
      const res = await SchoolOperationsService.identifyStudentsWithArrears(ctx, body);
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "STAGE_FEE_INVOICES") {
      const res = await SchoolOperationsService.stageFeeInvoicesForArrears(ctx, body);
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "RESOLVE_AUDIENCE") {
      const res = await SchoolOperationsService.resolveCommunicationAudience(ctx, body);
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "STAGE_COMMUNICATION") {
      const res = await SchoolOperationsService.stageCommunicationDraft(ctx, body);
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "APPROVE_ACTION") {
      const res = await SchoolOperationsService.approvePendingAction(
        ctx,
        body.approvalId,
        body.decision || "APPROVED",
        body.reviewNotes,
      );
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "EXPORT_DOCUMENT_PDF") {
      const docType = (body.documentType || "LESSON_PLAN") as DocumentType;
      const pdfRes = await generateDocument({
        type: docType,
        companyId: ctx.companyId,
        sourceId: body.sourceId || "preview",
        isPreview: Boolean(!body.sourceId || body.sampleData),
        sampleData: body.sampleData,
        sourceOverrides: body.sourceOverrides,
        userId: ctx.userId,
      });

      return NextResponse.json({
        success: true,
        fileName: pdfRes.fileName,
        documentNumber: pdfRes.documentNumber,
        contentType: pdfRes.contentType,
        pdfBase64: pdfRes.buffer.toString("base64"),
      });
    }

    return NextResponse.json(
      { success: false, error: `Unsupported School AI action: ${action}` },
      { status: 400 },
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: "School AI operation failed.",
        code: err.code,
      },
      { status: err.statusCode || 500 },
    );
  }
}

