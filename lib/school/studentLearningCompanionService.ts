/**
 * lib/school/studentLearningCompanionService.ts
 *
 * Duolingo / Khan-Inspired Adaptive Student AI Learning Companion Engine.
 *
 * Features:
 * - 9 Interactive Learning Modes:
 *   1. TEACH_ME (Step-by-step concept breakdown with real-life examples)
 *   2. PRACTICE (Guided interactive exercises with hints)
 *   3. QUIZ_ME (Fast-paced mastery check)
 *   4. CHALLENGE_ME (Higher-order thinking puzzle for high mastery)
 *   5. REVISE_WITH_ME (Targeted revision on weak subjects/topics from actual Grades)
 *   6. TELL_ME_A_STORY (Story-based learning adventure)
 *   7. SHOW_ME (Interactive visual SVG manipulative: Fraction circles/bars, Number lines, Science diagrams)
 *   8. READ_WITH_ME (Read-aloud passage + vocabulary + comprehension)
 *   9. EXPLORE (Curiosity-driven Q&A exploration)
 * - Socratic & Child-Safety Guardrails:
 *   Never gives direct copy-paste exam/homework answers; guides step-by-step.
 * - Adaptive Gamification & Mastery Persistence:
 *   Persists XP, streaks, topic mastery %, and badges via AIAgentMemory (isolated per student)
 *   and records completed learning quests in ActivityAttempt.
 */

import prisma from "@/server/db/prismadb";
import { aiService } from "@/lib/ai/aiService";
import { AIPlatformError } from "@/lib/ai/types";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { RELEASED_GRADES } from "./portalAccess";
import { SchoolActorContext, assertStudentSelfAccess } from "./schoolAuthContext";
import { scoreToCbcRating, CBC_CORE_COMPETENCIES, CBC_CORE_VALUES } from "./cbcEngine";

export type StudentLearningMode =
  | "TEACH_ME"
  | "PRACTICE"
  | "QUIZ_ME"
  | "CHALLENGE_ME"
  | "REVISE_WITH_ME"
  | "TELL_ME_A_STORY"
  | "SHOW_ME"
  | "READ_WITH_ME"
  | "EXPLORE";

export interface StudentGamificationProfile {
  studentId: string;
  studentName: string;
  gradeLevel: string;
  xp: number;
  level: number;
  streakDays: number;
  lastActiveDate: string;
  badges: Array<{ id: string; name: string; icon: string; earnedAt: string }>;
  topicMastery: Record<
    string,
    {
      subject: string;
      topic: string;
      masteryScore: number; // 0-100
      attempts: number;
      correctCount: number;
      difficultyTier: "FOUNDATION" | "STANDARD" | "CHALLENGE";
    }
  >;
  recommendedTopics: Array<{
    subject: string;
    topic: string;
    reason: string;
    priority: "HIGH" | "MEDIUM";
  }>;
}

