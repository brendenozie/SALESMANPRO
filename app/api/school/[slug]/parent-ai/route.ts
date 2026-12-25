/**
 * app/api/school/[slug]/parent-ai/route.ts
 *
 * Parent AI Assistant Endpoint.
 * Strictly enforces parent-child scoping (student.parentId === parent.id):
 * - Explains child's academic grades, CBC strands, and teacher remarks
 * - Summarizes attendance & punctuality
 * - Explains verified fee statements, payments, and outstanding balances
 * - Suggests weekend/home revision activities tailored to child's weak topics
 * - Summarizes recent school announcements
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { aiService } from "@/lib/ai/aiService";
import {
  resolveSchoolActorContext,
  assertParentChildAccess,
} from "@/lib/school/schoolAuthContext";
import { SchoolOperationsService } from "@/lib/school/schoolOperationsService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { RELEASED_GRADES, visibleAnnouncements } from "@/lib/school/portalAccess";
import { markPercent } from "@/lib/school/portalData";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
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
      parentId: body.parentId,
      parentLoginCode: body.loginCode,
      actorRoleHint: body.parentId || body.loginCode ? "PARENT" : undefined,
    });

    const targetStudentId = body.studentId || ctx.linkedChildIds[0];
    if (!targetStudentId) {
      return NextResponse.json(
        { success: false, error: "No linked student specified or found for this parent." },
        { status: 400 },
      );
    }

    // Strict security check: Verify student belongs to this parent!
    assertParentChildAccess(ctx, targetStudentId);

    const [student, grades, attendance, feeRecords, announcements] = await Promise.all([
      prisma.student.findFirst({
        where: { id: targetStudentId, companyId: ctx.companyId },
        include: {
          StudentAcademicLevel: {
            include: { academicLevel: true, classRoom: true },
          },
        },
      }),
      prisma.grade.findMany({
        where: { studentId: targetStudentId, companyId: ctx.companyId, AND: [RELEASED_GRADES] },
        include: { course: true },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.attendanceRecord.findMany({
        where: { studentId: targetStudentId },
        orderBy: { date: "desc" },
        take: 40,
      }),
      prisma.studentFeeRecord.findMany({
        where: { studentId: targetStudentId },
        orderBy: { id: "desc" },
        take: 5,
      }),
      prisma.announcement.findMany({
        where: visibleAnnouncements(ctx.companyId, { parentId: ctx.parentId, studentIds: [targetStudentId] }),
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);

    if (!student) {
      return NextResponse.json(
        { success: false, error: "Student record not found." },
        { status: 404 },
      );
    }

    const childName = `${student.firstName} ${student.lastName}`.trim();
    const gradeLevel =
      student.StudentAcademicLevel?.[0]?.academicLevel?.name ||
      student.currentClass ||
      "Class";

    const presentDays = attendance.filter(
      (a) => a.status === "PRESENT" || a.status === "TARDY",
    ).length;
    const attendanceRate =
      attendance.length > 0 ? Math.round((presentDays / attendance.length) * 100) : null;

    const avgScore =
      grades.length > 0
        ? Math.round(grades.reduce((acc, g) => acc + markPercent(g.score, g.maxScore), 0) / grades.length)
        : null;

    const weakSubjects = grades
      .filter((g) => markPercent(g.score, g.maxScore) < 60)
      .map((g) => ({
        subject: g.course.title,
        percentage: markPercent(g.score, g.maxScore),
      }));

    const strongSubjects = grades
      .filter((g) => markPercent(g.score, g.maxScore) >= 75)
      .map((g) => ({
        subject: g.course.title,
        percentage: markPercent(g.score, g.maxScore),
      }));

    let totalFeeBilled = 0;
    let totalFeePaid = 0;
    for (const r of feeRecords) {
      const { totalDue, amountPaid } = SchoolOperationsService.computeFeeRecordTotals(r);
      totalFeeBilled += totalDue;
      totalFeePaid += amountPaid;
    }
    const feeBalance = Math.max(0, totalFeeBilled - totalFeePaid);

    const question = String(
      body.question || body.prompt || "Give me a summary of my child's progress and fees.",
    );

    const aiRes = await aiService.generateText(
      {
        prompt: `Parent Question: "${question}"
Student Name: ${childName} (${gradeLevel})
Average Score: ${avgScore === null ? "no released marks yet" : `${avgScore}%`}
Attendance Rate: ${attendanceRate === null ? "no register taken yet" : `${attendanceRate}%`}
Total Fees Billed: KES ${totalFeeBilled} | Paid: KES ${totalFeePaid} | Balance: KES ${feeBalance}`,
        systemPrompt: "You are a warm, transparent School Parent AI Advisor.",
        jsonSchema: true,
        temperature: 0.4,
      },
      {
        companyId: ctx.companyId,
        userId: ctx.userId,
        source: "WEB",
        feature: "parent_ai",
        actionId: "SCHOOL_PARENT_ADVISOR",
        schoolRole: "PARENT",
        safetyProfile: "SCHOOL_PARENT",
        contextData: { studentName: childName },
      },
    );

    const advisorJson = (aiRes.json as any) || {};

    const reply =
      `### 👨‍👩‍👧 Parent Update for **${childName}** (${gradeLevel})\n\n` +
      `📚 **Academic Performance:** ${avgScore === null ? "The school has not released any marks yet." : `Overall average is **${avgScore}%** across ${grades.length} released assessment(s).`}\n` +
      (strongSubjects.length > 0
        ? `• **Strengths:** Excelling in ${strongSubjects.map((s) => `${s.subject} (${s.percentage}%)`).join(", ")}.\n`
        : "") +
      (weakSubjects.length > 0
        ? `• **Focus Areas for Home Revision:** Needs extra practice in ${weakSubjects.map((s) => `${s.subject} (${s.percentage}%)`).join(", ")}.\n`
        : "") +
      `\n📅 **Attendance:** ${attendanceRate === null ? "No register has been taken yet." : `**${attendanceRate}%** (${presentDays}/${attendance.length} recorded days present).`}\n\n` +
      `💳 **Verified Fee Statement:**\n` +
      `• **Total Billed:** KES ${totalFeeBilled.toLocaleString()}\n` +
      `• **Total Paid:** KES ${totalFeePaid.toLocaleString()}\n` +
      `• **Outstanding Balance:** **KES ${feeBalance.toLocaleString()}**\n\n` +
      `🏡 **Recommended Home Support This Week:**\n` +
      ((advisorJson.homeSupportTips as string[]) || [
        `Spend 15 minutes reviewing ${weakSubjects[0]?.subject || "core class topics"} using the Student AI Learning Companion.`,
        "Ask your child to demonstrate one practical example from today's lessons.",
      ])
        .map((t) => `• ${t}`)
        .join("\n");

    return NextResponse.json({
      success: true,
      student: {
        id: student.id,
        name: childName,
        admissionNumber: student.admissionNumber,
        gradeLevel,
      },
      metrics: {
        averageScorePercentage: avgScore,
        attendanceRatePercentage: attendanceRate,
        totalFeeBilled,
        totalFeePaid,
        feeBalance,
      },
      strongSubjects,
      weakSubjects,
      announcements: announcements.map((a) => ({
        id: a.id,
        title: a.title,
        content: a.content,
        publishedAt: a.publishedAt || a.createdAt,
      })),
      reply,
      advisorDetails: advisorJson,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: "Parent AI Assistant error." },
      { status: err.statusCode || 500 },
    );
  }
}
