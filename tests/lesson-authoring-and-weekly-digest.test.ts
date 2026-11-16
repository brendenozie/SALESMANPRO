import assert from "node:assert";
import prisma from "../server/db/prismadb";
import {
  saveLessonAuthoredActivities,
  getLessonAuthoredActivities,
  getBatchLessonAuthoredActivities,
} from "../lib/learning-engine/lessonActivitiesStore";
import { deliverWeeklyLearningImpactDigests } from "../lib/learning-engine/weeklyDigestDeliveryService";
import { LearningActivityDefinition } from "../lib/learning-engine/activityEngine";

async function runTests() {
  console.log("=== LESSON ACTIVITY AUTHORING & WEEKLY DIGEST TESTS ===");

  const tempCompanyId = "683581bba1bdf6ca3624b530";
  const tempLessonId = `test-lesson-${Date.now()}`;

  const customActivities: LearningActivityDefinition[] = [
    {
      id: "auth-match-1",
      title: "Custom Matching",
      type: "MATCHING",
      points: 15,
      payload: {
        instruction: "Match term to definition",
        pairs: [{ id: "p1", left: "API", right: "Application Programming Interface" }],
      },
    },
    {
      id: "auth-order-1",
      title: "Custom Ordering",
      type: "ORDERING",
      points: 15,
      payload: {
        items: [
          { id: "o1", label: "Plan" },
          { id: "o2", label: "Build" },
          { id: "o3", label: "Test" },
        ],
      },
    },
  ];

  try {
    // 1. Save & Retrieve Authored Lesson Activities
    await saveLessonAuthoredActivities(tempCompanyId, tempLessonId, customActivities);
    const fetched = await getLessonAuthoredActivities(tempLessonId);
    assert.strictEqual(fetched.length, 2, "Expected 2 authored activities");
    assert.strictEqual(fetched[0].type, "MATCHING");
    assert.strictEqual(fetched[1].type, "ORDERING");

    const batch = await getBatchLessonAuthoredActivities([tempLessonId]);
    assert.strictEqual(batch[tempLessonId]?.length, 2, "Expected batch lookup to return 2 activities");
    console.log("[PASS] 1. Lesson activity authoring persistence & batch retrieval");

    // 2. Dry-run Weekly Digest Delivery
    const digestRes = await deliverWeeklyLearningImpactDigests({
      companyId: tempCompanyId,
      dryRun: true,
    });
    assert.ok(digestRes.weekKey.includes("-W"), "Expected ISO week key");
    assert.strictEqual(digestRes.companiesProcessed, 1, "Expected 1 company processed");
    console.log("[PASS] 2. Weekly learning-impact digest dry-run execution");

    console.log("ALL AUTHORING & DIGEST CHECKS PASSED (2/2)");
  } finally {
    await prisma.aIAgentMemory.deleteMany({
      where: {
        companyId: tempCompanyId,
        scope: "CONVERSATION",
        key: `lesson_activities:${tempLessonId}`,
      },
    });
    console.log("[CLEANUP] Removed temporary lesson activity records");
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
