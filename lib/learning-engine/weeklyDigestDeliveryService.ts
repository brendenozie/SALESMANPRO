import prisma from "@/server/db/prismadb";
import { generateWeeklyLearningImpactReport } from "./learningImpactService";
import { LearningContextType } from "./engagementAndMasteryService";

function getIsoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export interface DigestDeliveryResult {
  weekKey: string;
  companiesProcessed: number;
  notificationsCreated: number;
  skippedDuplicates: number;
}

/**
 * Generates and delivers weekly learning-impact digest notifications to principals,
 * teachers, and course instructors, keeping SCHOOL and ONLINE_COURSE analytics separated.
 */
export async function deliverWeeklyLearningImpactDigests(options?: {
  companyId?: string;
  dryRun?: boolean;
}): Promise<DigestDeliveryResult> {
  const weekKey = getIsoWeekKey();
  const companies = await prisma.company.findMany({
    where: {
      ...(options?.companyId ? { id: options.companyId } : {}),
      educationModel: {
        in: ["SCHOOL", "ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      },
    },
    select: {
      id: true,
      slug: true,
      name: true,
      userId: true,
      educationModel: true,
    },
  });

  let notificationsCreated = 0;
  let skippedDuplicates = 0;

  for (const company of companies) {
    const contexts: LearningContextType[] =
      company.educationModel === "SCHOOL"
        ? ["SCHOOL"]
        : company.educationModel === "HYBRID"
        ? ["SCHOOL", "ONLINE_COURSE"]
        : ["ONLINE_COURSE"];

    // Collect staff/admin recipient userIds for this tenant
    const [headTeachers, educators] = await Promise.all([
      prisma.headTeacher.findMany({
        where: { companyId: company.id },
        select: { userId: true },
      }),
      prisma.educator.findMany({
        where: { companyId: company.id, userId: { not: null } },
        select: { userId: true },
      }),
    ]);

    const recipientUserIds = Array.from(
      new Set(
        [
          company.userId,
          ...headTeachers.map((h) => h.userId),
          ...educators.map((e) => e.userId).filter((id): id is string => Boolean(id)),
        ].filter(Boolean)
      )
    );

    if (recipientUserIds.length === 0) continue;

    for (const ctx of contexts) {
      const idempotencyKey = `weekly_impact:${company.id}:${ctx}:${weekKey}`;
      const existing = await prisma.notification.findFirst({
        where: { companyId: company.id, idempotencyKey },
        select: { id: true },
      });

      if (existing) {
        skippedDuplicates++;
        continue;
      }

      const report = await generateWeeklyLearningImpactReport(company.id, ctx);
      const label = ctx === "SCHOOL" ? "School" : "Online Courses";
      const attentionText =
        report.topicsNeedingAttention.length > 0
          ? ` Topics needing support: ${report.topicsNeedingAttention.map((t) => t.topic).join(", ")}.`
          : "";

      const message =
        `${label} 7-day summary: ${report.summary.activeLearners} active learners, ` +
        `${report.summary.averageMasteryScore}% avg mastery, ` +
        `${report.summary.lessonsCompletedLast7Days} lessons completed.${attentionText}`;

      if (!options?.dryRun) {
        await prisma.notification.create({
          data: {
            companyId: company.id,
            title: `Weekly Learning-Impact Digest (${label})`,
            message,
            eventType: "WEEKLY_LEARNING_IMPACT_DIGEST",
            severity: "INFO",
            actionUrl: `/admin/${company.slug}`,
            resourceType: "learning_impact_report",
            idempotencyKey,
            metadata: report as any,
            recipients: {
              create: recipientUserIds.map((userId) => ({ userId })),
            },
          },
        });
      }

      notificationsCreated++;
    }
  }

  return {
    weekKey,
    companiesProcessed: companies.length,
    notificationsCreated,
    skippedDuplicates,
  };
}
