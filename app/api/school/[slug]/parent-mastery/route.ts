import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import {
  assertSchoolRole,
  resolveSchoolActorContext,
} from "@/lib/school/schoolAuthContext";
import { getLearnerEngagementState } from "@/lib/learning-engine/engagementAndMasteryService";

export const GET = withApiHandler(
  async (request: NextRequest, context: { params: Promise<{ slug: string }> | { slug: string } }) => {
    const { slug } = await Promise.resolve(context.params);
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get("studentId");
    const parentId = searchParams.get("parentId") || undefined;
    const parentLoginCode = searchParams.get("loginCode") || undefined;

    if (!studentId) {
      return formatResponse(false, null, "studentId is required", 400);
    }

    const ctx = await resolveSchoolActorContext({
      req: request,
      slug,
      parentId,
      parentLoginCode,
    });

    assertSchoolRole(ctx, ["PARENT", "SCHOOL_ADMIN"], "view child mastery summary");

    if (ctx.role === "PARENT" && !ctx.linkedChildIds.includes(studentId)) {
      return formatResponse(
        false,
        null,
        "Access denied: You can only view mastery records for your linked children.",
        403
      );
    }

    const student = await prisma.student.findFirst({
      where: { id: studentId, companyId: ctx.companyId },
      select: { id: true, userId: true, firstName: true, lastName: true },
    });

    if (!student) {
      return formatResponse(false, null, "Student not found in this school", 404);
    }

    const [attempts, engagement] = await Promise.all([
      prisma.activityAttempt
        .findMany({
          where: { companyId: ctx.companyId, studentId: student.id },
          include: {
            activityAssignment: {
              include: { activity: { select: { title: true } } },
            },
          },
          orderBy: { updatedAt: "desc" },
          take: 25,
        })
        .catch(() => []),
      student.userId
        ? getLearnerEngagementState(ctx.companyId, student.userId, "SCHOOL").catch(() => null)
        : Promise.resolve(null),
    ]);

    const topicEntries = engagement ? Object.values(engagement.topicMastery) : [];
    const masteredTopics = topicEntries
      .filter((t) => t.masteryScore >= 80)
      .sort((a, b) => b.masteryScore - a.masteryScore)
      .slice(0, 5);
    const needsPracticeTopics = topicEntries
      .filter((t) => t.needsPractice || t.masteryScore < 65)
      .sort((a, b) => a.masteryScore - b.masteryScore)
      .slice(0, 5);

    const completedCount = attempts.filter((a) => a.isCompleted).length;

    return formatResponse(
      true,
      {
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`.trim(),
        xp: engagement?.xp ?? 0,
        level: engagement?.level ?? 1,
        badges: engagement?.badges ?? [],
        completedActivitiesCount: completedCount,
        totalAttemptsCount: attempts.length,
        masteredTopics,
        needsPracticeTopics,
        recentActivities: attempts.slice(0, 5).map((a) => ({
          id: a.id,
          title: a.activityAssignment?.activity?.title || "Interactive Activity",
          isCompleted: a.isCompleted,
          scorePercent: (a.data as any)?.scorePercent ?? (a.isCompleted ? 100 : 50),
          updatedAt: a.updatedAt,
        })),
      },
      "Child mastery summary retrieved",
      200
    );
  }
);
