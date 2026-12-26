import prisma from "@/server/db/prismadb";
import { badgeNames } from "@/lib/school/badges";
import {
  ActivityEvaluationResult,
  evaluateLearningActivity,
  LearningActivityDefinition,
} from "./activityEngine";

export type LearningContextType = "SCHOOL" | "ONLINE_COURSE";

export interface TopicMasteryEntry {
  topic: string;
  masteryScore: number; // 0-100
  attempts: number;
  passedCount: number;
  needsPractice: boolean;
  lastUpdatedAt: string;
  // SM-2 / Leitner Spaced Repetition fields
  repetitionCount?: number;
  intervalDays?: number;
  easeFactor?: number;
  nextReviewAt?: string;
}

export function computeNextSpacedRepetition(
  prev: Partial<TopicMasteryEntry>,
  scorePercent: number,
  now = new Date()
): {
  repetitionCount: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: string;
} {
  const prevReps = prev.repetitionCount ?? 0;
  const prevInterval = prev.intervalDays ?? 1;
  const prevEase = prev.easeFactor ?? 2.5;
  // Map 0-100% score to SM-2 quality 0-5
  const q = Math.max(0, Math.min(5, Math.round((scorePercent / 100) * 5)));

  let repetitionCount = prevReps;
  let intervalDays = 1;
  if (q < 3) {
    repetitionCount = 0;
    intervalDays = 1;
  } else {
    repetitionCount = prevReps + 1;
    if (repetitionCount === 1) intervalDays = 1;
    else if (repetitionCount === 2) intervalDays = 3;
    else intervalDays = Math.max(4, Math.round(prevInterval * prevEase));
  }

  const nextEase = Math.max(
    1.3,
    Number((prevEase + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2))
  );
  const nextDate = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);

  return {
    repetitionCount,
    intervalDays,
    easeFactor: nextEase,
    nextReviewAt: nextDate.toISOString(),
  };
}

export interface LearningMission {
  id: string;
  title: string;
  targetCount: number;
  currentCount: number;
  completed: boolean;
  xpReward: number;
}

export interface LearnerEngagementState {
  xp: number;
  level: number;
  weeklyGoalLessons?: number;
  badges: string[];
  missions: LearningMission[];
  topicMastery: Record<string, TopicMasteryEntry>;
  completedActivityIds: string[];
}

