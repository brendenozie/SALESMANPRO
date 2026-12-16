import assert from "node:assert";
import {
  evaluateLearningActivity,
  buildDefaultLessonActivities,
  LearningActivityDefinition,
} from "../lib/learning-engine/activityEngine";
import { computeNextSpacedRepetition } from "../lib/learning-engine/engagementAndMasteryService";

function runTests() {
  console.log("=== LEARNING & ENGAGEMENT ENGINE UNIT TESTS ===");

  // 1. Multiple Choice
  const mcq: LearningActivityDefinition = {
    id: "act-mcq-1",
    title: "Fractions Check",
    type: "MULTIPLE_CHOICE",
    points: 10,
    payload: {
      question: "What is 1/2 + 1/4?",
      options: ["1/4", "3/4", "2/6"],
      correctIndex: 1,
      hint: "Find a common denominator of 4.",
    },
  };
  assert.strictEqual(evaluateLearningActivity(mcq, { selectedIndex: 1 }).passed, true);
  assert.strictEqual(evaluateLearningActivity(mcq, { selectedIndex: 0 }).passed, false);
  console.log("[PASS] 1. MULTIPLE_CHOICE evaluation");

  // 2. Short Answer
  const sa: LearningActivityDefinition = {
    id: "act-sa-1",
    title: "Photosynthesis",
    type: "SHORT_ANSWER",
    points: 10,
    payload: {
      question: "Which gas do plants absorb during photosynthesis?",
      acceptedAnswers: ["carbon dioxide", "co2"],
    },
  };
  assert.strictEqual(evaluateLearningActivity(sa, { text: "CO2" }).passed, true);
  assert.strictEqual(evaluateLearningActivity(sa, { text: "oxygen" }).passed, false);
  console.log("[PASS] 2. SHORT_ANSWER evaluation");

  // 3. Flashcards
  const fc: LearningActivityDefinition = {
    id: "act-fc-1",
    title: "Key Terms",
    type: "FLASHCARDS",
    points: 10,
    payload: {
      cards: [
        { id: "c1", front: "Term 1", back: "Def 1" },
        { id: "c2", front: "Term 2", back: "Def 2" },
      ],
    },
  };
  assert.strictEqual(evaluateLearningActivity(fc, { masteredIds: ["c1", "c2"] }).passed, true);
  assert.strictEqual(evaluateLearningActivity(fc, { masteredIds: ["c1"] }).scorePercent, 50);
  console.log("[PASS] 3. FLASHCARDS evaluation");

  // 4. Matching
  const match: LearningActivityDefinition = {
    id: "act-match-1",
    title: "Match Concepts",
    type: "MATCHING",
    points: 10,
    payload: {
      pairs: [
        { id: "p1", left: "HTTP", right: "Protocol" },
        { id: "p2", left: "JSON", right: "Data Format" },
      ],
    },
  };
  assert.strictEqual(
    evaluateLearningActivity(match, { mappings: { p1: "Protocol", p2: "Data Format" } }).scorePercent,
    100
  );
  console.log("[PASS] 4. MATCHING evaluation");

  // 5. Ordering
  const ord: LearningActivityDefinition = {
    id: "act-ord-1",
    title: "Scientific Method",
    type: "ORDERING",
    points: 10,
    payload: {
      items: [
        { id: "s1", label: "Observe" },
        { id: "s2", label: "Hypothesize" },
        { id: "s3", label: "Test" },
      ],
    },
  };
  assert.strictEqual(
    evaluateLearningActivity(ord, { orderedIds: ["s1", "s2", "s3"] }).passed,
    true
  );
  assert.strictEqual(
    evaluateLearningActivity(ord, { orderedIds: ["s2", "s1", "s3"] }).passed,
    false
  );
  console.log("[PASS] 5. ORDERING evaluation");

  // 6. Scenario
  const scen: LearningActivityDefinition = {
    id: "act-scen-1",
    title: "Lab Safety",
    type: "SCENARIO",
    points: 10,
    payload: {
      scenario: "A beaker spills on the bench.",
      question: "What is your first action?",
      choices: [
        { id: "a", label: "Alert the teacher & follow spill protocol", isOptimal: true, feedback: "Safe choice." },
        { id: "b", label: "Ignore it", isOptimal: false, feedback: "Unsafe." },
      ],
    },
  };
  assert.strictEqual(evaluateLearningActivity(scen, { choiceId: "a" }).passed, true);
  assert.strictEqual(evaluateLearningActivity(scen, { choiceId: "b" }).passed, false);
  console.log("[PASS] 6. SCENARIO evaluation");

  // 7. Step by Step
  const sbs: LearningActivityDefinition = {
    id: "act-sbs-1",
    title: "Linear Equation",
    type: "STEP_BY_STEP",
    points: 10,
    payload: {
      problem: "Solve 2x + 4 = 10",
      steps: [
        { id: "st1", prompt: "Subtract 4 from both sides: 2x = ?", expectedAnswer: "6" },
        { id: "st2", prompt: "Divide by 2: x = ?", expectedAnswer: "3" },
      ],
    },
  };
  assert.strictEqual(
    evaluateLearningActivity(sbs, { steps: { st1: "6", st2: "3" } }).scorePercent,
    100
  );
  console.log("[PASS] 7. STEP_BY_STEP evaluation");

  // 8. Reflection & Default Lesson Activities
  const defaults = buildDefaultLessonActivities({
    id: "lesson-1",
    title: "Intro to Algebra",
    objectives: ["Understand variables", "Solve 1-step equations"],
  });
  assert.strictEqual(defaults.length, 2);
  assert.strictEqual(
    evaluateLearningActivity(defaults[1], {
      text: "Variables represent unknown values that we can solve for systematically.",
    }).passed,
    true
  );
  console.log("[PASS] 8. REFLECTION & buildDefaultLessonActivities");

  // 9. SM-2 Spaced Repetition interval calculation
  const sr1 = computeNextSpacedRepetition({}, 90);
  assert.strictEqual(sr1.repetitionCount, 1);
  assert.strictEqual(sr1.intervalDays, 1);
  const sr2 = computeNextSpacedRepetition(sr1, 95);
  assert.strictEqual(sr2.repetitionCount, 2);
  assert.strictEqual(sr2.intervalDays, 3);
  const srReset = computeNextSpacedRepetition(sr2, 30);
  assert.strictEqual(srReset.repetitionCount, 0);
  assert.strictEqual(srReset.intervalDays, 1);
  console.log("[PASS] 9. SM-2 Spaced Repetition intervals");

  console.log("ALL LEARNING ENGINE CHECKS PASSED (9/9)");
}

runTests();