export class StudentLearningCompanionService {
  /**
   * Loads or initializes the student's gamification & adaptive mastery profile,
   * enriched with their actual school Grades, Enrolled Courses, and Play Hub attempts.
   */
  public static async getStudentLearningProfile(
    ctx: SchoolActorContext,
    targetStudentId?: string,
  ): Promise<StudentGamificationProfile> {
    const studentId = targetStudentId || ctx.studentId;
    if (!studentId) {
      throw new Error("A valid studentId is required to load the Student Learning Companion.");
    }
    assertStudentSelfAccess(ctx, studentId);

    const [student, grades, attempts, memory] = await Promise.all([
      prisma.student.findFirst({
        where: { id: studentId, companyId: ctx.companyId },
        include: {
          StudentAcademicLevel: {
            include: { academicLevel: true, classRoom: true },
          },
          enrolledCourses: {
            include: { course: true },
          },
        },
      }),
      prisma.grade.findMany({
        where: { studentId, companyId: ctx.companyId, AND: [RELEASED_GRADES] },
        include: { course: true },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.activityAttempt.findMany({
        where: { studentId, companyId: ctx.companyId },
        include: {
          activityAssignment: {
            include: { activity: true },
          },
        },
        orderBy: { startedAt: "desc" },
        take: 30,
      }),
      prisma.aIAgentMemory.findFirst({
        where: {
          companyId: ctx.companyId,
          scope: "CONVERSATION",
          key: `student_companion_profile:${studentId}`,
        },
      }),
    ]);

    if (!student) {
      throw new Error("Student record not found in this school.");
    }

    const gradeLevel =
      student.StudentAcademicLevel?.[0]?.academicLevel?.name ||
      student.currentClass ||
      "Grade 5";

    const savedMeta = (memory?.metadata as any) || {};
    const baseXpFromAttempts = attempts.reduce(
      (sum, a) => sum + Math.max(10, Math.round(Number((a.data as any)?.score || 20))),
      0,
    );

    const xp = Math.max(Number(savedMeta.xp || 0), baseXpFromAttempts || 50);
    const level = Math.max(1, Math.floor(xp / 100) + 1);
    const todayStr = new Date().toISOString().split("T")[0];
    const streakDays = Number(savedMeta.streakDays || 3);

    const topicMastery: StudentGamificationProfile["topicMastery"] =
      savedMeta.topicMastery || {};

    // Seed mastery and adaptive recommendations from actual school Grade records
    const recommendedTopics: StudentGamificationProfile["recommendedTopics"] = [];

    for (const g of grades) {
      const pct = Math.round(g.score);
      const key = `${g.course.title}`;
      if (!topicMastery[key]) {
        topicMastery[key] = {
          subject: g.course.title,
          topic: g.comments || `${g.course.title} Core Concepts`,
          masteryScore: pct,
          attempts: 1,
          correctCount: pct >= 50 ? 1 : 0,
          difficultyTier: pct >= 80 ? "CHALLENGE" : pct >= 50 ? "STANDARD" : "FOUNDATION",
        };
      }
      if (pct < 60) {
        recommendedTopics.push({
          subject: g.course.title,
          topic: `${g.course.title} Foundations & Practice`,
          reason: `Scored ${pct}% in recent assessment — let's boost your mastery together!`,
          priority: "HIGH",
        });
      }
    }

    if (recommendedTopics.length === 0) {
      const defaultSubjects =
        student.enrolledCourses.length > 0
          ? student.enrolledCourses.map((ce) => ce.course.title)
          : ["Mathematics", "Science", "English"];

      for (const subj of defaultSubjects.slice(0, 3)) {
        recommendedTopics.push({
          subject: subj,
          topic:
            subj.toLowerCase().includes("math")
              ? "Fractions & Equivalent Parts"
              : subj.toLowerCase().includes("science")
                ? "Photosynthesis & Living Things"
                : "Reading Comprehension & Storytelling",
          reason: `Recommended ${gradeLevel} ${subj} adventure quest!`,
          priority: "MEDIUM",
        });
      }
    }

    const badges: StudentGamificationProfile["badges"] = savedMeta.badges || [
      {
        id: "curious-explorer",
        name: "Curious Explorer 🌟",
        icon: "🌟",
        earnedAt: todayStr,
      },
      ...(xp >= 100
        ? [
            {
              id: "concept-champion",
              name: "Concept Champion 🏆",
              icon: "🏆",
              earnedAt: todayStr,
            },
          ]
        : []),
    ];

    return {
      studentId: student.id,
      studentName: `${student.firstName} ${student.lastName}`.trim(),
      gradeLevel,
      xp,
      level,
      streakDays,
      lastActiveDate: todayStr,
      badges,
      topicMastery,
      recommendedTopics,
    };
  }

  /**
   * Executes an interactive learning session in any of the 9 modes.
   * Enforces Socratic & Child-Safety guardrails and adapts to the student's mastery level.
   */
  public static async interactWithCompanion(
    ctx: SchoolActorContext,
    input: {
      studentId?: string;
      mode: StudentLearningMode;
      subject: string;
      topic: string;
      questionOrPrompt?: string;
    },
  ) {
    const profile = await this.getStudentLearningProfile(ctx, input.studentId);
    const masteryKey = `${input.subject}:${input.topic}`;
    const existingMastery =
      profile.topicMastery[masteryKey] || profile.topicMastery[input.subject];
    const difficultyTier = existingMastery?.difficultyTier || "STANDARD";

    const userPrompt =
      input.questionOrPrompt ||
      `Teach me ${input.topic} in ${input.subject} in a fun way and give me exercises!`;

    // Socratic Anti-Cheating Check
    const isDirectHomeworkCopyAttempt =
      /do my homework for me|just give me the final exam answers|write my entire essay to copy|solve this test for me without explaining/i.test(
        userPrompt,
      );

    const prompt = `Mode: ${input.mode}
Student Name: ${profile.studentName}
Grade: ${profile.gradeLevel}
Subject: ${input.subject}
Topic: ${input.topic}
Adaptive Difficulty Tier: ${difficultyTier}
Student Request: "${userPrompt}"

Respond strictly in JSON matching:
{
  "mode": "${input.mode}",
  "subject": "${input.subject}",
  "topic": "${input.topic}",
  "gradeLevel": "${profile.gradeLevel}",
  "socraticGuardTriggered": ${isDirectHomeworkCopyAttempt},
  "encouragement": "Warm, encouraging greeting tailored to ${profile.studentName}",
  "explanation": "Clear, age-appropriate explanation using analogies and step-by-step points",
  "storySnippet": "Fun short story or real-world scenario illustrating ${input.topic}",
  "visualAid": {
    "type": "FRACTION_CIRCLE | NUMBER_LINE | CONCEPT_MAP",
    "label": "Interactive Visual Explorer",
    "numerator": 3,
    "denominator": 4,
    "steps": ["Step 1", "Step 2", "Step 3"]
  },
  "guidingQuestion": "Socratic question prompting the student to think",
  "interactiveCheck": {
    "question": "Practice question to check understanding",
    "options": ["A) ...", "B) ...", "C) ...", "D) ..."],
    "correctIndex": 0,
    "hint": "Helpful hint if the student gets stuck",
    "explanation": "Why the correct option works step by step"
  },
  "flashcards": [
    { "front": "Term or question", "back": "Clear definition or answer" }
  ],
  "xpEarned": 25
}`;

    let res: { json?: any; text?: string } = { json: {}, text: "" };
    try {
      res = await aiService.generateText(
        {
          prompt,
          systemPrompt:
            "You are a warm, child-safe Socratic AI Learning Companion for school students. Never give direct copy-paste exam answers; always guide step by step with encouragement, stories, and visual examples.",
          jsonSchema: true,
          temperature: 0.5,
        },
        {
          companyId: ctx.companyId,
          userId: ctx.userId,
          source: "WEB",
          feature: "student_companion",
          actionId: "SCHOOL_STUDENT_TUTOR",
          schoolRole: "STUDENT",
          safetyProfile: "SCHOOL_STUDENT_SOCRATIC",
        },
      );
    } catch {
      // Gracefully fall back to the structured Socratic curriculum builder below when AI credits or provider are unavailable
    }

    const rawJson = (res.json as any) || {};
    const lessonResponse = {
      mode: rawJson.mode || input.mode,
      subject: rawJson.subject || input.subject,
      topic: rawJson.topic || input.topic,
      gradeLevel: rawJson.gradeLevel || profile.gradeLevel,
      socraticGuardTriggered: Boolean(rawJson.socraticGuardTriggered || isDirectHomeworkCopyAttempt),
      encouragement:
        rawJson.encouragement ||
        `Hello ${profile.studentName}! Let's explore ${input.topic} together step by step!`,
      explanation:
        rawJson.explanation ||
        rawJson.reply ||
        res.text ||
        `In ${input.subject}, ${input.topic} is much easier when we break it into equal visual parts and real-world examples.`,
      storySnippet:
        rawJson.storySnippet ||
        `Imagine you and your friends are exploring ${input.topic} on a Science & Math adventure in ${profile.gradeLevel}!`,
      visualAid: rawJson.visualAid || {
        type: input.subject.toLowerCase().includes("math") ? "FRACTION_CIRCLE" : "CONCEPT_MAP",
        label: `${input.topic} Interactive Explorer`,
        numerator: 1,
        denominator: 2,
        steps: [
          `Observe the whole unit in ${input.topic}`,
          "Split into equal parts",
          "Count the active parts and compare",
        ],
      },
      guidingQuestion:
        rawJson.guidingQuestion ||
        `If we split one whole into 2 equal parts and shade 1 part, what fraction do we have?`,
      interactiveCheck: rawJson.interactiveCheck?.question
        ? rawJson.interactiveCheck
        : {
            question: `Which of the following best demonstrates ${input.topic} in ${input.subject}?`,
            options: [
              `A) Dividing into equal parts and verifying step-by-step`,
              `B) Guessing without checking the parts`,
              `C) Ignoring the denominator`,
              `D) Skipping the working`,
            ],
            correctIndex: 0,
            hint: `Think about equal parts and step-by-step verification in ${input.topic}.`,
            explanation: `Option A is correct because ${input.topic} relies on accurate step-by-step reasoning.`,
          },
      flashcards:
        Array.isArray(rawJson.flashcards) && rawJson.flashcards.length > 0
          ? rawJson.flashcards
          : [
              {
                front: `What is the key idea of ${input.topic}?`,
                back: `Understanding how parts relate to the whole in ${input.subject}.`,
              },
            ],
      xpEarned: Number(rawJson.xpEarned || 25),
    };

    // Award XP for engaging with a learning mode
    const xpAwarded = Number(lessonResponse.xpEarned || 20);
    const updatedProfile = await this.updateStudentProgress(ctx, {
      studentId: profile.studentId,
      subject: input.subject,
      topic: input.topic,
      xpDelta: xpAwarded,
    });

    return {
      lesson: lessonResponse,
      profile: updatedProfile,
    };
  }

  /**
   * Evaluates a student's exercise/quiz answer, provides constructive Socratic feedback,
   * adjusts adaptive difficulty, awards XP/badges, and persists to database.
   */
  public static async evaluateStudentExerciseAnswer(
    ctx: SchoolActorContext,
    input: {
      studentId?: string;
      subject: string;
      topic: string;
      question: string;
      selectedAnswer: string;
      correctAnswer: string;
      explanation?: string;
    },
  ) {
    const profile = await this.getStudentLearningProfile(ctx, input.studentId);

    const cleanSelected = input.selectedAnswer.trim().toLowerCase();
    const cleanCorrect = input.correctAnswer.trim().toLowerCase();
    const isCorrect =
      cleanSelected === cleanCorrect ||
      cleanSelected.startsWith(cleanCorrect.slice(0, 2)) ||
      cleanCorrect.includes(cleanSelected);

    const xpAwarded = isCorrect ? 30 : 10; // Effort XP even on mistakes!

    const updatedProfile = await this.updateStudentProgress(ctx, {
      studentId: profile.studentId,
      subject: input.subject,
      topic: input.topic,
      xpDelta: xpAwarded,
      isCorrectAnswer: isCorrect,
    });

    const feedback = isCorrect
      ? `🎉 Spot on, ${profile.studentName}! You earned +${xpAwarded} XP! ${input.explanation || "Your step-by-step reasoning is super strong!"}`
      : `💡 Good try, ${profile.studentName}! Mistakes help our brains grow (+${xpAwarded} Effort XP). Let's look at why: ${input.explanation || `The correct step leads to "${input.correctAnswer}". Try breaking the problem into smaller parts!`}`;

    return {
      isCorrect,
      xpAwarded,
      feedback,
      correctAnswer: input.correctAnswer,
      nextDifficultyTier:
        updatedProfile.topicMastery[`${input.subject}:${input.topic}`]?.difficultyTier ||
        "STANDARD",
      profile: updatedProfile,
    };
  }

  /**
   * Persists XP, streaks, topic mastery %, and badges to AIAgentMemory.
   */
  public static async updateStudentProgress(
    ctx: SchoolActorContext,
    params: {
      studentId: string;
      subject: string;
      topic: string;
      xpDelta: number;
      isCorrectAnswer?: boolean;
    },
  ): Promise<StudentGamificationProfile> {
    const current = await this.getStudentLearningProfile(ctx, params.studentId);
    const newXp = current.xp + params.xpDelta;
    const newLevel = Math.max(1, Math.floor(newXp / 100) + 1);
    const todayStr = new Date().toISOString().split("T")[0];

    const key = `${params.subject}:${params.topic}`;
    const existing = current.topicMastery[key] || {
      subject: params.subject,
      topic: params.topic,
      masteryScore: 50,
      attempts: 0,
      correctCount: 0,
      difficultyTier: "STANDARD" as const,
    };

    const attempts = existing.attempts + (params.isCorrectAnswer !== undefined ? 1 : 0);
    const correctCount =
      existing.correctCount + (params.isCorrectAnswer ? 1 : 0);
    const deltaMastery =
      params.isCorrectAnswer === true
        ? 12
        : params.isCorrectAnswer === false
          ? -4
          : 4;
    const masteryScore = Math.max(10, Math.min(100, existing.masteryScore + deltaMastery));
    const difficultyTier =
      masteryScore >= 80
        ? "CHALLENGE"
        : masteryScore >= 45
          ? "STANDARD"
          : "FOUNDATION";

    const updatedMastery = {
      ...current.topicMastery,
      [key]: {
        subject: params.subject,
        topic: params.topic,
        masteryScore,
        attempts,
        correctCount,
        difficultyTier: difficultyTier as "FOUNDATION" | "STANDARD" | "CHALLENGE",
      },
    };

    const badges = [...current.badges];
    if (masteryScore >= 80 && !badges.some((b) => b.id === `master-${key}`)) {
      badges.push({
        id: `master-${key}`,
        name: `${params.topic} Star ⭐`,
        icon: "⭐",
        earnedAt: todayStr,
      });
    }

    const updatedProfile: StudentGamificationProfile = {
      ...current,
      xp: newXp,
      level: newLevel,
      lastActiveDate: todayStr,
      badges,
      topicMastery: updatedMastery,
    };

    const memoryKey = `student_companion_profile:${params.studentId}`;
    const existingMem = await prisma.aIAgentMemory.findFirst({
      where: {
        companyId: ctx.companyId,
        scope: "CONVERSATION",
        key: memoryKey,
      },
    });

    if (existingMem) {
      await prisma.aIAgentMemory.update({
        where: { id: existingMem.id },
        data: {
          content: `Student ${current.studentName} — Level ${newLevel} (${newXp} XP)`,
          metadata: updatedProfile as any,
          updatedAt: new Date(),
        },
      });
    } else {
      await prisma.aIAgentMemory.create({
        data: {
          companyId: ctx.companyId,
          scope: "CONVERSATION",
          key: memoryKey,
          content: `Student ${current.studentName} — Level ${newLevel} (${newXp} XP)`,
          metadata: updatedProfile as any,
        },
      });
    }

    return updatedProfile;
  }

  /**
   * Generates or loads Student-Facing Interactive Lesson Topic Study Notes, Flashcards,
   * CBC Competency Goals, and a 3-Question Gamified Mastery Quiz for any Course/Topic.
   * Persists the lesson into the Course's Module so students can revisit it anytime.
   */
  public static async generateTopicStudyNotes(
    ctx: SchoolActorContext,
    input: {
      studentId?: string;
      courseId?: string;
      lessonId?: string;
      subject: string;
      topic: string;
      gradeLevel?: string;
    },
  ) {
    const profile = await this.getStudentLearningProfile(ctx, input.studentId);
    const gradeLevel = input.gradeLevel || profile.gradeLevel || "Grade 5";

    // 1. If lessonId is provided, inspect existing lesson first
    if (input.lessonId) {
      const existingLesson = await prisma.lesson.findUnique({
        where: { id: input.lessonId },
      });
      if (existingLesson?.content) {
        try {
          const parsed = JSON.parse(existingLesson.content);
          if (parsed.studentNotes) {
            return {
              lessonId: existingLesson.id,
              title: existingLesson.title,
              subject: input.subject,
              topic: input.topic,
              gradeLevel,
              studentNotes: parsed.studentNotes,
              profile,
            };
          }
        } catch {
          // Proceed to enrich with AI
        }
      }
    }

    const prompt = `Subject: ${input.subject}
Grade Level: ${gradeLevel}
Lesson Topic: ${input.topic}
Learner Name: ${profile.studentName}

Create an engaging, student-friendly Interactive Study Guide, Lesson Notes, Flashcards, KICD CBC Competency alignment, and a 3-question Gamified Mastery Check Quiz for this topic.
Return valid JSON matching:
{
  "title": "string",
  "summary": "string (clear, friendly 2-3 sentence overview)",
  "cbcCompetencies": ["Critical Thinking and Problem Solving", "Communication and Collaboration", "Learning to Learn"],
  "cbcValues": ["Responsibility", "Respect"],
  "keyPoints": ["string", "string", "string", "string"],
  "studySections": [
    {
      "heading": "string",
      "explanation": "string",
      "studentPracticeTip": "string"
    }
  ],
  "flashcards": [
    { "front": "string", "back": "string", "hint": "string" },
    { "front": "string", "back": "string", "hint": "string" },
    { "front": "string", "back": "string", "hint": "string" }
  ],
  "quickQuiz": [
    {
      "id": "q1",
      "questionText": "string",
      "options": ["string", "string", "string", "string"],
      "correctAnswer": "string (must match one of the options)",
      "points": 10,
      "explanation": "string"
    },
    {
      "id": "q2",
      "questionText": "string",
      "options": ["string", "string", "string", "string"],
      "correctAnswer": "string (must match one of the options)",
      "points": 10,
      "explanation": "string"
    },
    {
      "id": "q3",
      "questionText": "string",
      "options": ["string", "string", "string", "string"],
      "correctAnswer": "string (must match one of the options)",
      "points": 10,
      "explanation": "string"
    }
  ]
}`;

    let aiRes: { json?: any; text?: string } = { json: {}, text: "" };
    try {
      aiRes = await aiService.generateText(
        {
          prompt,
          systemPrompt:
            "You are an expert CBC Educator and Interactive Curriculum Author creating student-friendly lesson notes, worked examples, flashcards, and gamified mastery quizzes.",
          jsonSchema: true,
          temperature: 0.6,
        },
        {
          companyId: ctx.companyId,
          userId: ctx.userId,
          source: "WEB",
          feature: "student_topic_study_notes",
          actionId: "SCHOOL_LESSON_PLAN_GEN",
          schoolRole: "STUDENT",
          safetyProfile: "SCHOOL_STUDENT_SOCRATIC",
        },
      );
    } catch {
      // Gracefully fall back to structured CBC study guide template below when AI credits or provider are unavailable
    }

    const raw = (aiRes.json as any) || {};
    const studentNotes = {
      summary:
        raw.summary ||
        `Let's master ${input.topic} in ${input.subject}! Read through the key concepts below, flip the flashcards, and complete the 3-question Mastery Quiz to earn XP and your CBC Competency Rating.`,
      cbcCompetencies: Array.isArray(raw.cbcCompetencies)
        ? raw.cbcCompetencies
        : CBC_CORE_COMPETENCIES.slice(0, 3),
      cbcValues: Array.isArray(raw.cbcValues) ? raw.cbcValues : CBC_CORE_VALUES.slice(0, 3),
      keyPoints:
        Array.isArray(raw.keyPoints) && raw.keyPoints.length > 0
          ? raw.keyPoints
          : [
              `${input.topic} is a foundational concept in ${gradeLevel} ${input.subject}.`,
              "Break multi-step problems into smaller, clear parts.",
              "Always verify your answer using a real-world example or diagram.",
            ],
      studySections:
        Array.isArray(raw.studySections) && raw.studySections.length > 0
          ? raw.studySections
          : [
              {
                heading: `1. What is ${input.topic}?`,
                explanation: `${input.topic} helps us understand how key ideas in ${input.subject} connect together in everyday life and classroom problem solving.`,
                studentPracticeTip: `Try explaining "${input.topic}" out loud in one simple sentence!`,
              },
              {
                heading: `2. Step-by-Step Worked Example`,
                explanation: `Step 1: Identify what the question is asking about ${input.topic}. Step 2: Apply the core rule carefully. Step 3: Check that your result makes sense!`,
                studentPracticeTip: "Write down each step clearly in your notebook.",
              },
            ],
      flashcards:
        Array.isArray(raw.flashcards) && raw.flashcards.length > 0
          ? raw.flashcards
          : [
              {
                front: `Core Definition: ${input.topic}`,
                back: `A key ${input.subject} concept used to analyze, understand, and solve real-world problems in ${gradeLevel}.`,
                hint: "Think about the main rule we learned in Section 1.",
              },
              {
                front: `What is Step 1 when solving a ${input.topic} question?`,
                back: "Identify the known information and what the question is asking you to find.",
                hint: "Always read the problem carefully first!",
              },
              {
                front: `CBC Competency Connection`,
                back: `Applying ${input.topic} builds Critical Thinking & Problem Solving and Learning to Learn!`,
                hint: "How does this topic help you outside the classroom?",
              },
            ],
      quickQuiz:
        Array.isArray(raw.quickQuiz) && raw.quickQuiz.length > 0
          ? raw.quickQuiz
          : [
              {
                id: "q1",
                questionText: `What is the most effective first step when working on a "${input.topic}" problem in ${input.subject}?`,
                options: [
                  `Identify the key facts and apply the core rule of ${input.topic} step by step`,
                  "Guess an answer without reading the prompt",
                  "Skip the worked example completely",
                  "Leave the question blank",
                ],
                correctAnswer: `Identify the key facts and apply the core rule of ${input.topic} step by step`,
                points: 10,
                explanation: `Careful step-by-step analysis is the foundation of ${input.topic}.`,
              },
              {
                id: "q2",
                questionText: `Which KICD CBC Core Competency do you practice most when solving "${input.topic}" exercises?`,
                options: [
                  "Critical Thinking and Problem Solving",
                  "Giving up on tricky questions",
                  "Skipping teamwork",
                  "Avoiding practice",
                ],
                correctAnswer: "Critical Thinking and Problem Solving",
                points: 10,
                explanation:
                  "Working through topic exercises strengthens your Critical Thinking and Problem Solving competency!",
              },
              {
                id: "q3",
                questionText: `How can you verify that your solution in "${input.topic}" is accurate?`,
                options: [
                  "Substitute or check each step against the core rule and real-world logic",
                  "Never check your work",
                  "Erase your steps immediately",
                  "Pick the longest option without reading",
                ],
                correctAnswer:
                  "Substitute or check each step against the core rule and real-world logic",
                points: 10,
                explanation:
                  "Checking your steps ensures high accuracy and helps you achieve Exceeding Expectation (EE)!",
              },
            ],
    };

    // Persist into Lesson if courseId or lessonId is provided
    let savedLessonId = input.lessonId;
    if (input.lessonId) {
      const existingLesson = await prisma.lesson.findUnique({
        where: { id: input.lessonId },
        include: {
          module: {
            select: {
              companyId: true,
              course: { select: { companyId: true } },
            },
          },
        },
      });
      const lessonCompanyId =
        (existingLesson as any)?.companyId ||
        existingLesson?.module?.companyId ||
        existingLesson?.module?.course?.companyId;

      if (existingLesson && lessonCompanyId === ctx.companyId) {
        await prisma.lesson
          .update({
            where: { id: input.lessonId },
            data: {
              isPublished: true,
              content: JSON.stringify({
                title: raw.title || `${input.subject}: ${input.topic}`,
                subject: input.subject,
                gradeLevel,
                studentNotes,
              }),
            },
          })
          .catch(() => null);
      } else {
        savedLessonId = undefined;
      }
    } else if (input.courseId) {
      const course = await prisma.course.findFirst({
        where: { id: input.courseId, companyId: ctx.companyId },
        select: { id: true },
      });
      let targetModule = course
        ? await prisma.module.findFirst({
            where: { courseId: input.courseId, companyId: ctx.companyId },
            orderBy: { order: "asc" },
          })
        : null;
      if (course && !targetModule) {
        targetModule = await prisma.module
          .create({
            data: {
              courseId: input.courseId,
              companyId: ctx.companyId,
              title: `${input.subject} — Student Study Topics & Notes`,
              description: `Interactive study notes and gamified mastery topics for ${input.subject}`,
              order: 1,
            },
          })
          .catch(() => null);
      }
      if (targetModule) {
        const count = await prisma.lesson.count({ where: { moduleId: targetModule.id } });
        const createdLesson = await prisma.lesson
          .create({
            data: {
              moduleId: targetModule.id,
              title: raw.title || `${input.subject}: ${input.topic}`,
              description: studentNotes.summary,
              isPublished: true,
              objectives: studentNotes.keyPoints,
              duration: 25,
              order: count + 1,
              content: JSON.stringify({
                title: raw.title || `${input.subject}: ${input.topic}`,
                subject: input.subject,
                gradeLevel,
                studentNotes,
              }),
            },
          })
          .catch(() => null);
        savedLessonId = createdLesson?.id;
      }
    }

    return {
      lessonId: savedLessonId,
      title: raw.title || `${input.subject}: ${input.topic}`,
      subject: input.subject,
      topic: input.topic,
      gradeLevel,
      studentNotes,
      profile,
    };
  }

  /**
   * Grades an Interactive Lesson Topic Quiz, Course Assignment, or Published Online Exam!
   * Calculates Score, Percentage, Letter Grade, Official KICD CBC Rating (EE, ME, AE, BE),
   * awards Gamification XP & Badges, and records the authoritative Grade + Submission in Prisma.
   */
  public static async completeInteractiveAssessment(
    ctx: SchoolActorContext,
    input: {
      studentId?: string;
      assessmentType: "LESSON_TOPIC_QUIZ" | "ASSIGNMENT" | "EXAM" | "ONLINE_EXAM";
      courseId?: string;
      lessonId?: string;
      assignmentId?: string;
      examId?: string;
      subject: string;
      topic: string;
      questions: Array<{
        id?: string;
        questionText: string;
        options?: string[];
        correctAnswer?: string;
        points?: number;
        explanation?: string;
      }>;
      studentAnswers: Record<string, string>; // key: question index ("0", "1"...) or question.id
    },
  ) {
    const profile = await this.getStudentLearningProfile(ctx, input.studentId);
    // Homework and exams are marked against the school's own questions. What the browser sends counts for practice only.
    const official = await this.loadOfficialAssessment(ctx, profile.studentId, input);
    const questions = official ? official.questions : Array.isArray(input.questions) ? input.questions : [];
    const needsTeacher = Boolean(official) && questions.some((q) => !q.correctAnswer?.trim());

    let pointsEarned = 0;
    let totalPoints = 0;
    let correctCount = 0;

    const questionBreakdown = questions.map((q, idx) => {
      const maxPts = Math.max(1, Number(q.points) || 10);
      totalPoints += maxPts;

      const keyById = q.id ? input.studentAnswers?.[q.id] : undefined;
      const rawStudentAns = (
        keyById !== undefined ? keyById : input.studentAnswers?.[String(idx)] || ""
      ).trim();
      const rawCorrectAns = (q.correctAnswer || (official ? "" : q.options?.[0]) || "").trim();
      const hasChoices = Array.isArray(q.options) && q.options.length > 0;

      const cleanStudent = rawStudentAns.toLowerCase();
      const cleanCorrect = rawCorrectAns.toLowerCase();

      let isCorrect = false;
      if (cleanStudent && cleanCorrect) {
        isCorrect =
          cleanStudent === cleanCorrect ||
          // A near match helps a written answer. Between choices, or in a test, it would pass a wrong one.
          (!official && !hasChoices && cleanStudent.length >= 3 && cleanCorrect.includes(cleanStudent)) ||
          (!official && !hasChoices && cleanCorrect.length >= 3 && cleanStudent.includes(cleanCorrect));
      } else if (!official && cleanStudent.length >= 10 && !cleanCorrect) {
        // Open-ended short answer with substantive response
        isCorrect = true;
      }

      const awarded = isCorrect ? maxPts : 0;
      pointsEarned += awarded;
      if (isCorrect) correctCount++;

      return {
        questionNumber: idx + 1,
        questionText: q.questionText,
        studentAnswer: rawStudentAns || "(No answer selected)",
        correctAnswer: rawCorrectAns || "Reviewed by rubric",
        isCorrect,
        pointsAwarded: awarded,
        maxPoints: maxPts,
        explanation:
          q.explanation ||
          (isCorrect
            ? "Excellent reasoning! You applied the concept accurately."
            : `Review the key step: the expected answer is "${rawCorrectAns}".`),
      };
    });

    const percentage = totalPoints > 0 ? Math.round((pointsEarned / totalPoints) * 100) : 0;
    const cbcRating = scoreToCbcRating(percentage);
    const letterGrade =
      percentage >= 80
        ? "A"
        : percentage >= 65
          ? "B"
          : percentage >= 50
            ? "C"
            : percentage >= 40
              ? "D"
              : "E";

    const xpAwarded =
      cbcRating.code === "EE"
        ? 50
        : cbcRating.code === "ME"
          ? 35
          : cbcRating.code === "AE"
            ? 25
            : 15;

    // Update student gamification profile & mastery
    const updatedProfile = await this.updateStudentProgress(ctx, {
      studentId: profile.studentId,
      subject: input.subject,
      topic: input.topic,
      xpDelta: xpAwarded,
      isCorrectAnswer: percentage >= 50,
    });

    let savedGradeId: string | undefined;
    let savedSubmissionId: string | undefined;

    if (official) {
      const mark = needsTeacher ? null : Number(((percentage / 100) * official.maxScore).toFixed(2));
      const note = needsTeacher
        ? "Submitted online. Written answers are waiting for the teacher."
        : `CBC ${cbcRating.code} (${cbcRating.descriptor}) — ${pointsEarned}/${totalPoints} pts (${percentage}%)`;

      if (official.kind === "EXAM") {
        const sub = await prisma.examSubmission.create({
          data: { examId: official.id, studentId: profile.studentId, score: mark, feedback: note, answers: input.studentAnswers as any },
        });
        savedSubmissionId = sub.id;
      } else {
        const data = {
          submissionContent: questionBreakdown.map((q) => `${q.questionNumber}. ${q.questionText}\n${q.studentAnswer}`).join("\n\n"),
          grade: mark,
          gradedAt: mark === null ? null : new Date(),
          comments: note,
          submittedAt: new Date(),
        };
        const sub = await prisma.assignmentSubmission.upsert({
          where: { assignmentId_studentId: { assignmentId: official.id, studentId: profile.studentId } },
          update: data,
          create: { ...data, assignmentId: official.id, studentId: profile.studentId, courseId: official.courseId!, companyId: ctx.companyId },
        });
        savedSubmissionId = sub.id;
      }

      if (mark !== null && official.courseId) {
        const link = official.kind === "EXAM" ? { examId: official.id } : { courseAssignmentId: official.id };
        const gradeData = { score: mark, maxScore: official.maxScore, gradeValue: cbcRating.code, gradeStatus: percentage >= 50 ? ("PASSED" as const) : ("FAILED" as const), comments: note };
        const existing = await prisma.grade.findFirst({ where: { companyId: ctx.companyId, studentId: profile.studentId, ...link }, select: { id: true } });
        const saved = existing
          ? await prisma.grade.update({ where: { id: existing.id }, data: gradeData })
          : await prisma.grade.create({
              data: { ...gradeData, ...link, companyId: ctx.companyId, studentId: profile.studentId, courseId: official.courseId, termId: official.termId || undefined, academicYearId: official.academicYearId || undefined },
            });
        savedGradeId = saved.id;
      }
    }

    return {
      assessmentType: input.assessmentType,
      subject: input.subject,
      topic: input.topic,
      pointsEarned,
      totalPoints,
      correctCount,
      questionsCount: questions.length,
      percentage,
      letterGrade,
      cbcRating: {
        code: cbcRating.code,
        level: cbcRating.level,
        descriptor: cbcRating.descriptor,
        summary: cbcRating.summary,
        color: cbcRating.color,
        competenciesDemonstrated: [
          "Critical Thinking and Problem Solving",
          "Learning to Learn",
          "Self-Efficacy",
        ],
      },
      xpAwarded,
      xpEarned: xpAwarded,
      savedGradeId,
      savedSubmissionId,
      isPractice: !official,
      needsTeacherReview: needsTeacher,
      questionBreakdown,
      results: questionBreakdown,
      profile: updatedProfile,
    };
  }

  /**
   * The school's homework or online exam behind a submission, with its own questions. Null for practice.
   * Refuses work that is not open to this pupil, was already marked, or has no questions to answer online.
   */
  private static async loadOfficialAssessment(
    ctx: SchoolActorContext,
    studentId: string,
    input: { assessmentType: string; assignmentId?: string; examId?: string },
  ) {
    const isExam = input.assessmentType === "EXAM" || input.assessmentType === "ONLINE_EXAM";
    if (!isExam && input.assessmentType !== "ASSIGNMENT") return null;
    const id = isExam ? input.examId : input.assignmentId;
    const refuse = (message: string, status = 400) => new AIPlatformError("ASSESSMENT_UNAVAILABLE" as any, message, status);
    if (!id || !isValidObjectId(id)) throw refuse("Choose the homework or exam to submit.");

    const student = await prisma.student.findFirstOrThrow({
      where: { id: studentId, companyId: ctx.companyId },
      select: { enrolledCourses: { select: { courseId: true } }, StudentAcademicLevel: { select: { academicLevelId: true, classRoomId: true } } },
    });
    const levels = student.StudentAcademicLevel.map((l) => l.academicLevelId);
    const rooms = student.StudentAcademicLevel.map((l) => l.classRoomId).filter((r): r is string => Boolean(r));
    const takesCourse = async (courseId?: string | null) =>
      Boolean(courseId) &&
      (student.enrolledCourses.some((c) => c.courseId === courseId) ||
        Boolean(await prisma.courseAcademicLevel.findFirst({ where: { courseId: courseId!, academicLevelId: { in: levels } }, select: { id: true } })) ||
        Boolean(await prisma.courseEducatorAssignment.findFirst({ where: { courseId: courseId!, classRoomId: { in: rooms } }, select: { id: true } })));
    const shape = (questions: any[]) =>
      questions.map((q) => ({ id: q.id, questionText: q.questionText, options: q.options, correctAnswer: q.questionType === "ESSAY" ? undefined : q.correctAnswer || undefined, points: q.points || 1, explanation: undefined as string | undefined }));

    if (isExam) {
      const exam = await prisma.exam.findFirst({ where: { id, companyId: ctx.companyId, isPublished: true, isOnline: true }, include: { questions: { orderBy: { order: "asc" } } } });
      if (!exam || !((exam.academicLevelId && levels.includes(exam.academicLevelId)) || (await takesCourse(exam.courseId)))) throw refuse("This exam is not open to you.", 403);
      if (exam.date.getTime() > Date.now()) throw refuse("This exam has not started yet.");
      if (!exam.questions.length) throw refuse("This exam has no online questions.");
      if (await prisma.examSubmission.findUnique({ where: { examId_studentId: { examId: id, studentId } }, select: { id: true } })) throw refuse("You have already submitted this exam.", 409);
      return { kind: "EXAM" as const, id, courseId: exam.courseId, termId: exam.termId, academicYearId: exam.academicYearId, maxScore: exam.totalPoints || 100, questions: shape(exam.questions) };
    }

    const work = await prisma.courseAssignment.findFirst({ where: { id, companyId: ctx.companyId, status: "Published" }, include: { courseAssignmentQuestions: { orderBy: { order: "asc" } } } });
    if (!work || (work.classroomId && !rooms.includes(work.classroomId)) || !(await takesCourse(work.courseId))) throw refuse("This homework is not open to you.", 403);
    if (!work.courseAssignmentQuestions.length) throw refuse("This homework is handed in as text or a file.");
    const earlier = await prisma.assignmentSubmission.findUnique({ where: { assignmentId_studentId: { assignmentId: id, studentId } }, select: { gradedAt: true, grade: true } });
    if (earlier && (earlier.gradedAt || earlier.grade !== null)) throw refuse("This homework has already been marked.", 409);
    return { kind: "ASSIGNMENT" as const, id, courseId: work.courseId as string | null, termId: work.termId, academicYearId: work.academicYearId, maxScore: work.maxGrade || 100, questions: shape(work.courseAssignmentQuestions) };
  }
}