const DEFAULT_MISSIONS: LearningMission[] = [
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

function getContextKey(contextType: LearningContextType, userId: string) {
  return `learning_engine:${contextType}:${userId}`;
}

export async function getLearnerEngagementState(
  companyId: string,
  userId: string,
  contextType: LearningContextType
): Promise<LearnerEngagementState> {
  const row = await prisma.aIAgentMemory.findFirst({
    where: {
      companyId,
      scope: "CONVERSATION",
      key: getContextKey(contextType, userId),
    },
    select: { metadata: true },
  });

  const raw: any = row?.metadata || {};
  const xp = typeof raw.xp === "number" ? raw.xp : 0;
  return {
    xp,
    level: Math.max(1, Math.floor(xp / 100) + 1),
    weeklyGoalLessons: typeof raw.weeklyGoalLessons === "number" ? raw.weeklyGoalLessons : 5,
    badges: badgeNames(raw.badges),
    missions: Array.isArray(raw.missions) && raw.missions.length > 0 ? raw.missions : DEFAULT_MISSIONS,
    topicMastery:
      raw.topicMastery && typeof raw.topicMastery === "object" ? raw.topicMastery : {},
    completedActivityIds: Array.isArray(raw.completedActivityIds) ? raw.completedActivityIds : [],
  };
}

export async function recordActivityOutcome(params: {
  companyId: string;
  userId: string;
  contextType: LearningContextType;
  activity: LearningActivityDefinition;
  response: any;
}): Promise<{
  evaluation: ActivityEvaluationResult;
  state: LearnerEngagementState;
  newlyEarnedBadges: string[];
}> {
  const { companyId, userId, contextType, activity, response } = params;
  const evaluation = evaluateLearningActivity(activity, response);
  const state = await getLearnerEngagementState(companyId, userId, contextType);
  const newlyEarnedBadges: string[] = [];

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
  const updatedScore = Math.round(
    prevTopic.attempts === 0
      ? evaluation.scorePercent
      : prevTopic.masteryScore * 0.55 + evaluation.scorePercent * 0.45
  );
  const wasStruggling = prevTopic.needsPractice;
  const nowNeedsPractice = nextAttempts >= 2 && updatedScore < 65;

  const sr = computeNextSpacedRepetition(prevTopic, evaluation.scorePercent);

  state.topicMastery[topicKey] = {
    topic: prevTopic.topic,
    masteryScore: updatedScore,
    attempts: nextAttempts,
    passedCount: nextPassed,
    needsPractice: nowNeedsPractice,
    lastUpdatedAt: new Date().toISOString(),
    ...sr,
  };

  // 2. Award XP only for meaningful completion (avoid farming same activity repeatedly)
  const alreadyCompleted = state.completedActivityIds.includes(activity.id);
  if (evaluation.passed && !alreadyCompleted) {
    state.xp += evaluation.earnedPoints;
    state.completedActivityIds.push(activity.id);
  } else if (evaluation.passed && alreadyCompleted) {
    // Small revision bonus capped
    state.xp += 2;
  }

  // 3. Update Missions
  state.missions = state.missions.map((m) => {
    if (m.completed) return m;
    if (m.id === "mission-practice-3" && evaluation.passed && !alreadyCompleted) {
      const nextCount = m.currentCount + 1;
      const done = nextCount >= m.targetCount;
      if (done) state.xp += m.xpReward;
      return { ...m, currentCount: nextCount, completed: done };
    }
    if (m.id === "mission-mastery-1" && updatedScore >= 80) {
      state.xp += m.xpReward;
      return { ...m, currentCount: 1, completed: true };
    }
    return m;
  });

  // 4. Meaningful Badges
  const awardBadge = (badge: string) => {
    if (!state.badges.includes(badge)) {
      state.badges.push(badge);
      newlyEarnedBadges.push(badge);
    }
  };

  if (state.completedActivityIds.length >= 1) awardBadge("Active Learner");
  if (updatedScore >= 85) awardBadge("Topic Mastery");
  if (wasStruggling && updatedScore >= 70) awardBadge("Resilient Improver");
  if (activity.type === "REFLECTION" && evaluation.passed) awardBadge("Reflective Thinker");

  state.level = Math.max(1, Math.floor(state.xp / 100) + 1);

  // Persist to AIAgentMemory
  const memoryKey = getContextKey(contextType, userId);
  const existing = await prisma.aIAgentMemory.findFirst({
    where: { companyId, scope: "CONVERSATION", key: memoryKey },
    select: { id: true },
  });

  if (existing) {
    await prisma.aIAgentMemory.update({
      where: { id: existing.id },
      data: {
        content: `Learning Engine (${contextType}) — Level ${state.level} (${state.xp} XP)`,
        metadata: state as any,
      },
    });
  } else {
    await prisma.aIAgentMemory.create({
      data: {
        companyId,
        scope: "CONVERSATION",
        key: memoryKey,
        content: `Learning Engine (${contextType}) — Level ${state.level} (${state.xp} XP)`,
        metadata: state as any,
      },
    });
  }

  return { evaluation, state, newlyEarnedBadges };
}

export async function getAdaptiveRecommendations(
  companyId: string,
  userId: string,
  contextType: LearningContextType
) {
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

  const nowIso = new Date().toISOString();
  const dueForReview = entries
    .filter((t) => t.needsPractice || t.masteryScore < 80 || (t.nextReviewAt && t.nextReviewAt <= nowIso))
    .sort((a, b) => {
      const aDue = a.nextReviewAt && a.nextReviewAt <= nowIso ? 0 : 1;
      const bDue = b.nextReviewAt && b.nextReviewAt <= nowIso ? 0 : 1;
      if (aDue !== bDue) return aDue - bDue;
      return a.masteryScore - b.masteryScore;
    })
    .slice(0, 5);

  return {
    xp: state.xp,
    level: state.level,
    weeklyGoalLessons: state.weeklyGoalLessons ?? 5,
    badges: state.badges,
    missions: state.missions,
    needsPractice,
    readyForChallenge,
    dueForReview,
  };
}

export async function updateLearnerWeeklyGoal(
  companyId: string,
  userId: string,
  contextType: LearningContextType,
  weeklyGoalLessons: number
) {
  const clamped = Math.min(50, Math.max(1, Math.round(Number(weeklyGoalLessons) || 5)));
  const state = await getLearnerEngagementState(companyId, userId, contextType);
  state.weeklyGoalLessons = clamped;

  const memoryKey = getContextKey(contextType, userId);
  const existing = await prisma.aIAgentMemory.findFirst({
    where: { companyId, scope: "CONVERSATION", key: memoryKey },
    select: { id: true },
  });

  if (existing) {
    await prisma.aIAgentMemory.update({
      where: { id: existing.id },
      data: { metadata: state as any },
    });
  } else {
    await prisma.aIAgentMemory.create({
      data: {
        companyId,
        scope: "CONVERSATION",
        key: memoryKey,
        content: `Learning Engine (${contextType}) — Goal ${clamped} lessons/week`,
        metadata: state as any,
      },
    });
  }

  return state;
}
