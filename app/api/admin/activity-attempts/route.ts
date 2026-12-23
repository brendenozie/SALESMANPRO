/**
 * /api/admin/activity-attempts
 *
 * GET  — Retrieve attempts (teacher views student progress, parent views child's, student views earned stars)
 * POST — Student records an attempt / marks activity as complete (drawing saved, puzzle solved, story read, song sung)
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import {
  adaptLegacyActivityToUniversal,
  evaluateLearningActivity,
} from "@/lib/learning-engine/activityEngine";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

// ── GET ──────────────────────────────────────────────────────────────────────
export const GET = withApiHandler(
  async (request: NextRequest, context) => {
    const { searchParams } = new URL(request.url);
    let companyId = searchParams.get("companyId");
    const companySlug = searchParams.get("companySlug") || searchParams.get("schoolSlug");
    const studentId = searchParams.get("studentId");
    const activityAssignmentId = searchParams.get("activityAssignmentId");
    const activityId = searchParams.get("activityId");
    const completedOnly = searchParams.get("completedOnly") === "true";

    if (!companyId && companySlug) {
      const comp = await findCompanyCached(companySlug);
      if (comp) companyId = comp.id;
    }

    companyId = context.companyId || context.user?.companyId || companyId;

    if (!companyId) {
      return formatResponse(false, null, "companyId or companySlug is required", 400);
    }

    const where: Record<string, unknown> = { companyId };
    if (studentId && isValidObjectId(studentId)) where.studentId = studentId;
    if (activityAssignmentId && isValidObjectId(activityAssignmentId)) {
      where.activityAssignmentId = activityAssignmentId;
    }
    if (completedOnly) where.isCompleted = true;

    if (activityId) {
      let resolvedActId = activityId;
      if (!isValidObjectId(activityId)) {
        const allActs = await prisma.activity.findMany({
          where: { companyId },
          select: { id: true, content: true, title: true },
          take: 200,
        });
        const matched = allActs.find(
          (a) => a.id === activityId || (a.content as any)?.slug === activityId || a.title.toLowerCase().includes(activityId.toLowerCase())
        );
        if (matched) resolvedActId = matched.id;
      }
      if (isValidObjectId(resolvedActId)) {
        where.activityAssignment = { activityId: resolvedActId };
      }
    }

    const attempts = await prisma.activityAttempt.findMany({
      where,
      include: {
        student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } },
        activityAssignment: {
          include: {
            activity: {
              select: {
                id: true,
                title: true,
                description: true,
                durationMins: true,
                activityType: { select: { name: true, slug: true, icon: true, color: true } },
              },
            },
          },
        },
        mediaAsset: { select: { id: true, url: true, thumbnailUrl: true, type: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });

    // Compute student aggregate stats (stars, completed modules, badges)
    const completedCount = attempts.filter((a) => a.isCompleted).length;
    const totalStars = attempts.reduce((acc, att) => {
      const earned = (att.data as any)?.starsEarned ?? (att.isCompleted ? 2 : 1);
      return acc + (typeof earned === "number" ? earned : 2);
    }, 0);

    return formatResponse(
      true,
      {
        attempts,
        summary: {
          totalAttempts: attempts.length,
          completedCount,
          totalStars: Math.max(totalStars, 6), // Starter baseline
        },
      },
      "Activity attempts retrieved",
      200
    );
  },
  { requireAuth: true, requireRateLimit: true }
);

// ── POST ─────────────────────────────────────────────────────────────────────
export const POST = withApiHandler(
  async (request: NextRequest, context) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    let {
      companyId,
      companySlug,
      schoolSlug,
      activityAssignmentId,
      activityId,
      activitySlug,
      studentId,
      data,         // flexible: drawing snapshots, puzzle score, chosen scenarios
      mediaAssetId, // e.g. drawing saved as media asset
      isCompleted,
      teacherNote,
    } = body;

    // Resolve companyId if passed by slug
    const targetSlug = companySlug || schoolSlug;
    if (!companyId && targetSlug) {
      const comp = await findCompanyCached(targetSlug);
      if (comp) companyId = comp.id;
    }

    if (!companyId && context.user?.companyId) {
      companyId = context.user.companyId;
    }

    let userId = context.user?.id;

    // Normalize and guard activityAssignmentId if passed a string slug
    if (activityAssignmentId && !isValidObjectId(activityAssignmentId)) {
      if (!activityId) activityId = activityAssignmentId;
      activityAssignmentId = null;
    }

    if (activitySlug && !activityId) {
      activityId = activitySlug;
    }

    // Resolve the real Activity record from DB
    let activityRecord = null;
    if (activityId) {
      if (isValidObjectId(activityId)) {
        activityRecord = await prisma.activity.findFirst({
          where: { id: activityId, ...(companyId ? { companyId } : {}) },
        });
      }
      if (!activityRecord && companyId) {
        const allActs = await prisma.activity.findMany({ where: { companyId } });
        activityRecord = allActs.find(
          (a) =>
            a.id === activityId ||
            (a.content as any)?.slug === activityId ||
            a.title.toLowerCase().includes(String(activityId).toLowerCase())
        );
      }
    }

    if (activityRecord) {
      activityId = activityRecord.id;
      if (!companyId) companyId = activityRecord.companyId;
    }

    if (!companyId) {
      return formatResponse(false, null, "companyId or companySlug could not be determined", 400);
    }

    // If userId is still missing (e.g. pupil guest login), resolve school owner
    if (!userId) {
      const comp = await prisma.company.findUnique({
        where: { id: companyId },
        select: { userId: true },
      });
      userId = comp?.userId || null;
      if (!userId) {
        const anyUser = await prisma.user.findFirst({ where: { companyId }, select: { id: true } });
        userId = anyUser?.id || null;
      }
    }

    // Auto-resolve studentId if not provided
    if (!studentId && context.user?.id) {
      const studentRec = await prisma.student.findFirst({
        where: { userId: context.user.id, companyId },
        select: { id: true },
      });
      if (studentRec) studentId = studentRec.id;
    }

    // If still no studentId, find existing student or create a default pupil profile for this school
    if (!studentId || !isValidObjectId(studentId)) {
      let firstStudent = await prisma.student.findFirst({
        where: { companyId },
        select: { id: true },
      });

      if (!firstStudent) {
        const randSuffix = Math.random().toString(36).slice(2, 8).toUpperCase();
        firstStudent = await prisma.student.create({
          data: {
            companyId,
            firstName: "Little",
            lastName: "Explorer",
            admissionNumber: `PUPIL-${Math.floor(1000 + Math.random() * 9000)}`,
            loginCode: `PUPIL-${randSuffix}`,
            levelStatus: "ACTIVE",
          },
          select: { id: true },
        });
      }
      studentId = firstStudent.id;
    }

    // Auto-create or resolve an activity assignment if needed
    if (!activityAssignmentId && activityId && isValidObjectId(activityId)) {
      let assignment = await prisma.activityAssignment.findFirst({
        where: {
          activityId,
          companyId,
          isActive: true,
          OR: [{ studentId }, { studentId: { isSet: false } }, { studentId: null }],
        },
      });

      if (!assignment && userId) {
        assignment = await prisma.activityAssignment.create({
          data: {
            companyId,
            activityId,
            assignedById: userId,
            studentId,
            isActive: true,
            instructions: "Self-paced play & learn exploration",
          },
        });
      }
      if (assignment) {
        activityAssignmentId = assignment.id;
      }
    }

    if (!activityAssignmentId) {
      return formatResponse(
        false,
        null,
        "Could not resolve activity assignment for this attempt",
        400
      );
    }

    // Check if an attempt already exists for this student and assignment
    const existingAttempt = await prisma.activityAttempt.findFirst({
      where: { activityAssignmentId, studentId, companyId },
    });

    // Server-side validation when structured response is submitted for a stored Activity
    let verifiedEvaluation: any = null;
    if (body.response !== undefined && activityId && isValidObjectId(activityId)) {
      const fullAct = await prisma.activity.findFirst({
        where: { id: activityId, companyId },
        include: { activityType: { select: { slug: true, name: true } } },
      });
      if (fullAct) {
        const universalDef = adaptLegacyActivityToUniversal(fullAct);
        verifiedEvaluation = evaluateLearningActivity(universalDef, body.response);
      }
    }

    const mergedData = {
      ...(data || {}),
      ...(verifiedEvaluation
        ? {
            scorePercent: verifiedEvaluation.scorePercent,
            earnedPoints: verifiedEvaluation.earnedPoints,
            maxPoints: verifiedEvaluation.maxPoints,
            passed: verifiedEvaluation.passed,
            feedback: verifiedEvaluation.feedback,
            areasForPractice: verifiedEvaluation.areasForPractice || [],
            starsEarned: verifiedEvaluation.passed ? 3 : 1,
            timeSpentSeconds: Number(body.timeSpentSeconds) || 0,
            attemptsCount: ((existingAttempt?.data as any)?.attemptsCount || 0) + 1,
            serverVerified: true,
          }
        : {}),
    };

    let attempt;
    const completedBool =
      verifiedEvaluation !== null
        ? Boolean(verifiedEvaluation.passed || isCompleted)
        : isCompleted !== undefined
        ? Boolean(isCompleted)
        : true;
    const completedDate = completedBool ? new Date() : (existingAttempt?.completedAt || null);

    if (existingAttempt) {
      attempt = await prisma.activityAttempt.update({
        where: { id: existingAttempt.id },
        data: {
          data: Object.keys(mergedData).length > 0 ? { ...((existingAttempt.data as any) || {}), ...mergedData } : undefined,
          mediaAssetId: (mediaAssetId && isValidObjectId(mediaAssetId)) ? mediaAssetId : existingAttempt.mediaAssetId,
          isCompleted: existingAttempt.isCompleted || completedBool,
          completedAt: existingAttempt.completedAt || completedDate,
          teacherNote: teacherNote !== undefined ? teacherNote : existingAttempt.teacherNote,
        },
        include: {
          activityAssignment: {
            include: { activity: { select: { id: true, title: true } } },
          },
          student: { select: { id: true, firstName: true, lastName: true } },
        },
      });
    } else {
      attempt = await prisma.activityAttempt.create({
        data: {
          companyId,
          activityAssignmentId,
          studentId,
          data: Object.keys(mergedData).length > 0 ? mergedData : undefined,
          mediaAssetId: (mediaAssetId && isValidObjectId(mediaAssetId)) ? mediaAssetId : null,
          isCompleted: completedBool,
          completedAt: completedDate,
          teacherNote: teacherNote ?? null,
        },
        include: {
          activityAssignment: {
            include: { activity: { select: { id: true, title: true } } },
          },
          student: { select: { id: true, firstName: true, lastName: true } },
        },
      });
    }

    return formatResponse(
      true,
      attempt,
      attempt.isCompleted ? "Activity successfully completed and saved!" : "Activity progress saved!",
      existingAttempt ? 200 : 201
    );
  },
  { requireAuth: true, requireRateLimit: true }
);
