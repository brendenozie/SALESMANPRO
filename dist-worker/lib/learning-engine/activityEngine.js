"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildDefaultLessonActivities = exports.evaluateLearningActivity = void 0;
/**
 * Deterministic server/client-safe evaluator for all structured learning activity types.
 */
function evaluateLearningActivity(activity, response) {
    const maxPoints = activity.points ?? 10;
    switch (activity.type) {
        case "MULTIPLE_CHOICE": {
            const p = activity.payload;
            const selected = Number(response?.selectedIndex);
            const passed = selected === p.correctIndex;
            return {
                passed,
                scorePercent: passed ? 100 : 0,
                earnedPoints: passed ? maxPoints : 0,
                maxPoints,
                feedback: passed
                    ? p.explanation || "Great job! That is correct."
                    : p.hint || p.explanation || "Not quite—review the concept and try again.",
            };
        }
        case "SHORT_ANSWER": {
            const p = activity.payload;
            const given = String(response?.text || "").trim().toLowerCase();
            const accepted = (p.acceptedAnswers || []).map((a) => a.trim().toLowerCase());
            const passed = Boolean(given) && accepted.some((a) => given === a || given.includes(a));
            return {
                passed,
                scorePercent: passed ? 100 : 0,
                earnedPoints: passed ? maxPoints : 0,
                maxPoints,
                feedback: passed
                    ? p.explanation || "Well reasoned! Your answer matches the key concept."
                    : p.hint || "Try focusing on the core term or principle from the lesson.",
            };
        }
        case "FLASHCARDS": {
            const p = activity.payload;
            const total = p.cards.length || 1;
            const masteredIds = Array.isArray(response?.masteredIds) ? response.masteredIds : [];
            const scorePercent = Math.round((Math.min(total, masteredIds.length) / total) * 100);
            const passed = scorePercent >= 70;
            return {
                passed,
                scorePercent,
                earnedPoints: Math.round((scorePercent / 100) * maxPoints),
                maxPoints,
                feedback: passed
                    ? `Awesome! You reviewed and mastered ${masteredIds.length} of ${total} cards.`
                    : `You marked ${masteredIds.length} of ${total} cards as mastered. Flip the remaining cards to build retention.`,
            };
        }
        case "MATCHING": {
            const p = activity.payload;
            const mappings = response?.mappings || {};
            const total = p.pairs.length || 1;
            let correct = 0;
            for (const pair of p.pairs) {
                if (mappings[pair.id] === pair.right)
                    correct++;
            }
            const scorePercent = Math.round((correct / total) * 100);
            const passed = scorePercent >= 70;
            return {
                passed,
                scorePercent,
                earnedPoints: Math.round((scorePercent / 100) * maxPoints),
                maxPoints,
                feedback: passed
                    ? `Matched ${correct} of ${total} pairs accurately!`
                    : `You matched ${correct} of ${total} pairs. Check the definitions and adjust your remaining matches.`,
            };
        }
        case "ORDERING": {
            const p = activity.payload;
            const orderedIds = Array.isArray(response?.orderedIds) ? response.orderedIds : [];
            const total = p.items.length || 1;
            let inPlace = 0;
            p.items.forEach((item, idx) => {
                if (orderedIds[idx] === item.id)
                    inPlace++;
            });
            const scorePercent = Math.round((inPlace / total) * 100);
            const passed = scorePercent === 100;
            return {
                passed,
                scorePercent,
                earnedPoints: Math.round((scorePercent / 100) * maxPoints),
                maxPoints,
                feedback: passed
                    ? "Perfect sequence! Every step is in the right order."
                    : `${inPlace} of ${total} steps are in the right position. Think about what comes first.`,
            };
        }
        case "SCENARIO": {
            const p = activity.payload;
            const choice = p.choices.find((c) => c.id === response?.choiceId);
            if (!choice) {
                return {
                    passed: false,
                    scorePercent: 0,
                    earnedPoints: 0,
                    maxPoints,
                    feedback: "Select an option to see how your decision plays out.",
                };
            }
            return {
                passed: choice.isOptimal,
                scorePercent: choice.isOptimal ? 100 : 40,
                earnedPoints: choice.isOptimal ? maxPoints : Math.round(maxPoints * 0.4),
                maxPoints,
                feedback: choice.feedback,
            };
        }
        case "STEP_BY_STEP": {
            const p = activity.payload;
            const answers = response?.steps || {};
            const total = p.steps.length || 1;
            let correct = 0;
            for (const step of p.steps) {
                const given = String(answers[step.id] || "").trim().toLowerCase();
                const expected = step.expectedAnswer.trim().toLowerCase();
                if (given && (given === expected || given.includes(expected))) {
                    correct++;
                }
            }
            const scorePercent = Math.round((correct / total) * 100);
            const passed = scorePercent >= 70;
            return {
                passed,
                scorePercent,
                earnedPoints: Math.round((scorePercent / 100) * maxPoints),
                maxPoints,
                feedback: passed
                    ? `Solved ${correct} of ${total} steps cleanly!`
                    : `Completed ${correct} of ${total} steps. Use the hints on any step you're unsure about.`,
            };
        }
        case "REFLECTION": {
            const p = activity.payload;
            const text = String(response?.text || "").trim();
            const minLen = p.minLength ?? 20;
            const passed = text.length >= minLen;
            return {
                passed,
                scorePercent: passed ? 100 : Math.round((text.length / minLen) * 100),
                earnedPoints: passed ? maxPoints : 0,
                maxPoints,
                feedback: passed
                    ? "Thoughtful reflection saved! Writing out what you learned strengthens long-term retention."
                    : `Write at least ${minLen} characters to capture your reflection.`,
            };
        }
        default:
            return {
                passed: false,
                scorePercent: 0,
                earnedPoints: 0,
                maxPoints,
                feedback: "Unsupported activity type.",
            };
    }
}
exports.evaluateLearningActivity = evaluateLearningActivity;
/**
 * Derives interactive practice activities from a lesson's objectives/title when explicit activities aren't authored yet.
 */
function buildDefaultLessonActivities(lesson) {
    const objectives = (lesson.objectives || []).filter(Boolean);
    const cards = objectives.length > 0
        ? objectives.map((obj, i) => ({
            id: `${lesson.id}-obj-${i}`,
            front: `Key Objective ${i + 1}: ${lesson.title}`,
            back: obj,
        }))
        : [
            {
                id: `${lesson.id}-obj-0`,
                front: `Core Concept: ${lesson.title}`,
                back: lesson.description || `Summarize the main takeaway from ${lesson.title} in your own words.`,
            },
        ];
    return [
        {
            id: `${lesson.id}-flashcards`,
            title: `Concept Flashcards: ${lesson.title}`,
            type: "FLASHCARDS",
            topic: lesson.title,
            points: 10,
            payload: { cards },
        },
        {
            id: `${lesson.id}-reflection`,
            title: "Quick Reflection & Takeaway",
            type: "REFLECTION",
            topic: lesson.title,
            points: 10,
            payload: {
                prompt: `In 1–2 sentences, explain what you learned in "${lesson.title}" and how you would apply it.`,
                guidingQuestions: objectives.slice(0, 2),
                minLength: 20,
            },
        },
    ];
}
exports.buildDefaultLessonActivities = buildDefaultLessonActivities;
