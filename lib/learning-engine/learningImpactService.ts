import prisma from "@/server/db/prismadb";
import { LearningContextType } from "./engagementAndMasteryService";

export interface WeeklyLearningImpactReport {
  companyId: string;
  contextType: LearningContextType;
  generatedAt: string;
  windowDays: number;
  summary: {
    activeLearners: number;
    totalXpEarned: number;
    averageMasteryScore: number;
    lessonsCompletedLast7Days: number;
    assignmentsSubmittedLast7Days: number;
    courseCompletions: number;
  };
  topicsNeedingAttention: Array<{
    topic: string;
    averageMastery: number;
    learnersStruggling: number;
  }>;
  topMasteredTopics: Array<{
    topic: string;
    averageMastery: number;
    learnersMastered: number;
  }>;
}

/**
 * Generates a weekly learning-impact report for school principals, teachers, and course instructors,
 * keeping SCHOOL and ONLINE_COURSE analytics strictly separated.
 */
export async function generateWeeklyLearningImpactReport(
  companyId: string,
  contextType: LearningContextType
): Promise<WeeklyLearningImpactReport> {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [engagementRows, lessonsCompletedLast7Days, assignmentsSubmittedLast7Days, courseCompletions] =
    await Promise.all([
      prisma.aIAgentMemory.findMany({
        where: {
          companyId,
          scope: "CONVERSATION",
          key: { startsWith: `learning_engine:${contextType}:` },
        },
        select: { metadata: true },
      }),
      prisma.userProgress.count({
        where: {
          companyId,
          progressPercentage: { gte: 100 },
          lastAccessed: { gte: since },
        },
      }),
      contextType === "SCHOOL"
        ? prisma.assignmentSubmission.count({
            where: { companyId, updatedAt: { gte: since } },
          })
        : Promise.resolve(0),
      contextType === "ONLINE_COURSE"
        ? prisma.courseEnrollment.count({
            where: { companyId, status: "COMPLETED" },
          })
        : Promise.resolve(0),
    ]);

  let totalXpEarned = 0;
  let masteryScoreSum = 0;
  let masteryScoreCount = 0;

  const topicAgg = new Map<
    string,
    { topic: string; sum: number; count: number; struggling: number; mastered: number }
  >();

  for (const row of engagementRows) {
    const data: any = row.metadata || {};
    if (typeof data.xp === "number") totalXpEarned += data.xp;

    const tm = data.topicMastery && typeof data.topicMastery === "object" ? data.topicMastery : {};
    for (const [key, entry] of Object.entries<any>(tm)) {
      const score = typeof entry?.masteryScore === "number" ? entry.masteryScore : 0;
      masteryScoreSum += score;
      masteryScoreCount += 1;

      const prev = topicAgg.get(key) || {
        topic: String(entry?.topic || key),
        sum: 0,
        count: 0,
        struggling: 0,
        mastered: 0,
      };
      prev.sum += score;
      prev.count += 1;
      if (entry?.needsPractice || score < 65) prev.struggling += 1;
      if (score >= 80) prev.mastered += 1;
      topicAgg.set(key, prev);
    }
  }

  const topics = Array.from(topicAgg.values()).map((t) => ({
    topic: t.topic,
    averageMastery: t.count > 0 ? Math.round(t.sum / t.count) : 0,
    learnersStruggling: t.struggling,
    learnersMastered: t.mastered,
  }));

  const topicsNeedingAttention = topics
    .filter((t) => t.learnersStruggling > 0)
    .sort((a, b) => b.learnersStruggling - a.learnersStruggling)
    .slice(0, 5)
    .map(({ topic, averageMastery, learnersStruggling }) => ({
      topic,
      averageMastery,
      learnersStruggling,
    }));

  const topMasteredTopics = topics
    .filter((t) => t.learnersMastered > 0)
    .sort((a, b) => b.learnersMastered - a.learnersMastered)
    .slice(0, 5)
    .map(({ topic, averageMastery, learnersMastered }) => ({
      topic,
      averageMastery,
      learnersMastered,
    }));

  return {
    companyId,
    contextType,
    generatedAt: new Date().toISOString(),
    windowDays: 7,
    summary: {
      activeLearners: engagementRows.length,
      totalXpEarned,
      averageMasteryScore:
        masteryScoreCount > 0 ? Math.round(masteryScoreSum / masteryScoreCount) : 0,
      lessonsCompletedLast7Days,
      assignmentsSubmittedLast7Days,
      courseCompletions,
    },
    topicsNeedingAttention,
    topMasteredTopics,
  };
}
