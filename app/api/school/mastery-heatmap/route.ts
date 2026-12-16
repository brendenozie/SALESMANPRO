import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { assertSchoolRole, resolveSchoolActorContext } from "@/lib/school/schoolAuthContext";

export const GET = withApiHandler(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get("companyId") || undefined;
  const slug = searchParams.get("slug") || undefined;
  const classroomId = searchParams.get("classroomId") || undefined;

  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId,
    slug,
  });

  assertSchoolRole(
    ctx,
    ["SCHOOL_ADMIN", "TEACHER"],
    "view class mastery heatmap analytics"
  );

  const scopedClassroomIds = classroomId
    ? [classroomId]
    : ctx.role === "TEACHER" && ctx.assignedClassroomIds.length > 0
    ? ctx.assignedClassroomIds
    : undefined;

  const [students, attempts, grades, engagementRows] = await Promise.all([
    prisma.student
      .findMany({
        where: {
          companyId: ctx.companyId,
          ...(scopedClassroomIds
            ? { StudentAcademicLevel: { some: { classRoomId: { in: scopedClassroomIds } } } }
            : {}),
        },
        select: {
          id: true,
          userId: true,
          firstName: true,
          lastName: true,
          admissionNumber: true,
          currentClass: true,
        },
        orderBy: { firstName: "asc" },
        take: 40,
      })
      .catch(() => []),
    prisma.activityAttempt
      .findMany({
        where: { companyId: ctx.companyId },
        include: {
          activityAssignment: {
            include: { activity: { select: { id: true, title: true } } },
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 250,
      })
      .catch(() => []),
    prisma.grade
      .findMany({
        where: {
          companyId: ctx.companyId,
          ...(ctx.role === "TEACHER" && ctx.assignedCourseIds.length > 0
            ? { courseId: { in: ctx.assignedCourseIds } }
            : {}),
        },
        include: { course: { select: { id: true, title: true } } },
        orderBy: { createdAt: "desc" },
        take: 250,
      })
      .catch(() => []),
    prisma.aIAgentMemory
      .findMany({
        where: {
          companyId: ctx.companyId,
          scope: "CONVERSATION",
          key: { startsWith: "learning_engine:SCHOOL:" },
        },
        select: { key: true, metadata: true },
        take: 100,
      })
      .catch(() => []),
  ]);

  const topicSet = new Set<string>();
  // matrix[studentId][topic] = { score, attempts }
  const matrix: Record<string, Record<string, { score: number; attempts: number }>> = {};

  const recordCell = (studentId: string, topic: string, score: number) => {
    const cleanTopic = topic.trim();
    if (!cleanTopic) return;
    topicSet.add(cleanTopic);
    if (!matrix[studentId]) matrix[studentId] = {};
    const prev = matrix[studentId][cleanTopic];
    if (!prev) {
      matrix[studentId][cleanTopic] = { score: Math.round(score), attempts: 1 };
    } else {
      const nextAttempts = prev.attempts + 1;
      matrix[studentId][cleanTopic] = {
        score: Math.round((prev.score * prev.attempts + score) / nextAttempts),
        attempts: nextAttempts,
      };
    }
  };

  for (const att of attempts) {
    const topic = att.activityAssignment?.activity?.title || "Interactive Activity";
    const data = (att.data as any) || {};
    const score =
      typeof data.scorePercent === "number"
        ? data.scorePercent
        : att.isCompleted
        ? 100
        : 50;
    recordCell(att.studentId, topic, score);
  }

  for (const g of grades) {
    const topic = g.course?.title || "Course Assessment";
    recordCell(g.studentId, topic, Number(g.score || 0));
  }

  const userToStudent = new Map<string, string>();
  for (const s of students) {
    if (s.userId) userToStudent.set(s.userId, s.id);
  }

  for (const row of engagementRows) {
    const uid = row.key.replace("learning_engine:SCHOOL:", "");
    const sid = userToStudent.get(uid);
    if (!sid) continue;
    const tm = (row.metadata as any)?.topicMastery || {};
    for (const entry of Object.values<any>(tm)) {
      if (entry?.topic && typeof entry?.masteryScore === "number") {
        recordCell(sid, String(entry.topic), entry.masteryScore);
      }
    }
  }

  const topics = Array.from(topicSet).slice(0, 8);
  const strugglingTopics = topics
    .map((topic) => {
      const scores = students
        .map((s) => matrix[s.id]?.[topic]?.score)
        .filter((v): v is number => typeof v === "number");
      const avg = scores.length
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null;
      const below65 = scores.filter((v) => v < 65).length;
      return { topic, averageScore: avg, strugglingCount: below65 };
    })
    .filter((t) => t.strugglingCount > 0)
    .sort((a, b) => (a.averageScore ?? 100) - (b.averageScore ?? 100));

  return formatResponse(
    true,
    {
      students: students.map((s) => ({
        id: s.id,
        name: `${s.firstName} ${s.lastName}`.trim(),
        admissionNumber: s.admissionNumber,
        currentClass: s.currentClass,
      })),
      topics,
      matrix,
      strugglingTopics,
    },
    "Class mastery heatmap generated",
    200
  );
});
