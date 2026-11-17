"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateLearnerWeeklyGoal = exports.getAdaptiveRecommendations = exports.recordActivityOutcome = exports.getLearnerEngagementState = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const activityEngine_1 = require("./activityEngine");
const DEFAULT_MISSIONS = [
    {
        id: "mission-practice-3",
        title: "Complete 3 interactive learning activities",
        targetCount: 3,
        currentCount: 0,
        completed: false,
        xpReward: 30,
    },
    {
        id: "mission-mastery-1",
        title: "Reach 80%+ mastery on a topic",
        targetCount: 1,
        currentCount: 0,
        completed: false,
        xpReward: 40,
    },
];
function getContextKey(contextType, userId) {
    return `learning_engine:${contextType}:${userId}`;
}
async function getLearnerEngagementState(companyId, userId, contextType) {
    const row = await prismadb_1.default.aIAgentMemory.findFirst({
        where: {
            companyId,
            scope: "CONVERSATION",
            key: getContextKey(contextType, userId),
        },
        select: { metadata: true },
    });
    const raw = row?.metadata || {};
    const xp = typeof raw.xp === "number" ? raw.xp : 0;
    return {
        xp,
        level: Math.max(1, Math.floor(xp / 100) + 1),
        weeklyGoalLessons: typeof raw.weeklyGoalLessons === "number" ? raw.weeklyGoalLessons : 5,
        badges: Array.isArray(raw.badges) ? raw.badges : [],
        missions: Array.isArray(raw.missions) && raw.missions.length > 0 ? raw.missions : DEFAULT_MISSIONS,
        topicMastery: raw.topicMastery && typeof raw.topicMastery === "object" ? raw.topicMastery : {},
        completedActivityIds: Array.isArray(raw.completedActivityIds) ? raw.completedActivityIds : [],
    };
}
exports.getLearnerEngagementState = getLearnerEngagementState;
async function recordActivityOutcome(params) {
    const { companyId, userId, contextType, activity, response } = params;
    const evaluation = (0, activityEngine_1.evaluateLearningActivity)(activity, response);
    const state = await getLearnerEngagementState(companyId, userId, contextType);
    const newlyEarnedBadges = [];
    // 1. Update Topic Mastery transparently (never treat 1 wrong answer as permanent failure)
    const topicKey = (activity.topic || activity.title || "general").trim().toLowerCase();
    const prevTopic = state.topicMastery[topicKey] || {
        topic: activity.topic || activity.title,
        masteryScore: 50,
        attempts: 0,
        passedCount: 0,
        needsPractice: false,
        lastUpdatedAt: new Date().toISOString(),
    };
    const nextAttempts = prevTopic.attempts + 1;
    const nextPassed = prevTopic.passedCount + (evaluation.passed ? 1 : 0);
    // Weighted moving average so recovery is always possible
    const updatedScore = Math.round(prevTopic.attempts === 0
        ? evaluation.scorePercent
        : prevTopic.masteryScore * 0.55 + evaluation.scorePercent * 0.45);
    const wasStruggling = prevTopic.needsPractice;
    const nowNeedsPractice = nextAttempts >= 2 && updatedScore < 65;
    state.topicMastery[topicKey] = {
        topic: prevTopic.topic,
        masteryScore: updatedScore,
        attempts: nextAttempts,
        passedCount: nextPassed,
        needsPractice: nowNeedsPractice,
        lastUpdatedAt: new Date().toISOString(),
    };
    // 2. Award XP only for meaningful completion (avoid farming same activity repeatedly)
    const alreadyCompleted = state.completedActivityIds.includes(activity.id);
    if (evaluation.passed && !alreadyCompleted) {
        state.xp += evaluation.earnedPoints;
        state.completedActivityIds.push(activity.id);
    }
    else if (evaluation.passed && alreadyCompleted) {
        // Small revision bonus capped
        state.xp += 2;
    }
    // 3. Update Missions
    state.missions = state.missions.map((m) => {
        if (m.completed)
            return m;
        if (m.id === "mission-practice-3" && evaluation.passed && !alreadyCompleted) {
            const nextCount = m.currentCount + 1;
            const done = nextCount >= m.targetCount;
            if (done)
                state.xp += m.xpReward;
            return { ...m, currentCount: nextCount, completed: done };
        }
        if (m.id === "mission-mastery-1" && updatedScore >= 80) {
            state.xp += m.xpReward;
            return { ...m, currentCount: 1, completed: true };
        }
        return m;
    });
    // 4. Meaningful Badges
    const awardBadge = (badge) => {
        if (!state.badges.includes(badge)) {
            state.badges.push(badge);
            newlyEarnedBadges.push(badge);
        }
    };
    if (state.completedActivityIds.length >= 1)
        awardBadge("Active Learner");
    if (updatedScore >= 85)
        awardBadge("Topic Mastery");
    if (wasStruggling && updatedScore >= 70)
        awardBadge("Resilient Improver");
    if (activity.type === "REFLECTION" && evaluation.passed)
        awardBadge("Reflective Thinker");
    state.level = Math.max(1, Math.floor(state.xp / 100) + 1);
    // Persist to AIAgentMemory
    const memoryKey = getContextKey(contextType, userId);
    const existing = await prismadb_1.default.aIAgentMemory.findFirst({
        where: { companyId, scope: "CONVERSATION", key: memoryKey },
        select: { id: true },
    });
    if (existing) {
        await prismadb_1.default.aIAgentMemory.update({
            where: { id: existing.id },
            data: {
                content: `Learning Engine (${contextType}) — Level ${state.level} (${state.xp} XP)`,
                metadata: state,
            },
        });
    }
    else {
        await prismadb_1.default.aIAgentMemory.create({
            data: {
                companyId,
                scope: "CONVERSATION",
                key: memoryKey,
                content: `Learning Engine (${contextType}) — Level ${state.level} (${state.xp} XP)`,
                metadata: state,
            },
        });
    }
    return { evaluation, state, newlyEarnedBadges };
}
exports.recordActivityOutcome = recordActivityOutcome;
async function getAdaptiveRecommendations(companyId, userId, contextType) {
    const state = await getLearnerEngagementState(companyId, userId, contextType);
    const entries = Object.values(state.topicMastery);
    const needsPractice = entries
        .filter((t) => t.needsPractice || t.masteryScore < 65)
        .sort((a, b) => a.masteryScore - b.masteryScore)
        .slice(0, 3);
    const readyForChallenge = entries
        .filter((t) => t.masteryScore >= 80)
        .sort((a, b) => b.masteryScore - a.masteryScore)
        .slice(0, 3);
    return {
        xp: state.xp,
        level: state.level,
        weeklyGoalLessons: state.weeklyGoalLessons ?? 5,
        badges: state.badges,
        missions: state.missions,
        needsPractice,
        readyForChallenge,
    };
}
exports.getAdaptiveRecommendations = getAdaptiveRecommendations;
async function updateLearnerWeeklyGoal(companyId, userId, contextType, weeklyGoalLessons) {
    const clamped = Math.min(50, Math.max(1, Math.round(Number(weeklyGoalLessons) || 5)));
    const state = await getLearnerEngagementState(companyId, userId, contextType);
    state.weeklyGoalLessons = clamped;
    const memoryKey = getContextKey(contextType, userId);
    const existing = await prismadb_1.default.aIAgentMemory.findFirst({
        where: { companyId, scope: "CONVERSATION", key: memoryKey },
        select: { id: true },
    });
    if (existing) {
        await prismadb_1.default.aIAgentMemory.update({
            where: { id: existing.id },
            data: { metadata: state },
        });
    }
    else {
        await prismadb_1.default.aIAgentMemory.create({
            data: {
                companyId,
                scope: "CONVERSATION",
                key: memoryKey,
                content: `Learning Engine (${contextType}) — Goal ${clamped} lessons/week`,
                metadata: state,
            },
        });
    }
    return state;
}
exports.updateLearnerWeeklyGoal = updateLearnerWeeklyGoal;
