"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateWeeklyLearningImpactReport = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
/**
 * Generates a weekly learning-impact report for school principals, teachers, and course instructors,
 * keeping SCHOOL and ONLINE_COURSE analytics strictly separated.
 */
async function generateWeeklyLearningImpactReport(companyId, contextType) {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [engagementRows, lessonsCompletedLast7Days, assignmentsSubmittedLast7Days, courseCompletions] = await Promise.all([
        prismadb_1.default.aIAgentMemory.findMany({
            where: {
                companyId,
                scope: "CONVERSATION",
                key: { startsWith: `learning_engine:${contextType}:` },
            },
            select: { metadata: true },
        }),
        prismadb_1.default.userProgress.count({
            where: {
                companyId,
                progressPercentage: { gte: 100 },
                lastAccessed: { gte: since },
            },
        }),
        contextType === "SCHOOL"
            ? prismadb_1.default.assignmentSubmission.count({
                where: { companyId, updatedAt: { gte: since } },
            })
            : Promise.resolve(0),
        contextType === "ONLINE_COURSE"
            ? prismadb_1.default.courseEnrollment.count({
                where: { companyId, status: "COMPLETED" },
            })
            : Promise.resolve(0),
    ]);
    let totalXpEarned = 0;
    let masteryScoreSum = 0;
    let masteryScoreCount = 0;
    const topicAgg = new Map();
    for (const row of engagementRows) {
        const data = row.metadata || {};
        if (typeof data.xp === "number")
            totalXpEarned += data.xp;
        const tm = data.topicMastery && typeof data.topicMastery === "object" ? data.topicMastery : {};
        for (const [key, entry] of Object.entries(tm)) {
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
            if (entry?.needsPractice || score < 65)
                prev.struggling += 1;
            if (score >= 80)
                prev.mastered += 1;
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
            averageMasteryScore: masteryScoreCount > 0 ? Math.round(masteryScoreSum / masteryScoreCount) : 0,
            lessonsCompletedLast7Days,
            assignmentsSubmittedLast7Days,
            courseCompletions,
        },
        topicsNeedingAttention,
        topMasteredTopics,
    };
}
exports.generateWeeklyLearningImpactReport = generateWeeklyLearningImpactReport;
