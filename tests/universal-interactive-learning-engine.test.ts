import assert from "assert";
import React from "react";
import ReactDOMServer from "react-dom/server";
import {
  adaptLegacyActivityToUniversal,
  buildMasteringFractionsActivity,
  evaluateLearningActivity,
  isPublishableInteractiveActivity,
  LearningActivityDefinition,
  validateInteractiveActivitySchema,
} from "../lib/learning-engine/activityEngine";
import {
  buildDeterministicActivityFromObjective,
  selectInteractionPatternForObjective,
} from "../lib/learning-engine/activityIntelligence";
import ActivityRenderer from "../components/learning/ActivityRenderer";

function runCertificationSuite() {
  console.log("=== UNIVERSAL INTERACTIVE LEARNING EXPERIENCE ENGINE CERTIFICATION ===");

  // 1. Mastering Fractions & Equivalent Parts (Multi-Stage End-to-End)
  const fractions = buildMasteringFractionsActivity();
  assert.strictEqual(fractions.type, "MULTI_STAGE");
  assert.strictEqual(isPublishableInteractiveActivity(fractions), true);

  const fractionsPass = evaluateLearningActivity(fractions, {
    stages: {
      "stage-1-visual": { shadedNumerator: 2, denominator: 4, explored: true },
      "stage-2-matching": {
        mappings: { f1: "3/6", f2: "4/6", f3: "6/8", f4: "2/8" },
      },
      "stage-3-challenge": { selectedIndex: 1 },
    },
  });
  assert.strictEqual(fractionsPass.passed, true);
  assert.strictEqual(fractionsPass.scorePercent, 100);
  assert.strictEqual(fractionsPass.earnedPoints, 40);

  const fractionsPartial = evaluateLearningActivity(fractions, {
    stages: {
      "stage-1-visual": { explored: true },
      "stage-2-matching": {
        mappings: { f1: "3/6", f2: "2/8", f3: "6/8", f4: "4/6" },
      },
      "stage-3-challenge": { selectedIndex: 0 },
    },
  });
  assert.strictEqual(fractionsPartial.passed, false);
  assert.ok(fractionsPartial.areasForPractice && fractionsPartial.areasForPractice.length > 0);
  console.log("[PASS] 1. Mastering Fractions & Equivalent Parts (Multi-Stage E2E)");

  // 2. Multiple-choice Mathematics
  const mcqMath: LearningActivityDefinition = {
    id: "test-mcq-math",
    title: "Equivalent Fractions MCQ",
    type: "MULTIPLE_CHOICE",
    points: 10,
    payload: {
      question: "Which fraction is equivalent to 1/2?",
      options: ["2/3", "3/6", "4/5", "3/8"],
      correctIndex: 1,
      visualFraction: { numerator: 1, denominator: 2, shape: "circle" },
      explanation: "3/6 is half of 6, just like 1/2.",
    },
  };
  assert.strictEqual(evaluateLearningActivity(mcqMath, { selectedIndex: 1 }).passed, true);
  assert.strictEqual(evaluateLearningActivity(mcqMath, { selectedIndex: 2 }).passed, false);
  console.log("[PASS] 2. Multiple-Choice Mathematics");

  // 3. Fill-in-the-Blank Language & Math Exercise
  const fitb: LearningActivityDefinition = {
    id: "test-fitb",
    title: "Fraction & Grammar Cloze",
    type: "FILL_IN_THE_BLANK",
    points: 15,
    payload: {
      prompt: "Fill in the missing terms:",
      segments: [
        { type: "text", value: "The top number of a fraction is the " },
        { type: "blank", blankId: "b1", acceptedAnswers: ["numerator"], inputType: "text" },
        { type: "text", value: " and 1/2 equals " },
        { type: "blank", blankId: "b2", acceptedAnswers: ["2/4", "0.5"], inputType: "math" },
      ],
    },
  };
  const fitbOk = evaluateLearningActivity(fitb, { blanks: { b1: "Numerator", b2: "2/4" } });
  assert.strictEqual(fitbOk.passed, true);
  assert.strictEqual(fitbOk.scorePercent, 100);
  console.log("[PASS] 3. Fill-in-the-Blank Exercise");

  // 4. Categorization (Drag-and-Drop / Tap-to-Sort)
  const cat: LearningActivityDefinition = buildDeterministicActivityFromObjective({
    topic: "Proper vs Improper Fractions",
    preferredType: "CATEGORIZATION",
  });
  const catOk = evaluateLearningActivity(cat, {
    assignments: { i1: "cat-a", i2: "cat-a", i3: "cat-b", i4: "cat-b" },
  });
  assert.strictEqual(catOk.passed, true);
  assert.strictEqual(catOk.scorePercent, 100);
  console.log("[PASS] 4. Categorization & Sorting");

  // 5. Ordering & Sequencing
  const ord: LearningActivityDefinition = buildDeterministicActivityFromObjective({
    topic: "Solving Equations",
    preferredType: "ORDERING",
  });
  assert.strictEqual(
    evaluateLearningActivity(ord, { orderedIds: ["step-1", "step-2", "step-3"] }).passed,
    true
  );
  assert.strictEqual(
    evaluateLearningActivity(ord, { orderedIds: ["step-2", "step-1", "step-3"] }).passed,
    false
  );
  console.log("[PASS] 5. Ordering & Sequencing");

  // 6. Interactive Diagram Labeling
  const diag: LearningActivityDefinition = buildDeterministicActivityFromObjective({
    topic: "Parts of a Flowering Plant",
    preferredType: "DIAGRAM_LABELING",
  });
  const diagOk = evaluateLearningActivity(diag, {
    labels: { h1: "Flower", h2: "Leaf", h3: "Stem", h4: "Roots" },
  });
  assert.strictEqual(diagOk.passed, true);
  assert.strictEqual(diagOk.scorePercent, 100);
  console.log("[PASS] 6. Interactive Diagram Labeling");

  // 7. Flashcards & Memory Interaction
  const fc: LearningActivityDefinition = buildDeterministicActivityFromObjective({
    topic: "Cell Biology",
    learningObjectives: ["Mitochondria produces ATP", "Nucleus stores DNA"],
    preferredType: "FLASHCARDS",
  });
  assert.strictEqual(
    evaluateLearningActivity(fc, { masteredIds: ["fc-1", "fc-2"] }).passed,
    true
  );
  console.log("[PASS] 7. Flashcards & Memory Interaction");

  // 8. Scenario-Based Decision-Making
  const scen: LearningActivityDefinition = buildDeterministicActivityFromObjective({
    topic: "Scientific Collaboration",
    preferredType: "SCENARIO",
  });
  assert.strictEqual(evaluateLearningActivity(scen, { choiceId: "c1" }).passed, true);
  assert.strictEqual(evaluateLearningActivity(scen, { choiceId: "c2" }).passed, false);
  console.log("[PASS] 8. Scenario-Based Decision-Making");

  // 9. True/False & Word/Language & Interactive Math
  const tf = buildDeterministicActivityFromObjective({
    topic: "Fractions",
    preferredType: "TRUE_FALSE",
  });
  assert.strictEqual(
    evaluateLearningActivity(tf, { answers: { "tf-1": true, "tf-2": false } }).passed,
    true
  );
  const word = buildDeterministicActivityFromObjective({
    topic: "Fractions",
    preferredType: "WORD_LANGUAGE",
  });
  assert.strictEqual(evaluateLearningActivity(word, { word: "FRACTION" }).passed, true);
  const mathNL = buildDeterministicActivityFromObjective({
    topic: "Number Line",
    preferredType: "INTERACTIVE_MATH",
  });
  assert.strictEqual(evaluateLearningActivity(mathNL, { answer: "1/2" }).passed, true);
  console.log("[PASS] 9. True/False, Word/Language & Interactive Math");

  // 10. Structured Schema Validation Gate (Reject description-only activities)
  const badActivity = {
    id: "bad-1",
    title: "Mastering Fractions",
    description: "Read about fractions.",
    instructions: "Match them.",
  } as any;
  const badCheck = validateInteractiveActivitySchema(badActivity);
  assert.strictEqual(badCheck.valid, false);
  assert.ok(badCheck.errors.length > 0);
  console.log("[PASS] 10. Schema validation rejects description-only activities");

  // 11. Activity Intelligence Layer Pattern Selection
  assert.strictEqual(
    selectInteractionPatternForObjective({ topic: "Understanding Equivalent Fractions" })
      .recommendedType,
    "MULTI_STAGE"
  );
  assert.strictEqual(
    selectInteractionPatternForObjective({ topic: "Label the Parts of a Plant Cell Diagram" })
      .recommendedType,
    "DIAGRAM_LABELING"
  );
  assert.strictEqual(
    selectInteractionPatternForObjective({ topic: "Classify Living vs Non-Living Things" })
      .recommendedType,
    "CATEGORIZATION"
  );
  assert.strictEqual(
    selectInteractionPatternForObjective({ topic: "Chronological Steps of the Water Cycle" })
      .recommendedType,
    "ORDERING"
  );
  console.log("[PASS] 11. Activity Intelligence Layer selects pedagogically optimal patterns");

  // 12. Legacy Activity Adapter (Existing stored records)
  const legacyFractions = adaptLegacyActivityToUniversal({
    id: "legacy-frac-1",
    title: "Mastering Fractions and Equivalent Parts",
    description:
      "A fraction represents a part of a whole number, and equivalent fractions are different fractions that name the exact same amount or value.",
    instructions: "Test your knowledge by identifying equivalent fractions.",
  });
  assert.strictEqual(legacyFractions.type, "MULTI_STAGE");
  assert.strictEqual(isPublishableInteractiveActivity(legacyFractions), true);

  const legacyPuzzle = adaptLegacyActivityToUniversal({
    id: "legacy-puz-1",
    title: "Safari Match",
    content: {
      pairs: [
        { id: "1", word: "Lion", image: "🦁" },
        { id: "2", word: "Elephant", image: "🐘" },
      ],
    },
  });
  assert.strictEqual(legacyPuzzle.type, "MATCHING");
  assert.strictEqual(isPublishableInteractiveActivity(legacyPuzzle), true);
  console.log("[PASS] 12. Legacy Activity Adapter upgrades stored records safely");

  // 13. Universal ActivityRenderer SSR Render Certification across all interaction types
  const renderables: LearningActivityDefinition[] = [
    fractions,
    mcqMath,
    fitb,
    cat,
    ord,
    diag,
    fc,
    scen,
    tf,
    word,
    mathNL,
  ];
  for (const act of renderables) {
    const html = ReactDOMServer.renderToString(
      React.createElement(ActivityRenderer, { activity: act })
    );
    const escapedTitle = act.title.replace(/&/g, "&amp;");
    assert.ok(
      html.includes(act.title) || html.includes(escapedTitle),
      `Expected rendered HTML to include title: ${act.title}`
    );
  }
  console.log(`[PASS] 13. Universal ActivityRenderer SSR rendered all ${renderables.length} interaction types cleanly`);

  console.log("ALL UNIVERSAL INTERACTIVE LEARNING ENGINE CERTIFICATION CHECKS PASSED (13/13)");
}

runCertificationSuite();
