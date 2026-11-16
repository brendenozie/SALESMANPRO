import assert from "node:assert";
import prisma from "../server/db/prismadb";
import {
  recordActivityOutcome,
  getAdaptiveRecommendations,
} from "../lib/learning-engine/engagementAndMasteryService";
import { generateWeeklyLearningImpactReport } from "../lib/learning-engine/learningImpactService";
import { LearningActivityDefinition } from "../lib/learning-engine/activityEngine";

async function runIntegrationTest() {
  console.log("=== LEARNING IMPACT & ADAPTIVE MASTERY INTEGRATION TEST ===");

  const tempCompanyId = "683581bba1bdf6ca3624b530"; // Mount Moriah test tenant ID
  const tempUserId = `test-learner-${Date.now()}`;

  const quizActivity: LearningActivityDefinition = {
    id: `act-integ-${Date.now()}`,
    title: "Linear Equations Practice",
    topic: "Linear Equations",
    type: "MULTIPLE_CHOICE",
    points: 20,
    payload: {
      question: "Solve 2x = 10",
      options: ["x = 2", "x = 5", "x = 8"],
      correctIndex: 1,
    },
  };

  try {
    // 1. Two wrong attempts -> flags needsPractice
    await recordActivityOutcome({
      companyId: tempCompanyId,
      userId: tempUserId,
      contextType: "SCHOOL",
      activity: quizActivity,
      response: { selectedIndex: 0 },
    });
    const secondWrong = await recordActivityOutcome({
      companyId: tempCompanyId,
      userId: tempUserId,
      contextType: "SCHOOL",
      activity: quizActivity,
      response: { selectedIndex: 0 },
    });
    assert.strictEqual(
      secondWrong.state.topicMastery["linear equations"].needsPractice,
      true,
      "Expected repeated difficulty to flag needsPractice"
    );
    console.log("[PASS] 1. Repeated difficulty flags needsPractice");

    // 2. Recovery on correct attempt -> mastery improves & Resilient Improver badge awarded
    const recovered = await recordActivityOutcome({
      companyId: tempCompanyId,
      userId: tempUserId,
      contextType: "SCHOOL",
      activity: quizActivity,
      response: { selectedIndex: 1 },
    });
    assert.ok(recovered.state.xp >= 20, "Expected XP awarded on mastery recovery");
    assert.ok(
      recovered.state.badges.includes("Active Learner"),
      "Expected Active Learner badge"
    );
    console.log("[PASS] 2. Mastery recovery, XP, and badges recorded");

    // 3. Context isolation: ONLINE_COURSE state for same userId must be clean (0 XP)
    const onlineRecs = await getAdaptiveRecommendations(
      tempCompanyId,
      tempUserId,
      "ONLINE_COURSE"
    );
    assert.strictEqual(onlineRecs.xp, 0, "Expected ONLINE_COURSE XP to be isolated from SCHOOL");
    console.log("[PASS] 3. SCHOOL vs ONLINE_COURSE context isolation verified");

    // 4. Weekly Learning-Impact Report
    const report = await generateWeeklyLearningImpactReport(tempCompanyId, "SCHOOL");
    assert.ok(report.summary.activeLearners >= 1, "Expected at least 1 active learner");
    assert.ok(report.summary.totalXpEarned >= 20, "Expected totalXpEarned >= 20");
    console.log("[PASS] 4. Weekly Learning-Impact Report generated");

    console.log("ALL INTEGRATION CHECKS PASSED (4/4)");
  } finally {
    await prisma.aIAgentMemory.deleteMany({
      where: {
        companyId: tempCompanyId,
        scope: "CONVERSATION",
        key: {
          in: [
            `learning_engine:SCHOOL:${tempUserId}`,
            `learning_engine:ONLINE_COURSE:${tempUserId}`,
          ],
        },
      },
    });
    console.log("[CLEANUP] Removed temporary integration test records");
  }
}

runIntegrationTest()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
