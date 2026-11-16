import prisma from "@/server/db/prismadb";
import { LearningActivityDefinition } from "./activityEngine";

const keyForLesson = (lessonId: string) => `lesson_activities:${lessonId}`;

export async function getLessonAuthoredActivities(
  lessonId: string
): Promise<LearningActivityDefinition[]> {
  if (!lessonId) return [];
  const row = await prisma.aIAgentMemory.findFirst({
    where: {
      scope: "CONVERSATION",
      key: keyForLesson(lessonId),
    },
    select: { metadata: true },
  });
  const meta: any = row?.metadata || {};
  return Array.isArray(meta.activities) ? meta.activities : [];
}

export async function getBatchLessonAuthoredActivities(
  lessonIds: string[]
): Promise<Record<string, LearningActivityDefinition[]>> {
  if (!lessonIds.length) return {};
  const keys = lessonIds.map(keyForLesson);
  const rows = await prisma.aIAgentMemory.findMany({
    where: {
      scope: "CONVERSATION",
      key: { in: keys },
    },
    select: { key: true, metadata: true },
  });

  const map: Record<string, LearningActivityDefinition[]> = {};
  for (const row of rows) {
    const lessonId = row.key.replace(/^lesson_activities:/, "");
    const meta: any = row.metadata || {};
    if (Array.isArray(meta.activities)) {
      map[lessonId] = meta.activities;
    }
  }
  return map;
}

export async function saveLessonAuthoredActivities(
  companyId: string,
  lessonId: string,
  activities: LearningActivityDefinition[]
): Promise<LearningActivityDefinition[]> {
  const key = keyForLesson(lessonId);
  const existing = await prisma.aIAgentMemory.findFirst({
    where: { companyId, scope: "CONVERSATION", key },
    select: { id: true },
  });

  const sanitized = Array.isArray(activities) ? activities : [];

  if (existing) {
    await prisma.aIAgentMemory.update({
      where: { id: existing.id },
      data: {
        content: `Authored ${sanitized.length} interactive activities for lesson ${lessonId}`,
        metadata: { activities: sanitized } as any,
      },
    });
  } else {
    await prisma.aIAgentMemory.create({
      data: {
        companyId,
        scope: "CONVERSATION",
        key,
        content: `Authored ${sanitized.length} interactive activities for lesson ${lessonId}`,
        metadata: { activities: sanitized } as any,
      },
    });
  }

  return sanitized;
}
