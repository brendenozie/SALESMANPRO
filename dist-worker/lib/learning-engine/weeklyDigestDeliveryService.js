"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deliverWeeklyLearningImpactDigests = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const learningImpactService_1 = require("./learningImpactService");
function getIsoWeekKey(date = new Date()) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}
/**
 * Generates and delivers weekly learning-impact digest notifications to principals,
 * teachers, and course instructors, keeping SCHOOL and ONLINE_COURSE analytics separated.
 */
async function deliverWeeklyLearningImpactDigests(options) {
    const weekKey = getIsoWeekKey();
    const companies = await prismadb_1.default.company.findMany({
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
        const contexts = company.educationModel === "SCHOOL"
            ? ["SCHOOL"]
            : company.educationModel === "HYBRID"
                ? ["SCHOOL", "ONLINE_COURSE"]
                : ["ONLINE_COURSE"];
        // Collect staff/admin recipient userIds for this tenant
        const [headTeachers, educators] = await Promise.all([
            prismadb_1.default.headTeacher.findMany({
                where: { companyId: company.id },
                select: { userId: true },
            }),
            prismadb_1.default.educator.findMany({
                where: { companyId: company.id, userId: { not: null } },
                select: { userId: true },
            }),
        ]);
        const recipientUserIds = Array.from(new Set([
            company.userId,
            ...headTeachers.map((h) => h.userId),
            ...educators.map((e) => e.userId).filter((id) => Boolean(id)),
        ].filter(Boolean)));
        if (recipientUserIds.length === 0)
            continue;
        for (const ctx of contexts) {
            const idempotencyKey = `weekly_impact:${company.id}:${ctx}:${weekKey}`;
            const existing = await prismadb_1.default.notification.findFirst({
                where: { companyId: company.id, idempotencyKey },
                select: { id: true },
            });
            if (existing) {
                skippedDuplicates++;
                continue;
            }
            const report = await (0, learningImpactService_1.generateWeeklyLearningImpactReport)(company.id, ctx);
            const label = ctx === "SCHOOL" ? "School" : "Online Courses";
            const attentionText = report.topicsNeedingAttention.length > 0
                ? ` Topics needing support: ${report.topicsNeedingAttention.map((t) => t.topic).join(", ")}.`
                : "";
            const message = `${label} 7-day summary: ${report.summary.activeLearners} active learners, ` +
                `${report.summary.averageMasteryScore}% avg mastery, ` +
                `${report.summary.lessonsCompletedLast7Days} lessons completed.${attentionText}`;
            if (!options?.dryRun) {
                await prismadb_1.default.notification.create({
                    data: {
                        companyId: company.id,
                        title: `Weekly Learning-Impact Digest (${label})`,
                        message,
                        eventType: "WEEKLY_LEARNING_IMPACT_DIGEST",
                        severity: "INFO",
                        actionUrl: `/admin/${company.slug}`,
                        resourceType: "learning_impact_report",
                        idempotencyKey,
                        metadata: report,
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
exports.deliverWeeklyLearningImpactDigests = deliverWeeklyLearningImpactDigests;
