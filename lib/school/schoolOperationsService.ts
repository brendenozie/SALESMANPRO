/**
 * lib/school/schoolOperationsService.ts
 *
 * Central Intelligent School Operations, Workflow & Approval Engine.
 *
 * Translates natural-language instructions and structured requests from authorized
 * School Administrators, Teachers, Finance Officers, Students, and Parents into
 * verified database operations, draft/approval workflows, and official PDF documents.
 */

import prisma from "@/server/db/prismadb";
import { aiService } from "@/lib/ai/aiService";
import { schoolAIService } from "./schoolAIService";
import { generateDocument } from "@/lib/documents/engine";
import { AIPlatformError } from "@/lib/ai/types";
import {
  SchoolActorContext,
  assertSchoolRole,
  assertTeacherCourseAccess,
} from "./schoolAuthContext";
import {
  adaptLegacyActivityToUniversal,
  buildDefaultLessonActivities,
} from "@/lib/learning-engine/activityEngine";
import { saveLessonAuthoredActivities } from "@/lib/learning-engine/lessonActivitiesStore";
import crypto from "crypto";
import { isUnset } from "@/lib/isUnset";

export interface SchoolTaskApprovalResult {
  taskId: string;
  approvalId?: string;
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "COMPLETED" | "FAILED";
  requiresApproval: boolean;
  title: string;
  summary: string;
  data: any;
}

export class SchoolOperationsService {
  /**
   * Helper to ensure a School Operations AIAgent exists for this school tenant
   * so all tasks and approvals are recorded in AIAgentTask and AIAgentApproval.
   */
  public static async ensureSchoolAgent(companyId: string, role: string = "SCHOOL_COPILOT") {
    const agentKey = `SCHOOL_${role.toUpperCase()}`;
    let agent = await prisma.aIAgent.findFirst({
      where: { companyId, agentKey },
    });
    if (!agent) {
      agent = await prisma.aIAgent.create({
        data: {
          companyId,
          agentKey,
          name: `School AI (${role})`,
          description: "Intelligent School Management & Academic Copilot",
          level: "STORE",
          enabled: true,
          permissionLevel: "HUMAN_APPROVAL_REQUIRED",
          allowedTools: ["ALL_SCHOOL_TOOLS"],
          allowedChannels: ["WEB", "WHATSAPP"],
        },
      });
    }
    return agent;
  }

  /**
   * Helper to resolve an Educator ID in the school when an admin triggers a teacher/course operation.
   */
  private static async resolveEducatorId(ctx: SchoolActorContext): Promise<string> {
    if (ctx.educatorId) return ctx.educatorId;
    const firstEducator = await prisma.educator.findFirst({
      where: { companyId: ctx.companyId },
      select: { id: true },
    });
    if (firstEducator) return firstEducator.id;

    // Create a fallback school educator profile linked to the current user or first user
    const userId =
      ctx.userId ||
      (await prisma.user.findFirst({ where: { companyId: ctx.companyId }, select: { id: true } }))
        ?.id;
    if (!userId) {
      throw new AIPlatformError(
        "EDUCATOR_REQUIRED",
        "An active Educator or Admin User profile is required in this school.",
        400,
      );
    }
    const existingForUser = await prisma.educator.findUnique({ where: { userId } });
    if (existingForUser) return existingForUser.id;

    const created = await prisma.educator.create({
      data: {
        userId,
        companyId: ctx.companyId,
        loginCode: `EDU-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
        specialty: "General Academics",
        status: "ACTIVE",
      },
    });
    return created.id;
  }

  /**
   * Helper to resolve a User ID in the school for models requiring a User relation (Announcement, Activity).
   */
  private static async resolveActorUserId(ctx: SchoolActorContext): Promise<string> {
    if (ctx.userId) return ctx.userId;
    if (ctx.educatorId) {
      const ed = await prisma.educator.findUnique({
        where: { id: ctx.educatorId },
        select: { userId: true },
      });
      if (ed?.userId) return ed.userId;
    }
    const firstUser = await prisma.user.findFirst({
      where: { companyId: ctx.companyId },
      select: { id: true },
    });
    if (firstUser) return firstUser.id;
    throw new AIPlatformError("USER_REQUIRED", "No User record found for this school tenant.", 400);
  }

  /**
   * Records a durable AIAgentTask and optional AIAgentApproval record.
   */
  public static async recordTaskAndApproval(params: {
    ctx: SchoolActorContext;
    taskType: string;
    title: string;
    input: any;
    output: any;
    requiresApproval?: boolean;
    actionType?: string;
    approvalDescription?: string;
    proposedAction?: any;
  }): Promise<{ taskId: string; approvalId?: string }> {
    const agent = await this.ensureSchoolAgent(params.ctx.companyId, params.ctx.role);
    const task = await prisma.aIAgentTask.create({
      data: {
        agentId: agent.id,
        companyId: params.ctx.companyId,
        userId: params.ctx.userId || undefined,
        taskType: params.taskType,
        title: params.title,
        status: params.requiresApproval ? "WAITING_APPROVAL" : "COMPLETED",
        requiresApproval: Boolean(params.requiresApproval),
        input: params.input as any,
        output: params.output as any,
        startedAt: new Date(),
        completedAt: params.requiresApproval ? undefined : new Date(),
      },
    });

    let approvalId: string | undefined;
    if (params.requiresApproval) {
      const approval = await prisma.aIAgentApproval.create({
        data: {
          agentId: agent.id,
          taskId: task.id,
          companyId: params.ctx.companyId,
          actionType: params.actionType || params.taskType,
          title: params.title,
          description: params.approvalDescription || `Review and approve: ${params.title}`,
          proposedAction: (params.proposedAction || params.output) as any,
          status: "PENDING",
        },
      });
      approvalId = approval.id;
    }

    return { taskId: task.id, approvalId };
  }

  // ==========================================================================
  // 1. TEACHER'S DAILY COPILOT
  // ==========================================================================
  public static async getTeacherDailyBriefing(ctx: SchoolActorContext) {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "view Teacher's Daily Copilot briefing");

    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const todayDayName = days[new Date().getDay()];

    const courseFilter =
      ctx.role === "TEACHER" && ctx.assignedCourseIds.length > 0
        ? { id: { in: ctx.assignedCourseIds } }
        : {};

    const [courses, schedules, pendingSubmissions, lowGrades, recentLessons] = await Promise.all([
      prisma.course.findMany({
        where: { companyId: ctx.companyId, ...courseFilter },
        include: {
          academicLevels: {
            include: {
              academicLevel: { select: { id: true, name: true } },
            },
          },
          modules: { include: { lessons: { select: { id: true, title: true } } } },
          _count: { select: { enrollments: true, assignments: true, Exam: true } },
        },
        take: 15,
      }),
      prisma.classSchedule.findMany({
        where: {
          companyId: ctx.companyId,
          ...(ctx.educatorId ? { educatorId: ctx.educatorId } : {}),
        },
        include: {
          course: { select: { id: true, title: true } },
          classroom: { select: { id: true, name: true } },
          academicLevel: { select: { id: true, name: true } },
        },
        orderBy: { startTime: "asc" },
        take: 20,
      }),
      prisma.assignmentSubmission.findMany({
        where: {
          AND: isUnset("grade"),
          assignment: {
            course: {
              companyId: ctx.companyId,
              ...(ctx.role === "TEACHER" && ctx.assignedCourseIds.length > 0
                ? { id: { in: ctx.assignedCourseIds } }
                : {}),
            },
          },
        },
        include: {
          student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } },
          assignment: {
            select: {
              id: true,
              title: true,
              maxGrade: true,
              course: { select: { title: true } },
            },
          },
        },
        take: 15,
      }),
      prisma.grade.findMany({
        where: {
          companyId: ctx.companyId,
          ...(ctx.role === "TEACHER" && ctx.assignedCourseIds.length > 0
            ? { courseId: { in: ctx.assignedCourseIds } }
            : {}),
        },
        include: {
          student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } },
          course: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.lesson.findMany({
        where: {
          module: {
            course: {
              companyId: ctx.companyId,
              ...(ctx.role === "TEACHER" && ctx.assignedCourseIds.length > 0
                ? { id: { in: ctx.assignedCourseIds } }
                : {}),
            },
          },
        },
        include: {
          module: { select: { title: true, course: { select: { id: true, title: true } } } },
        },
        orderBy: { updatedAt: "desc" },
        take: 10,
      }),
    ]);

    const todayLessons = schedules.filter(
      (s) => s.dayOfWeek?.toLowerCase() === todayDayName.toLowerCase(),
    );
    const studentsNeedingSupport = lowGrades
      .filter((g) => g.score < 50)
      .map((g) => ({
        studentId: g.student.id,
        studentName: `${g.student.firstName} ${g.student.lastName}`,
        admissionNumber: g.student.admissionNumber,
        subject: g.course.title,
        courseId: g.course.id,
        score: g.score,
        maxScore: 100,
        percentage: Math.round(g.score),
      }));

    const coursesWithoutRecentLessons = courses.filter(
      (c) => c.modules.reduce((acc, m) => acc + m.lessons.length, 0) === 0,
    );

    return {
      actorName: ctx.actorName,
      role: ctx.role,
      dayOfWeek: todayDayName,
      summaryMetrics: {
        assignedCoursesCount: courses.length,
        todayScheduledClassesCount: todayLessons.length,
        totalWeeklyScheduledClassesCount: schedules.length,
        ungradedSubmissionsCount: pendingSubmissions.length,
        studentsNeedingSupportCount: studentsNeedingSupport.length,
      },
      todaySchedule: (todayLessons.length > 0 ? todayLessons : schedules.slice(0, 5)).map((s) => ({
        id: s.id,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        subject: s.course?.title || "Class Session",
        courseId: s.courseId,
        classroom: s.classroom?.name || s.academicLevel?.name || "Main Classroom",
        topic: s.topic || undefined,
      })),
      assignedCourses: courses.map((c) => {
        const firstLevel = c.academicLevels?.[0]?.academicLevel;
        return {
          id: c.id,
          title: c.title,
          gradeLevel: firstLevel?.name || "General",
          academicLevelId: firstLevel?.id,
          modulesCount: c.modules.length,
          lessonsCount: c.modules.reduce((acc, m) => acc + m.lessons.length, 0),
          enrollmentsCount: c._count.enrollments,
          assignmentsCount: c._count.assignments,
          examsCount: c._count.Exam,
        };
      }),
      pendingSubmissions: pendingSubmissions.map((sub) => ({
        submissionId: sub.id,
        studentName: `${sub.student.firstName} ${sub.student.lastName}`,
        admissionNumber: sub.student.admissionNumber,
        assignmentTitle: sub.assignment.title,
        subject: sub.assignment.course.title,
        totalPoints: sub.assignment.maxGrade || 100,
        submittedAt: sub.submittedAt,
      })),
      studentsNeedingSupport: studentsNeedingSupport.slice(0, 10),
      recentLessons: recentLessons.map((l) => ({
        id: l.id,
        title: l.title,
        moduleTitle: l.module.title,
        subject: l.module.course.title,
        courseId: l.module.course.id,
      })),
      actionableSuggestions: [
        ...(coursesWithoutRecentLessons.length > 0
          ? [
              `Prepare a lesson plan for ${coursesWithoutRecentLessons[0].title} (${coursesWithoutRecentLessons[0].academicLevels?.[0]?.academicLevel?.name || "Class"})`,
            ]
          : []),
        ...(pendingSubmissions.length > 0
          ? [`Review and grade ${pendingSubmissions.length} pending student submission(s)`]
          : []),
        ...(studentsNeedingSupport.length > 0
          ? [
              `Generate a remedial practice assignment for ${studentsNeedingSupport.length} student(s) scoring below 50% in ${studentsNeedingSupport[0].subject}`,
            ]
          : [
              "Create an interactive concept explorer & Play Hub activity for today's topic",
            ]),
      ],
    };
  }

  // ==========================================================================
  // 2. LESSON PLAN & SCHEME OF WORK GENERATION + PERSISTENCE
  // ==========================================================================
  public static async createAndSaveLessonPlan(
    ctx: SchoolActorContext,
    input: {
      courseId?: string;
      moduleId?: string;
      academicYearId?: string;
      termId?: string;
      academicLevelId?: string;
      classroomId?: string;
      subject: string;
      gradeLevel: string;
      topic: string;
      duration?: number;
      objectives?: string[];
      curriculum?: string;
      saveToCourse?: boolean;
      submitForApproval?: boolean;
    },
  ) {
    assertTeacherCourseAccess(ctx, input.courseId);
    const requiresApproval = input.submitForApproval !== undefined ? Boolean(input.submitForApproval) : ctx.role === "TEACHER";

    const plan = await schoolAIService.generateLessonPlan(
      {
        subject: input.subject,
        gradeLevel: input.gradeLevel,
        topic: input.topic,
        duration: input.duration || 40,
        objectives: input.objectives,
        curriculum: input.curriculum || "CBC / Standard Curriculum",
      },
      ctx.companyId,
      ctx.userId || ctx.actorId,
    );

    let savedLessonId: string | undefined;
    let savedModuleId: string | undefined;
    let resolvedCourseId = input.courseId;

    // Resolve course automatically if saveToCourse is true (or courseId is provided)
    if (input.saveToCourse !== false) {
      const targetCourse = resolvedCourseId
        ? await prisma.course.findFirst({
            where: { id: resolvedCourseId, companyId: ctx.companyId },
          })
        : await prisma.course.findFirst({
            where: {
              companyId: ctx.companyId,
              title: { contains: input.subject, mode: "insensitive" },
            },
          });

      if (targetCourse) {
        assertTeacherCourseAccess(ctx, targetCourse.id);
        resolvedCourseId = targetCourse.id;

        let targetModule = input.moduleId
          ? await prisma.module.findFirst({
              where: { id: input.moduleId, courseId: targetCourse.id },
            })
          : await prisma.module.findFirst({
              where: { courseId: targetCourse.id },
              orderBy: { order: "asc" },
            });

        if (!targetModule) {
          targetModule = await prisma.module.create({
            data: {
              courseId: targetCourse.id,
              companyId: ctx.companyId,
              title: `${input.subject} — Term Curriculum Modules`,
              description: `Structured lessons for ${input.subject} (${input.gradeLevel})`,
              order: 1,
            },
          });
        }
        savedModuleId = targetModule.id;

        const lessonCount = await prisma.lesson.count({
          where: { moduleId: targetModule.id },
        });

        // Synthesize Student-Facing Interactive Study Notes, CBC Competencies, Flashcards & Quick Quiz
        const studentStudyNotes = {
          summary:
            plan.introduction ||
            `Welcome to ${input.topic} in ${input.subject} (${input.gradeLevel})! In this lesson topic, you will explore the core ideas, worked examples, and real-world applications.`,
          cbcCompetencies: [
            "Critical Thinking and Problem Solving",
            "Communication and Collaboration",
            "Learning to Learn",
            "Self-Efficacy",
          ],
          cbcValues: ["Responsibility", "Integrity", "Respect"],
          keyPoints:
            plan.objectives && plan.objectives.length > 0
              ? plan.objectives
              : [
                  `Define and explain the core concept of ${input.topic}`,
                  `Apply ${input.topic} to solve step-by-step problems`,
                  `Connect ${input.topic} to everyday real-life examples`,
                ],
          studySections: (plan.mainContent || []).map((sec: any, idx: number) => ({
            heading: sec.section || `Part ${idx + 1}: Core Concept`,
            explanation: sec.content || `Key explanation for ${input.topic}.`,
            studentPracticeTip:
              sec.studentActivity || `Practice explaining this step in your own words.`,
          })),
          flashcards: [
            {
              front: `What is the main focus of ${input.topic}?`,
              back:
                plan.objectives?.[0] ||
                `Understanding how ${input.topic} works in ${input.subject} and applying it practically.`,
              hint: "Think about the primary learning objective.",
            },
            {
              front: `How is ${input.topic} applied in class?`,
              back:
                plan.mainContent?.[0]?.content ||
                `By breaking ${input.topic} into clear, logical steps and checking our work.`,
              hint: "Review Part 1 of your lesson notes.",
            },
            {
              front: `Self-Check Question on ${input.topic}`,
              back:
                plan.assessment ||
                `Can you give one real-world example of ${input.topic} and explain why it matters?`,
              hint: "Connect the concept to daily life!",
            },
          ],
          quickQuiz: [
            {
              id: "q1",
              questionText: `Which statement best describes a key learning goal of "${input.topic}" in ${input.subject}?`,
              options: [
                plan.objectives?.[0] ||
                  `Understanding and applying the principles of ${input.topic} accurately`,
                "Skipping all steps and guessing the final answer",
                "Ignoring real-world examples and observations",
                "Memorizing words without understanding their meaning",
              ],
              correctAnswer:
                plan.objectives?.[0] ||
                `Understanding and applying the principles of ${input.topic} accurately`,
              points: 10,
              explanation: `In CBC ${input.subject}, mastering ${input.topic} means understanding the concept and applying it step by step.`,
            },
            {
              id: "q2",
              questionText: `During the lesson activity on "${input.topic}", what is the best way to demonstrate CBC Critical Thinking & Problem Solving?`,
              options: [
                plan.mainContent?.[0]?.studentActivity ||
                  `Work through the ${input.topic} steps carefully, test your idea, and explain your reasoning`,
                "Copy a classmate's notebook without reading the question",
                "Leave the exercise blank",
                "Rush without checking your steps",
              ],
              correctAnswer:
                plan.mainContent?.[0]?.studentActivity ||
                `Work through the ${input.topic} steps carefully, test your idea, and explain your reasoning`,
              points: 10,
              explanation:
                "Explaining your reasoning step-by-step builds strong CBC competency (Meeting/Exceeding Expectation).",
            },
            {
              id: "q3",
              questionText: `How can you check your mastery of "${input.topic}" after studying these notes?`,
              options: [
                plan.assessment ||
                  `Complete the practice check and apply ${input.topic} to a new example`,
                "Close the book immediately without practicing",
                "Skip the review flashcards",
                "Wait until next term to read the notes",
              ],
              correctAnswer:
                plan.assessment ||
                `Complete the practice check and apply ${input.topic} to a new example`,
              points: 10,
              explanation:
                "Active practice and self-assessment lock in long-term understanding and boost your XP!",
            },
          ],
        };

        const lessonRecord = await prisma.lesson.create({
          data: {
            moduleId: targetModule.id,
            title: plan.title || `${input.subject}: ${input.topic}`,
            description: (plan.objectives || []).join(" • ") || `Lesson notes & study guide on ${input.topic}`,
            isPublished: !requiresApproval,
            content: JSON.stringify({
              ...plan,
              subject: input.subject,
              gradeLevel: input.gradeLevel,
              academicYearId: input.academicYearId,
              termId: input.termId,
              academicLevelId: input.academicLevelId,
              classroomId: input.classroomId,
              educatorName: ctx.actorName,
              studentNotes: studentStudyNotes,
            }),
            objectives: plan.objectives || [],
            teacherNotes: plan.teacherNotes || undefined,
            duration: plan.duration || input.duration || 40,
            order: lessonCount + 1,
          },
        });
        savedLessonId = lessonRecord.id;
        await saveLessonAuthoredActivities(
          ctx.companyId,
          lessonRecord.id,
          buildDefaultLessonActivities({
            id: lessonRecord.id,
            title: lessonRecord.title,
            objectives: plan.objectives || [],
            description: lessonRecord.description,
          })
        ).catch(() => {});
      }
    }

    const { taskId, approvalId } = await this.recordTaskAndApproval({
      ctx,
      taskType: "SCHOOL_LESSON_PLAN",
      title: `Lesson Plan: ${input.subject} - ${input.topic} (${input.gradeLevel})`,
      input,
      output: {
        plan,
        savedLessonId,
        savedModuleId,
        courseId: resolvedCourseId,
        academicYearId: input.academicYearId,
        termId: input.termId,
        academicLevelId: input.academicLevelId,
        classroomId: input.classroomId,
        status: requiresApproval ? "PENDING_APPROVAL" : "PUBLISHED",
      },
      requiresApproval,
      actionType: requiresApproval ? "APPROVE_LESSON_PLAN" : undefined,
      approvalDescription: requiresApproval
        ? `Review and approve Lesson Plan "${plan.title || input.topic}" for ${input.gradeLevel} ${input.subject}.`
        : undefined,
    });

    return {
      taskId,
      approvalId,
      requiresApproval,
      savedLessonId,
      savedModuleId,
      courseId: resolvedCourseId,
      lessonPlan: plan,
    };
  }

  public static async generateSchemeOfWork(
    ctx: SchoolActorContext,
    input: {
      subject: string;
      gradeLevel: string;
      term: string;
      termId?: string;
      academicYearId?: string;
      academicLevelId?: string;
      classroomId?: string;
      weeksCount?: number;
      topics?: string[];
      courseId?: string;
      submitForApproval?: boolean;
    },
  ) {
    assertTeacherCourseAccess(ctx, input.courseId);

    const prompt = `Subject: ${input.subject}
Grade Level: ${input.gradeLevel}
Term: ${input.term}
Weeks: ${input.weeksCount || 8}
Topics: ${(input.topics || []).join(", ") || "Core Term Curriculum"}

Generate a comprehensive week-by-week Scheme of Work in JSON with:
{
  "title": "string",
  "subject": "string",
  "gradeLevel": "string",
  "term": "string",
  "weeksCount": number,
  "weeks": [
    {
      "week": number,
      "strand": "string",
      "subStrand": "string",
      "specificLearningOutcomes": ["string"],
      "keyInquiryQuestions": ["string"],
      "learningExperiences": "string",
      "learningResources": "string",
      "assessmentMethods": "string",
      "remarks": "string"
    }
  ]
}`;

    const res = await aiService.generateText(
      {
        prompt,
        systemPrompt: "You are an expert Curriculum Developer and Senior Pedagogue.",
        jsonSchema: true,
        temperature: 0.5,
      },
      {
        companyId: ctx.companyId,
        userId: ctx.userId,
        source: "WEB",
        feature: "scheme_of_work",
        actionId: "SCHOOL_SCHEME_OF_WORK",
        schoolRole: ctx.role,
        safetyProfile: ctx.safetyProfile,
      },
    );

    const scheme = (res.json as any) || {
      title: `${input.gradeLevel} ${input.subject} Scheme of Work — ${input.term}`,
      subject: input.subject,
      gradeLevel: input.gradeLevel,
      term: input.term,
      weeks: [],
    };

    const requiresApproval = input.submitForApproval !== undefined ? Boolean(input.submitForApproval) : ctx.role === "TEACHER";
    const { taskId, approvalId } = await this.recordTaskAndApproval({
      ctx,
      taskType: "SCHOOL_SCHEME_OF_WORK",
      title: scheme.title,
      input,
      output: {
        ...scheme,
        courseId: input.courseId,
        academicYearId: input.academicYearId,
        termId: input.termId,
        academicLevelId: input.academicLevelId,
        classroomId: input.classroomId,
        status: requiresApproval ? "PENDING_APPROVAL" : "APPROVED",
      },
      requiresApproval,
      actionType: requiresApproval ? "APPROVE_SCHEME_OF_WORK" : undefined,
      approvalDescription: requiresApproval
        ? `Review and approve Scheme of Work "${scheme.title}" for ${input.gradeLevel} (${input.term}).`
        : undefined,
    });

    return {
      taskId,
      approvalId,
      requiresApproval,
      schemeOfWork: scheme,
      creditsConsumed: res.creditsConsumed,
    };
  }

  // ==========================================================================
  // 3. INTERACTIVE CONCEPT CREATOR & EARLY LEARNING PLAY HUB PUBLISHER
  // ==========================================================================
  public static async createInteractiveConceptPackage(
    ctx: SchoolActorContext,
    input: {
      subject: string;
      gradeLevel: string;
      topic: string;
      academicLevelId?: string;
      classroomId?: string;
      publishToPlayHub?: boolean;
    },
  ) {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "create Interactive Concept packages");

    const prompt = `Subject: ${input.subject}
Grade Level: ${input.gradeLevel}
Concept / Topic: ${input.topic}

Transform this academic concept into a multi-modal interactive learning package for students.
Respond strictly in JSON matching:
{
  "title": "string",
  "subject": "string",
  "topic": "string",
  "gradeLevel": "string",
  "conceptExplanation": {
    "hook": "string",
    "simpleDefinition": "string",
    "stepByStepBreakdown": ["string"],
    "realWorldExamples": ["string"]
  },
  "story": {
    "title": "string",
    "narrative": "string",
    "moralOrTakeaway": "string"
  },
  "visualModel": {
    "type": "FRACTION_BARS | SCIENCE_DIAGRAM | NUMBER_LINE | CONCEPT_MAP",
    "title": "string",
    "interactiveNodes": [{ "id": "string", "label": "string", "value": "string", "description": "string" }]
  },
  "flashcards": [{ "front": "string", "back": "string", "hint": "string" }],
  "practiceQuestions": [
    { "question": "string", "options": ["string"], "correctAnswer": "string", "explanation": "string" }
  ],
  "playHubActivity": {
    "activityType": "QUIZ",
    "title": "string",
    "instructions": "string",
    "rewardPoints": 50
  }
}`;

    const res = await aiService.generateText(
      {
        prompt,
        systemPrompt:
          "You are an expert Interactive Educational Designer and Early Learning Specialist.",
        jsonSchema: true,
        temperature: 0.6,
      },
      {
        companyId: ctx.companyId,
        userId: ctx.userId,
        source: "WEB",
        feature: "school_concept",
        actionId: "SCHOOL_CONCEPT_CREATOR",
        schoolRole: ctx.role,
        safetyProfile: ctx.safetyProfile,
      },
    );

    const pkg = (res.json as any) || {};
    let savedActivityId: string | undefined;
    let savedAssignmentId: string | undefined;

    if (input.publishToPlayHub !== false) {
      let activityType = await prisma.activityType.findFirst({
        where: {
          companyId: ctx.companyId,
          slug: "ai-concept-explorer",
        },
      });

      if (!activityType) {
        activityType = await prisma.activityType.create({
          data: {
            companyId: ctx.companyId,
            name: "AI Interactive Concept Explorer",
            slug: "ai-concept-explorer",
            description: "Multi-modal story, visual manipulative, flashcards, and quiz activity.",
            icon: "Sparkles",
            color: "#6366F1",
          },
        });
      }

      const creatorUserId = await this.resolveActorUserId(ctx);
      const activity = await prisma.activity.create({
        data: {
          companyId: ctx.companyId,
          activityTypeId: activityType.id,
          title: pkg.title || `Interactive Explorer: ${input.topic}`,
          description:
            pkg.conceptExplanation?.simpleDefinition ||
            `Interactive exploration of ${input.topic}`,
          instructions:
            pkg.playHubActivity?.instructions ||
            `Explore the story, visual model, flashcards, and quiz on ${input.topic}!`,
          durationMins: 20,
          createdById: creatorUserId,
          isPublished: true,
          isAiGenerated: true,
          content: {
            conceptPackage: pkg,
            questions: (pkg.practiceQuestions || []).map((q: any, i: number) => ({
              id: `q-${i + 1}`,
              prompt: q.question,
              options: q.options || [],
              correctAnswer: q.correctAnswer,
              explanation: q.explanation,
              points: 10,
            })),
            flashcards: pkg.flashcards || [],
            visualModel: pkg.visualModel || null,
            story: pkg.story || null,
          } as any,
        },
      });
      savedActivityId = activity.id;

      const assignment = await prisma.activityAssignment.create({
        data: {
          companyId: ctx.companyId,
          activityId: activity.id,
          assignedById: creatorUserId,
          classroomId: input.classroomId || ctx.assignedClassroomIds[0] || undefined,
          instructions:
            pkg.playHubActivity?.instructions ||
            `Complete the interactive ${input.topic} activity in your Play Hub.`,
          isActive: true,
        },
      });
      savedAssignmentId = assignment.id;
    }

    const { taskId } = await this.recordTaskAndApproval({
      ctx,
      taskType: "SCHOOL_CONCEPT_CREATOR",
      title: `Interactive Concept: ${input.topic} (${input.gradeLevel} ${input.subject})`,
      input,
      output: { conceptPackage: pkg, savedActivityId, savedAssignmentId },
      requiresApproval: false,
    });

    return {
      taskId,
      savedActivityId,
      savedAssignmentId,
      conceptPackage: pkg,
      creditsConsumed: res.creditsConsumed,
    };
  }

  // ==========================================================================
  // 3B. TEACHER / HEADTEACHER PLAYGROUP & EARLY LEARNING ACTIVITY SUITE
  // ==========================================================================
  public static async createPlaygroupActivitySuite(
    ctx: SchoolActorContext,
    input: {
      theme: string;
      activityCategory?:
        | "story-time"
        | "sing-along"
        | "puzzle-play"
        | "drawing"
        | "make-friends"
        | "weekly-pack";
      ageGroup?: string; // EARLY_YEARS | PRE_PRIMARY_1 | PRE_PRIMARY_2 | LOWER_PRIMARY
      classroomId?: string;
      studentId?: string;
      saveToDatabase?: boolean;
      assignToTarget?: boolean;
    },
  ) {
    assertSchoolRole(
      ctx,
      ["SCHOOL_ADMIN", "TEACHER"],
      "generate Playgroup & Early Learning activities",
    );

    const theme = (input.theme || "Safari Animals, Counting & Kindness").trim();
    const category = input.activityCategory || "weekly-pack";
    const ageGroup = input.ageGroup || "EARLY_YEARS";

    const prompt = `Theme / Learning Focus: ${theme}
Requested Category: ${category}
Target Age Group: ${ageGroup} (Playgroup / PP1 / PP2 / Lower Primary)
Generated By Role: ${ctx.role === "SCHOOL_ADMIN" ? "Headteacher / School Administrator" : "Early Years Teacher"} (${ctx.actorName})

Generate a comprehensive Playgroup & Early Learning Activity Package tailored for both the Pupil Play Hub and the Teacher / Headteacher Facilitation Studio.
Respond strictly in JSON matching this structure:
{
  "packTitle": "string",
  "theme": "string",
  "ageGroup": "string",
  "teacherFacilitationGuide": {
    "circleTimeOpener": "string (5-minute physical classroom warm-up song or game)",
    "learningObjectives": ["string"],
    "sensoryAndHandsOnMaterials": ["string"],
    "cbcCompetencies": ["Communication & Collaboration", "Imagination & Creativity", "Self-Efficacy"],
    "headteacherObservationChecklist": ["string (what the Headteacher or Teacher observes during play)"]
  },
  "storyTime": {
    "title": "string",
    "description": "string",
    "instructions": "string",
    "pages": [
      { "id": "p-1", "text": "string", "imageUrl": "https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=800&q=80" },
      { "id": "p-2", "text": "string", "imageUrl": "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80" },
      { "id": "p-3", "text": "string", "imageUrl": "https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=800&q=80" }
    ],
    "comprehensionQuestion": "string",
    "comprehensionOptions": ["string", "string", "string"],
    "comprehensionAnswerIndex": 0
  },
  "puzzlePlay": {
    "title": "string",
    "description": "string",
    "instructions": "string",
    "pairs": [
      { "id": "1", "word": "string", "image": "🦁", "hint": "string" },
      { "id": "2", "word": "string", "image": "🐘", "hint": "string" },
      { "id": "3", "word": "string", "image": "🍎", "hint": "string" },
      { "id": "4", "word": "string", "image": "☀️", "hint": "string" }
    ]
  },
  "drawing": {
    "title": "string",
    "description": "string",
    "instructions": "string",
    "mode": "tracing",
    "templateChar": "A",
    "prompts": ["string", "string", "string"]
  },
  "singAlong": {
    "title": "string",
    "description": "string",
    "instructions": "string",
    "lyrics": ["string", "string", "string", "string"]
  },
  "makeFriends": {
    "title": "string",
    "description": "string",
    "instructions": "string",
    "scenarioTitle": "string",
    "scenarioText": "string",
    "scenarioIcon": "🤝",
    "options": [
      { "text": "string", "isPositive": true, "feedback": "string" },
      { "text": "string", "isPositive": true, "feedback": "string" }
    ],
    "reflection": "string"
  }
}`;

    const res = await aiService.generateText(
      {
        prompt,
        systemPrompt:
          "You are an Early Childhood Development (ECD) Master Educator and Headteacher Curriculum Advisor specializing in Playgroup, Nursery, PP1, PP2, and Lower Primary interactive learning.",
        jsonSchema: true,
        temperature: 0.65,
      },
      {
        companyId: ctx.companyId,
        userId: ctx.userId,
        source: "WEB",
        feature: "school_playgroup_suite",
        actionId: "SCHOOL_ACTIVITY_GEN",
        schoolRole: ctx.role,
        safetyProfile: ctx.safetyProfile,
      },
    );

    const raw = (res.json as any) || {};
    const generatedPack = {
      packTitle: raw.packTitle || `Playgroup Explorer Pack: ${theme}`,
      theme,
      ageGroup,
      teacherFacilitationGuide: raw.teacherFacilitationGuide || {
        circleTimeOpener: `Gather pupils in a joyful circle and introduce "${theme}" using claps, animal sounds, and picture flashcards.`,
        learningObjectives: [
          `Identify key vocabulary and concepts around ${theme}`,
          "Practice fine-motor coordination through tracing and matching",
          "Demonstrate sharing, turn-taking, and empathy with classmates",
        ],
        sensoryAndHandsOnMaterials: [
          "Colorful flashcards and picture cutouts",
          "Crayons, finger paints, and counting blocks",
          "Storybook props and rhythm shakers",
        ],
        cbcCompetencies: [
          "Communication & Collaboration",
          "Imagination & Creativity",
          "Learning to Learn",
          "Self-Efficacy",
        ],
        headteacherObservationChecklist: [
          "Are all pupils actively participating in circle-time songs and story responses?",
          "Are fine-motor tracing and word-image matching scaffolded for different learner paces?",
          "Is positive reinforcement and social-emotional sharing modeled consistently?",
        ],
      },
      storyTime: raw.storyTime || {
        title: `The Magical Adventure of ${theme}`,
        description: `An interactive read-along picture story about ${theme} for ${ageGroup.replace("_", " ")}.`,
        instructions: "Listen to each page, look at the pictures, and answer the fun question at the end!",
        pages: [
          {
            id: "p-1",
            text: `One sunny morning at school, Little Leo and his friends set out to discover all about ${theme}!`,
            imageUrl: "https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=800&q=80",
          },
          {
            id: "p-2",
            text: `Along the path, they counted colorful treasures together and helped every friend take a turn.`,
            imageUrl: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80",
          },
          {
            id: "p-3",
            text: `When they worked as a kind team, their classroom was filled with laughter, songs, and gold stars!`,
            imageUrl: "https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=800&q=80",
          },
        ],
        comprehensionQuestion: `What helped Little Leo and his friends enjoy learning about ${theme}?`,
        comprehensionOptions: [
          "Working together with kindness and teamwork! 🌟",
          "Hiding all the toys 🙈",
          "Going to sleep early 😴",
        ],
        comprehensionAnswerIndex: 0,
      },
      puzzlePlay: raw.puzzlePlay || {
        title: `${theme} — Word & Picture Match`,
        description: `Match each playful picture card to its word and clue about ${theme}!`,
        instructions: "Tap the word and match it to the right picture card!",
        pairs: [
          { id: "1", word: "Lion", image: "🦁", hint: "Brave leader with a golden mane" },
          { id: "2", word: "Elephant", image: "🐘", hint: "Gentle giant with a long trunk" },
          { id: "3", word: "Star", image: "⭐", hint: "Shines brightly when we do our best" },
          { id: "4", word: "Rainbow", image: "🌈", hint: "Many colorful stripes in the sky" },
        ],
      },
      drawing: raw.drawing || {
        title: `Creative Drawing & Tracing: ${theme}`,
        description: `Trace the starter letter and draw your favorite picture from ${theme}!`,
        instructions: "Pick your favorite bright crayon colors, trace the big letter, and draw!",
        mode: "tracing" as const,
        templateChar: (theme[0] || "A").toUpperCase(),
        prompts: [
          `Trace the big letter ${(theme[0] || "A").toUpperCase()} carefully with your finger or crayon`,
          `Draw your favorite character or item from ${theme}`,
          "Color your picture with bright rainbow colors to earn stars!",
        ],
      },
      singAlong: raw.singAlong || {
        title: `Sing-Along Rhyme: ${theme} Song`,
        description: `Clap your hands and sing along to our cheerful classroom rhyme about ${theme}!`,
        instructions: "Clap to the beat and sing each verse out loud with your teacher and friends!",
        lyrics: [
          `Clap your hands, one, two, three, let's explore ${theme} happily!`,
          "Look around and Wave hello, every day we learn and grow!",
          `Step by step and side by side, smiling faces, shining pride!`,
          `Hooray, hooray for ${theme} today, learning together as we play!`,
        ],
      },
      makeFriends: raw.makeFriends || {
        title: `Kindness & Sharing Corner: ${theme}`,
        description: `Practice caring, sharing, and teamwork with friends during ${theme} play time!`,
        instructions: "Read the classroom story with your teacher and pick the kindest choice!",
        scenarioTitle: `Sharing Materials During ${theme} Time`,
        scenarioText: `Two playgroup friends both want to hold the same colorful picture card during ${theme} circle time. What is the kindest thing to do?`,
        scenarioIcon: "🤝",
        options: [
          {
            text: "Sit together and look at the picture card side by side! 🌟",
            isPositive: true,
            feedback: "Wonderful! Sharing side-by-side makes learning twice as fun!",
          },
          {
            text: "Take turns holding it for two minutes each with a big smile! 😊",
            isPositive: true,
            feedback: "Great turn-taking! Everyone gets a fair chance when we are patient.",
          },
        ],
        reflection: `How do we feel when everyone shares during ${theme} time? (Happy, loved, and proud! 💛)`,
      },
    };

    const savedActivities: Array<{
      id: string;
      slug: string;
      categorySlug: string;
      title: string;
      assignmentId?: string;
    }> = [];

    if (input.saveToDatabase !== false) {
      const categoriesToSave: Array<
        "story-time" | "puzzle-play" | "drawing" | "sing-along" | "make-friends"
      > =
        category === "weekly-pack"
          ? ["story-time", "puzzle-play", "drawing", "sing-along", "make-friends"]
          : [category];

      const creatorUserId = await this.resolveActorUserId(ctx);
      const typeMetaMap: Record<
        string,
        { name: string; icon: string; color: string }
      > = {
        "story-time": { name: "Story Time", icon: "📚", color: "#EC4899" },
        "puzzle-play": { name: "Puzzle Play", icon: "🧩", color: "#10B981" },
        drawing: { name: "Creative Drawing", icon: "🖍️", color: "#3B82F6" },
        "sing-along": { name: "Sing-Along", icon: "🎵", color: "#F59E0B" },
        "make-friends": { name: "Make Friends", icon: "🤝", color: "#8B5CF6" },
      };

      for (const catSlug of categoriesToSave) {
        let actType = await prisma.activityType.findFirst({
          where: { companyId: ctx.companyId, slug: catSlug },
        });
        if (!actType) {
          const meta = typeMetaMap[catSlug] || {
            name: catSlug,
            icon: "🎯",
            color: "#6366F1",
          };
          actType = await prisma.activityType.create({
            data: {
              companyId: ctx.companyId,
              name: meta.name,
              slug: catSlug,
              icon: meta.icon,
              color: meta.color,
            },
          });
        }

        let title = "";
        let description = "";
        let instructions = "";
        let contentPayload: Record<string, any> = {};
        const autoSlug = `${catSlug}-${theme}`
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");

        if (catSlug === "story-time") {
          title = generatedPack.storyTime.title;
          description = generatedPack.storyTime.description;
          instructions = generatedPack.storyTime.instructions;
          contentPayload = {
            slug: autoSlug,
            pages: generatedPack.storyTime.pages,
            comprehensionQuestions: [
              {
                question: generatedPack.storyTime.comprehensionQuestion,
                options: generatedPack.storyTime.comprehensionOptions,
                answer: generatedPack.storyTime.comprehensionAnswerIndex || 0,
              },
            ],
            teacherGuide: generatedPack.teacherFacilitationGuide,
          };
        } else if (catSlug === "puzzle-play") {
          title = generatedPack.puzzlePlay.title;
          description = generatedPack.puzzlePlay.description;
          instructions = generatedPack.puzzlePlay.instructions;
          contentPayload = {
            slug: autoSlug,
            type: "word-image-match",
            pairs: generatedPack.puzzlePlay.pairs,
            teacherGuide: generatedPack.teacherFacilitationGuide,
          };
        } else if (catSlug === "drawing") {
          title = generatedPack.drawing.title;
          description = generatedPack.drawing.description;
          instructions = generatedPack.drawing.instructions;
          contentPayload = {
            slug: autoSlug,
            mode: generatedPack.drawing.mode || "tracing",
            templateChar: generatedPack.drawing.templateChar || "A",
            outlineUrl: "",
            prompts: generatedPack.drawing.prompts,
            teacherGuide: generatedPack.teacherFacilitationGuide,
          };
        } else if (catSlug === "sing-along") {
          title = generatedPack.singAlong.title;
          description = generatedPack.singAlong.description;
          instructions = generatedPack.singAlong.instructions;
          const lines: string[] = Array.isArray(generatedPack.singAlong.lyrics)
            ? generatedPack.singAlong.lyrics
            : String(generatedPack.singAlong.lyrics || "").split("\n").filter(Boolean);
          contentPayload = {
            slug: autoSlug,
            mediaType: "audio",
            audioUrl: "",
            videoUrl: null,
            lyrics: lines,
            timedLyrics: lines.map((line, i) => ({ time: i * 4, text: line })),
            teacherGuide: generatedPack.teacherFacilitationGuide,
          };
        } else if (catSlug === "make-friends") {
          title = generatedPack.makeFriends.title;
          description = generatedPack.makeFriends.description;
          instructions = generatedPack.makeFriends.instructions;
          contentPayload = {
            slug: autoSlug,
            title: generatedPack.makeFriends.scenarioTitle,
            scenario: generatedPack.makeFriends.scenarioText,
            icon: generatedPack.makeFriends.scenarioIcon || "🤝",
            options: generatedPack.makeFriends.options,
            reflection: generatedPack.makeFriends.reflection,
            teacherGuide: generatedPack.teacherFacilitationGuide,
          };
        }

        const interactiveDefinition = adaptLegacyActivityToUniversal({
          id: `pg-${autoSlug}`,
          title,
          description,
          instructions,
          points: 15,
          ageGroup,
          activityType: { slug: catSlug, name: actType.name },
          content: contentPayload,
        });
        contentPayload.interactiveDefinition = interactiveDefinition;

        const createdAct = await prisma.activity.create({
          data: {
            companyId: ctx.companyId,
            activityTypeId: actType.id,
            title,
            description,
            instructions,
            durationMins: 15,
            points: 15,
            ageGroup,
            createdById: creatorUserId,
            isPublished: true,
            isAiGenerated: true,
            content: contentPayload as any,
          },
        });

        let assignmentId: string | undefined;
        if (input.assignToTarget !== false && (input.classroomId || input.studentId || ctx.assignedClassroomIds[0])) {
          const createdAssign = await prisma.activityAssignment
            .create({
              data: {
                companyId: ctx.companyId,
                activityId: createdAct.id,
                assignedById: creatorUserId,
                classroomId: input.classroomId || ctx.assignedClassroomIds[0] || undefined,
                studentId: input.studentId || undefined,
                instructions: `Have fun exploring "${title}" in the Pupil Play Hub! ⭐`,
                isActive: true,
              },
            })
            .catch(() => null);
          assignmentId = createdAssign?.id;
        }

        savedActivities.push({
          id: createdAct.id,
          slug: autoSlug,
          categorySlug: catSlug,
          title: createdAct.title,
          assignmentId,
        });
      }
    }

    const { taskId } = await this.recordTaskAndApproval({
      ctx,
      taskType: "SCHOOL_PLAYGROUP_SUITE",
      title: `Playgroup Activity ${category === "weekly-pack" ? "Weekly Pack" : category}: ${theme} (${ageGroup})`,
      input,
      output: {
        generatedPack,
        savedActivities,
      },
      requiresApproval: false,
    });

    return {
      taskId,
      category,
      ageGroup,
      theme,
      generatedPack,
      savedActivities,
      savedActivitiesCount: savedActivities.length,
      creditsConsumed: res.creditsConsumed,
    };
  }

  public static async generatePlaygroupSubmissionPraise(
    ctx: SchoolActorContext,
    input: {
      studentName: string;
      activityTitle: string;
      activityCategory?: string;
      starsEarned?: number;
    },
  ) {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "generate pupil praise feedback");

    const res = await aiService.generateText(
      {
        prompt: `Write a warm, joyful, encouraging 1-2 sentence Teacher/Headteacher praise note for a Playgroup/Early Years pupil named ${input.studentName || "Little Explorer"} who completed "${input.activityTitle || "Creative Activity"}" (${input.activityCategory || "early learning"}) and earned ${input.starsEarned || 3} stars. Include 1-2 cheerful emojis.`,
        systemPrompt:
          "You are a warm, encouraging Early Childhood Teacher and Headteacher praising a young learner's effort and creativity.",
        maxTokens: 150,
        temperature: 0.7,
      },
      {
        companyId: ctx.companyId,
        userId: ctx.userId,
        source: "WEB",
        feature: "school_playgroup_praise",
        actionId: "SCHOOL_REPORT_COMMENT",
        schoolRole: ctx.role,
        safetyProfile: ctx.safetyProfile,
      },
    );

    const cleanNote =
      (res.content || "").trim().replace(/^["']|["']$/g, "") ||
      `Wonderful effort on "${input.activityTitle}", ${input.studentName}! Your creativity and bright enthusiasm make our classroom shine! 🌟🎨`;

    return {
      praiseNote: cleanNote,
      creditsConsumed: res.creditsConsumed,
    };
  }

  // ==========================================================================
  // 4. ASSIGNMENTS & REMEDIAL ASSIGNMENTS FOR LOW-PERFORMING STUDENTS
  // ==========================================================================
  public static async createAndSaveAssignment(
    ctx: SchoolActorContext,
    input: {
      courseId?: string;
      subject: string;
      gradeLevel: string;
      topic: string;
      questionCount?: number;
      difficulty?: "Easy" | "Medium" | "Hard";
      questionTypes?: ("MULTIPLE_CHOICE" | "SHORT_ANSWER" | "TRUE_FALSE")[];
      dueDate?: string;
      autoApproveAndPublish?: boolean;
      targetStudentIds?: string[];
    },
  ) {
    assertTeacherCourseAccess(ctx, input.courseId);

    const mappedTypes = (input.questionTypes || ["MULTIPLE_CHOICE", "SHORT_ANSWER"]).map((t) =>
      t === "MULTIPLE_CHOICE"
        ? "multiple_choice"
        : t === "TRUE_FALSE"
          ? "true_false"
          : "short_answer",
    ) as Array<"multiple_choice" | "short_answer" | "essay" | "true_false" | "fill_blank">;

    const generated = await schoolAIService.generateAssignment(
      {
        subject: input.subject,
        gradeLevel: input.gradeLevel,
        topic: input.topic,
        questionCount: input.questionCount || 5,
        difficulty: (input.difficulty?.toLowerCase() as "easy" | "medium" | "hard") || "medium",
        questionTypes: mappedTypes,
      },
      ctx.companyId,
      ctx.userId || ctx.actorId,
    );

    const targetCourse = input.courseId
      ? await prisma.course.findFirst({ where: { id: input.courseId, companyId: ctx.companyId } })
      : await prisma.course.findFirst({
          where: {
            companyId: ctx.companyId,
            title: { contains: input.subject, mode: "insensitive" },
          },
        });

    let savedAssignmentId: string | undefined;
    const status = input.autoApproveAndPublish ? "Published" : "Draft";

    if (targetCourse) {
      assertTeacherCourseAccess(ctx, targetCourse.id);
      const educatorId = await this.resolveEducatorId(ctx);
      const questions = generated.questions || [];
      const totalPoints = questions.reduce((sum, q) => sum + (Number(q.points) || 2), 0);

      const created = await prisma.courseAssignment.create({
        data: {
          courseId: targetCourse.id,
          companyId: ctx.companyId,
          createdById: educatorId,
          title: generated.title || `${input.subject}: ${input.topic} Assignment`,
          description:
            generated.instructions ||
            `Complete all questions on ${input.topic} (${input.gradeLevel}).`,
          instructions: generated.instructions || undefined,
          type: "QUIZ",
          status,
          maxGrade: totalPoints,
          dueDate: input.dueDate
            ? new Date(input.dueDate)
            : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          courseAssignmentQuestions: {
            create: questions.map((q, idx) => ({
              questionText: q.questionText,
              questionType: (q.questionType as any) || "MULTIPLE_CHOICE",
              options: q.options || [],
              correctAnswer: q.correctAnswer || "",
              points: Number(q.points) || 2,
              order: idx + 1,
            })),
          },
        },
        include: { courseAssignmentQuestions: true },
      });
      savedAssignmentId = created.id;
    }

    const requiresApproval = !input.autoApproveAndPublish;
    const { taskId, approvalId } = await this.recordTaskAndApproval({
      ctx,
      taskType: "SCHOOL_ASSIGNMENT_GEN",
      title: `Draft Assignment: ${generated.title || input.topic}`,
      input,
      output: {
        assignmentId: savedAssignmentId,
        courseId: targetCourse?.id,
        status,
        targetStudentIds: input.targetStudentIds || [],
        generated,
      },
      requiresApproval,
      actionType: "PUBLISH_SCHOOL_ASSIGNMENT",
      approvalDescription: `Review and approve publishing assignment "${generated.title || input.topic}" to students.`,
    });

    return {
      taskId,
      approvalId,
      requiresApproval,
      assignmentId: savedAssignmentId,
      courseId: targetCourse?.id,
      status,
      assignment: generated,
    };
  }

  /**
   * Identifies students who performed poorly (< thresholdPercentage) in a given subject/exam/topic
   * and generates a targeted remedial assignment staged in Draft for teacher approval.
   */
  public static async generateRemedialAssignmentForWeakStudents(
    ctx: SchoolActorContext,
    input: {
      courseId?: string;
      examId?: string;
      subject?: string;
      topic?: string;
      gradeLevel?: string;
      thresholdPercentage?: number;
    },
  ) {
    assertTeacherCourseAccess(ctx, input.courseId);
    const threshold = input.thresholdPercentage || 50;

    const weakStudents: Array<{
      studentId: string;
      studentName: string;
      admissionNumber: string;
      score: number;
      maxScore: number;
      percentage: number;
    }> = [];

    let resolvedSubject = input.subject || "Mathematics";
    let resolvedTopic = input.topic || "Fractions & Core Foundations";
    let resolvedCourseId = input.courseId;
    let resolvedGradeLevel = input.gradeLevel || "Grade 5";

    if (input.examId && /^[0-9a-fA-F]{24}$/.test(input.examId)) {
      const exam = await prisma.exam.findFirst({
        where: { id: input.examId, companyId: ctx.companyId },
        include: {
          course: true,
          academicLevel: true,
          ExamSubmission: {
            include: {
              student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } },
            },
          },
        },
      });
      if (exam) {
        resolvedCourseId = exam.courseId;
        resolvedSubject = exam.course?.title || resolvedSubject;
        resolvedTopic = exam.title;
        resolvedGradeLevel = exam.academicLevel?.name || resolvedGradeLevel;
        const maxMarks = exam.totalPoints || 100;
        for (const sub of exam.ExamSubmission) {
          if (sub.score !== null && sub.score !== undefined) {
            const pct = Math.round((sub.score / maxMarks) * 100);
            if (pct < threshold) {
              weakStudents.push({
                studentId: sub.student.id,
                studentName: `${sub.student.firstName} ${sub.student.lastName}`,
                admissionNumber: sub.student.admissionNumber,
                score: sub.score,
                maxScore: maxMarks,
                percentage: pct,
              });
            }
          }
        }
      }
    }

    if (weakStudents.length === 0) {
      const grades = await prisma.grade.findMany({
        where: {
          companyId: ctx.companyId,
          ...(resolvedCourseId ? { courseId: resolvedCourseId } : {}),
        },
        include: {
          student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } },
          course: {
            include: {
              academicLevels: {
                include: { academicLevel: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      });

      const seen = new Set<string>();
      for (const g of grades) {
        const pct = Math.round(g.score);
        if (pct < threshold && !seen.has(g.studentId)) {
          seen.add(g.studentId);
          resolvedCourseId = resolvedCourseId || g.courseId;
          resolvedSubject = input.subject || g.course.title;
          resolvedGradeLevel =
            input.gradeLevel ||
            g.course.academicLevels?.[0]?.academicLevel?.name ||
            resolvedGradeLevel;
          weakStudents.push({
            studentId: g.student.id,
            studentName: `${g.student.firstName} ${g.student.lastName}`,
            admissionNumber: g.student.admissionNumber,
            score: g.score,
            maxScore: 100,
            percentage: pct,
          });
        }
      }
    }

    // 2. Generate targeted remedial assignment in Draft mode requiring teacher approval
    const assignmentResult = await this.createAndSaveAssignment(ctx, {
      courseId: resolvedCourseId,
      subject: resolvedSubject,
      gradeLevel: resolvedGradeLevel,
      topic: `Remedial Practice: ${resolvedTopic}`,
      questionCount: 5,
      difficulty: "Easy",
      autoApproveAndPublish: false,
      targetStudentIds: weakStudents.map((s) => s.studentId),
    });

    return {
      ...assignmentResult,
      thresholdPercentage: threshold,
      targetedStudentsCount: weakStudents.length,
      targetedStudents: weakStudents,
    };
  }

  public static async approveAndPublishAssignment(ctx: SchoolActorContext, assignmentId: string) {
    const assignment = await prisma.courseAssignment.findUnique({
      where: { id: assignmentId },
      include: { course: true, courseAssignmentQuestions: true },
    });
    if (!assignment || assignment.course.companyId !== ctx.companyId) {
      throw new AIPlatformError("ASSIGNMENT_NOT_FOUND", "Assignment not found in this school.", 404);
    }
    assertTeacherCourseAccess(ctx, assignment.courseId);

    const updated = await prisma.courseAssignment.update({
      where: { id: assignmentId },
      data: { status: "Published" },
      include: { courseAssignmentQuestions: true },
    });

    return updated;
  }

  // ==========================================================================
  // 5. EXAMINATION & MARKING SCHEME INTELLIGENCE WORKFLOW
  // ==========================================================================
  public static async createDraftExamWithQuestions(
    ctx: SchoolActorContext,
    input: {
      courseId?: string;
      academicLevelId?: string;
      termId?: string;
      categoryId?: string;
      subject: string;
      gradeLevel: string;
      topic: string;
      durationMinutes?: number;
      totalMarks?: number;
      SaveToDatabase?: boolean;
    },
  ) {
    assertTeacherCourseAccess(ctx, input.courseId);

    const targetMarks = input.totalMarks || 30;
    const durationMinutes = input.durationMinutes || 60;

    const prompt = `Subject: ${input.subject}
Grade Level: ${input.gradeLevel}
Topics Covered: ${input.topic}
Duration: ${durationMinutes} minutes
Total Marks: ${targetMarks}

Generate a formal school examination paper with Section A (Multiple Choice), Section B (Short Answer), and Section C (Extended Application), along with a confidential Marking Scheme.
Ensure the sum of question points equals ${targetMarks}.
Respond strictly in JSON matching:
{
  "title": "string",
  "subject": "string",
  "topic": "string",
  "gradeLevel": "string",
  "durationMinutes": number,
  "totalMarks": number,
  "passingMarks": number,
  "instructions": ["string"],
  "questions": [
    {
      "questionNumber": number,
      "section": "string",
      "questionText": "string",
      "questionType": "MULTIPLE_CHOICE | SHORT_ANSWER | ESSAY",
      "options": ["string"],
      "correctAnswer": "string",
      "markingRubric": "string",
      "bloomTaxonomy": "string",
      "points": number
    }
  ],
  "markingSchemeSummary": "string"
}`;

    const res = await aiService.generateText(
      {
        prompt,
        systemPrompt:
          "You are a Chief School Examination Officer and Curriculum Assessment Specialist.",
        jsonSchema: true,
        temperature: 0.4,
      },
      {
        companyId: ctx.companyId,
        userId: ctx.userId,
        source: "WEB",
        feature: "generate_assessment",
        actionId: "SCHOOL_ASSESSMENT_GEN",
        schoolRole: ctx.role,
        safetyProfile: ctx.safetyProfile,
      },
    );

    const examDraft = (res.json as any) || {};
    const rawQuestions: any[] = Array.isArray(examDraft.questions) ? examDraft.questions : [];

    // Validate & reconcile total marks so sum of question points strictly equals totalMarks
    let sumPoints = rawQuestions.reduce((acc, q) => acc + (Number(q.points) || 2), 0);
    if (rawQuestions.length > 0 && sumPoints !== targetMarks) {
      const diff = targetMarks - sumPoints;
      const lastIdx = rawQuestions.length - 1;
      rawQuestions[lastIdx].points = Math.max(1, (Number(rawQuestions[lastIdx].points) || 2) + diff);
      sumPoints = rawQuestions.reduce((acc, q) => acc + Number(q.points), 0);
    }

    let savedExamId: string | undefined;

    if (input.SaveToDatabase !== false && rawQuestions.length > 0) {
      const course = input.courseId
        ? await prisma.course.findFirst({
            where: { id: input.courseId, companyId: ctx.companyId },
            include: { academicLevels: true },
          })
        : await prisma.course.findFirst({
            where: {
              companyId: ctx.companyId,
              title: { contains: input.subject, mode: "insensitive" },
            },
            include: { academicLevels: true },
          });

      const academicLevel = input.academicLevelId
        ? await prisma.academicLevel.findFirst({
            where: { id: input.academicLevelId, companyId: ctx.companyId },
          })
        : course?.academicLevels?.[0]?.academicLevelId
        ? await prisma.academicLevel.findFirst({
            where: { id: course.academicLevels[0].academicLevelId },
          })
        : await prisma.academicLevel.findFirst({ where: { companyId: ctx.companyId } });

      if (course) {
        assertTeacherCourseAccess(ctx, course.id);
        const educatorId = await this.resolveEducatorId(ctx);
        const examRecord = await prisma.exam.create({
          data: {
            companyId: ctx.companyId,
            title: examDraft.title || `${input.gradeLevel} ${input.subject} Exam — ${input.topic}`,
            description: examDraft.markingSchemeSummary || `Assessment covering ${input.topic}`,
            courseId: course.id,
            academicLevelId: academicLevel?.id,
            createdByEducatorId: educatorId,
            type: "MIDTERM",
            date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            durationMinutes,
            totalPoints: sumPoints,
            isPublished: false, // Strictly unpublished until approved!
            questions: {
              create: rawQuestions.map((q, idx) => ({
                questionText: q.questionText,
                questionType: (q.questionType as any) || "SHORT_ANSWER",
                options: q.options || [],
                correctAnswer: `${q.correctAnswer || ""}${q.markingRubric ? ` | Rubric: ${q.markingRubric}` : ""}`,
                points: Number(q.points) || 2,
                order: idx + 1,
              })),
            },
          },
        });
        savedExamId = examRecord.id;
      }
    }

    const normalizedAssessment = {
      ...examDraft,
      title: examDraft.title || `${input.gradeLevel} ${input.subject} Examination — ${input.topic}`,
      subject: input.subject,
      gradeLevel: input.gradeLevel,
      topic: input.topic,
      durationMinutes,
      totalMarks: sumPoints,
      passingMarks: Math.round(sumPoints * 0.5),
      isPublished: false,
      questions: rawQuestions,
    };

    const { taskId, approvalId } = await this.recordTaskAndApproval({
      ctx,
      taskType: "SCHOOL_ASSESSMENT_GEN",
      title: `Draft Examination: ${normalizedAssessment.title}`,
      input,
      output: {
        examId: savedExamId,
        isPublished: false,
        assessment: normalizedAssessment,
      },
      requiresApproval: true,
      actionType: "PUBLISH_SCHOOL_EXAM",
      approvalDescription: `Review and approve Examination Paper & Marking Scheme "${normalizedAssessment.title}" (${sumPoints} Marks) before publishing to students.`,
    });

    return {
      taskId,
      approvalId,
      requiresApproval: true,
      examId: savedExamId,
      isPublished: false,
      assessment: normalizedAssessment,
      creditsConsumed: res.creditsConsumed,
    };
  }

  public static async approveAndPublishExam(ctx: SchoolActorContext, examId: string) {
    const exam = await prisma.exam.findFirst({
      where: { id: examId, companyId: ctx.companyId },
      include: { questions: true, course: true, academicLevel: true },
    });
    if (!exam) {
      throw new AIPlatformError("EXAM_NOT_FOUND", "Examination record not found.", 404);
    }
    assertTeacherCourseAccess(ctx, exam.courseId);

    const published = await prisma.exam.update({
      where: { id: exam.id },
      data: { isPublished: true },
      include: { questions: true, course: true, academicLevel: true },
    });

    return published;
  }

  // ==========================================================================
  // 6. FINANCE, FEE ARREARS, INVOICING & VERIFIED RECEIPT ENGINE
  // ==========================================================================
  public static computeFeeRecordTotals(rec: {
    appliedFeeItems?: any[];
    amountPaid?: number | null;
  }) {
    const items = Array.isArray(rec.appliedFeeItems) ? rec.appliedFeeItems : [];
    const totalDue = items.reduce(
      (sum, item: any) => sum + Number(item?.amount ?? item?.defaultAmount ?? 0),
      0,
    );
    const amountPaid = Number(rec.amountPaid || 0);
    const balance = Math.max(0, totalDue - amountPaid);
    return { totalDue, amountPaid, balance };
  }

  public static async identifyStudentsWithArrears(
    ctx: SchoolActorContext,
    filters: {
      termId?: string;
      academicLevelId?: string;
      classroomId?: string;
      minBalance?: number;
    } = {},
  ) {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "FINANCE"], "access student fee arrears and financial records");

    const minBalance = filters.minBalance ?? 1;
    const feeRecords = await prisma.studentFeeRecord.findMany({
      where: {
        student: { companyId: ctx.companyId },
        ...(filters.termId ? { term: filters.termId } : {}),
      },
      include: {
        student: {
          include: {
            parent: {
              include: {
                user: { select: { name: true, email: true } },
              },
            },
            StudentAcademicLevel: {
              include: {
                academicLevel: { select: { id: true, name: true } },
                classRoom: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
      orderBy: { id: "desc" },
    });

    const arrearsList = feeRecords
      .map((rec) => {
        const { totalDue, amountPaid, balance } = this.computeFeeRecordTotals(rec);
        const currentPlacement = rec.student.StudentAcademicLevel?.[0];
        return {
          feeRecordId: rec.id,
          studentId: rec.student.id,
          studentName: `${rec.student.firstName} ${rec.student.lastName}`,
          admissionNumber: rec.student.admissionNumber,
          gradeLevel: currentPlacement?.academicLevel?.name || rec.student.currentClass || "Unassigned",
          academicLevelId: currentPlacement?.academicLevel?.id,
          classroomName: currentPlacement?.classRoom?.name || "Main",
          classroomId: currentPlacement?.classRoom?.id,
          termId: rec.term,
          termName: rec.term || "Current Term",
          academicYear: rec.academicYear || String(new Date().getFullYear()),
          totalDue,
          amountPaid,
          balance,
          status: rec.paymentStatus,
          parentName: rec.student.parent?.user?.name || undefined,
          parentPhone: rec.student.parent?.phone || undefined,
          parentEmail: rec.student.parent?.user?.email || undefined,
        };
      })
      .filter((item) => {
        if (item.balance < minBalance) return false;
        if (filters.academicLevelId && item.academicLevelId !== filters.academicLevelId) return false;
        if (filters.classroomId && item.classroomId !== filters.classroomId) return false;
        return true;
      });

    const totalOutstandingBalance = arrearsList.reduce((sum, item) => sum + item.balance, 0);

    return {
      studentsWithArrearsCount: arrearsList.length,
      totalOutstandingBalance,
      students: arrearsList,
    };
  }

  /**
   * Stages a batch of fee invoices and payment links for students with outstanding fees.
   * Requires human approval before bulk payment links / reminders are dispatched.
   */
  public static async stageFeeInvoicesForArrears(
    ctx: SchoolActorContext,
    params: {
      termId?: string;
      academicLevelId?: string;
      classroomId?: string;
      minBalance?: number;
      dueDate?: string;
      autoApprove?: boolean;
    } = {},
  ) {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "FINANCE"], "generate student fee invoices");

    const arrearsData = await this.identifyStudentsWithArrears(ctx, params);

    const stagedInvoices = arrearsData.students.map((s, idx) => ({
      invoiceRef: `FEE-${new Date().getFullYear()}-${String(idx + 1).padStart(4, "0")}`,
      feeRecordId: s.feeRecordId,
      studentId: s.studentId,
      studentName: s.studentName,
      admissionNumber: s.admissionNumber,
      gradeLevel: s.gradeLevel,
      termName: s.termName,
      academicYear: s.academicYear,
      totalBilled: s.totalDue,
      amountPaid: s.amountPaid,
      outstandingBalance: s.balance,
      parentName: s.parentName,
      parentPhone: s.parentPhone,
    }));

    let createdPaymentLinksCount = 0;
    if (params.autoApprove && stagedInvoices.length > 0) {
      for (const inv of stagedInvoices) {
        const code = `fee_${crypto.randomBytes(12).toString("hex")}`;
        await prisma.schoolFeePaymentLink.create({
          data: {
            code,
            companyId: ctx.companyId,
            studentId: inv.studentId,
            studentFeeRecordId: inv.feeRecordId,
            academicYear: inv.academicYear || String(new Date().getFullYear()),
            term: inv.termName || "Term 1",
            title: `School Fee Invoice (${inv.termName})`,
            amountDue: inv.outstandingBalance,
            currency: "KES",
            expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
        });
        createdPaymentLinksCount++;
      }
    }

    const requiresApproval = !params.autoApprove;
    const { taskId, approvalId } = await this.recordTaskAndApproval({
      ctx,
      taskType: "SCHOOL_FINANCE_INVOICE_BATCH",
      title: `Fee Invoices Batch (${stagedInvoices.length} students • KES ${arrearsData.totalOutstandingBalance.toLocaleString()})`,
      input: params,
      output: {
        studentsCount: stagedInvoices.length,
        totalOutstandingBalance: arrearsData.totalOutstandingBalance,
        stagedInvoices,
        createdPaymentLinksCount,
      },
      requiresApproval,
      actionType: "APPROVE_BULK_FEE_INVOICES",
      approvalDescription: `Approve generating and dispatching ${stagedInvoices.length} fee invoice(s) totaling KES ${arrearsData.totalOutstandingBalance.toLocaleString()}.`,
    });

    return {
      taskId,
      approvalId,
      requiresApproval,
      studentsCount: stagedInvoices.length,
      totalOutstandingBalance: arrearsData.totalOutstandingBalance,
      stagedInvoices,
      createdPaymentLinksCount,
    };
  }

  /**
   * Generates an official School Fee Receipt strictly from a VERIFIED payment in StudentFeeRecord.
   * Refuses to fabricate receipts for unverified or zero payments.
   */
  public static async generateVerifiedFeeReceiptPdf(
    ctx: SchoolActorContext,
    params: {
      feeRecordId: string;
      paymentId?: string;
    },
  ) {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "FINANCE"], "generate official school fee receipts");

    const feeRecord = await prisma.studentFeeRecord.findFirst({
      where: { id: params.feeRecordId, student: { companyId: ctx.companyId } },
      include: { student: true },
    });

    if (!feeRecord) {
      throw new AIPlatformError("FEE_RECORD_NOT_FOUND", "Student fee record not found.", 404);
    }

    const payments = Array.isArray(feeRecord.payments) ? (feeRecord.payments as any[]) : [];
    if (feeRecord.amountPaid <= 0 || payments.length === 0) {
      throw new AIPlatformError(
        "UNVERIFIED_PAYMENT_RECEIPT_FORBIDDEN",
        `Cannot generate a fee receipt for ${feeRecord.student.firstName} ${feeRecord.student.lastName}: No verified payment has been recorded on this fee ledger (Amount Paid: ${feeRecord.amountPaid}).`,
        400,
      );
    }

    if (params.paymentId) {
      const matched = payments.find(
        (p) =>
          p.id === params.paymentId ||
          p.paymentId === params.paymentId ||
          p.reference === params.paymentId ||
          p.receiptNumber === params.paymentId,
      );
      if (!matched) {
        throw new AIPlatformError(
          "PAYMENT_REFERENCE_NOT_FOUND",
          `Payment reference '${params.paymentId}' was not found in the verified fee ledger for this student.`,
          400,
        );
      }
    }

    const sourceId = params.paymentId
      ? `${feeRecord.id}:${params.paymentId}`
      : feeRecord.id;

    const pdfResult = await generateDocument({
      type: "STUDENT_FEE_RECEIPT",
      companyId: ctx.companyId,
      sourceId,
      userId: ctx.userId,
    });

    return pdfResult;
  }

  public static async generateFeeCollectionReport(
    ctx: SchoolActorContext,
    termId?: string,
  ) {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "FINANCE"], "view financial fee collection reports");

    const records = await prisma.studentFeeRecord.findMany({
      where: {
        student: { companyId: ctx.companyId },
        ...(termId ? { term: termId } : {}),
      },
      include: {
        student: {
          include: {
            StudentAcademicLevel: {
              include: { academicLevel: true, classRoom: true },
            },
          },
        },
      },
    });

    let totalBilled = 0;
    let totalCollected = 0;
    let totalArrears = 0;
    let paidInFullCount = 0;
    let partialCount = 0;
    let unpaidCount = 0;

    const byGrade: Record<
      string,
      { gradeName: string; students: number; billed: number; collected: number; arrears: number }
    > = {};
    const byMethod: Record<string, number> = {};

    for (const r of records) {
      const { totalDue: due, amountPaid: paid, balance: bal } = this.computeFeeRecordTotals(r);

      totalBilled += due;
      totalCollected += paid;
      totalArrears += bal;

      if (bal <= 0 && due > 0) paidInFullCount++;
      else if (paid > 0) partialCount++;
      else unpaidCount++;

      const gradeName =
        r.student.StudentAcademicLevel?.[0]?.academicLevel?.name ||
        r.student.currentClass ||
        "General";
      if (!byGrade[gradeName]) {
        byGrade[gradeName] = { gradeName, students: 0, billed: 0, collected: 0, arrears: 0 };
      }
      byGrade[gradeName].students += 1;
      byGrade[gradeName].billed += due;
      byGrade[gradeName].collected += paid;
      byGrade[gradeName].arrears += bal;

      const payments = Array.isArray(r.payments) ? (r.payments as any[]) : [];
      for (const p of payments) {
        const method = String(p.method || "M-Pesa / Bank").toUpperCase();
        byMethod[method] = (byMethod[method] || 0) + Number(p.amount || 0);
      }
    }

    const collectionRate =
      totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 1000) / 10 : 0;

    return {
      totalStudentsBilled: records.length,
      totalBilled,
      totalCollected,
      totalArrears,
      collectionRatePercentage: collectionRate,
      statusBreakdown: {
        paidInFullCount,
        partialCount,
        unpaidCount,
      },
      gradeBreakdown: Object.values(byGrade),
      paymentMethodBreakdown: byMethod,
    };
  }

  // ==========================================================================
  // 7. SCHOOL-WIDE NOTIFICATIONS & COMMUNICATION AI
  // ==========================================================================
  public static async resolveCommunicationAudience(
    ctx: SchoolActorContext,
    audienceSpec: {
      audienceType:
        | "ALL_PARENTS"
        | "GRADE_PARENTS"
        | "CLASS_PARENTS"
        | "ARREARS_PARENTS"
        | "ALL_TEACHERS"
        | "ALL_STAFF"
        | "ALL_STUDENTS";
      academicLevelId?: string;
      classroomId?: string;
      minArrearsBalance?: number;
    },
  ) {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER", "FINANCE"], "resolve notification audiences");

    if (
      ctx.role === "TEACHER" &&
      (audienceSpec.audienceType === "ARREARS_PARENTS" || audienceSpec.audienceType === "ALL_STAFF")
    ) {
      throw new AIPlatformError(
        "FORBIDDEN_AUDIENCE_SCOPE",
        "Teachers can only target parents or students of their classes/grades.",
        403,
      );
    }

    const recipients: Array<{
      id: string;
      name: string;
      role: string;
      phone?: string;
      email?: string;
      studentName?: string;
      detail?: string;
    }> = [];

    if (
      audienceSpec.audienceType === "ALL_PARENTS" ||
      audienceSpec.audienceType === "GRADE_PARENTS" ||
      audienceSpec.audienceType === "CLASS_PARENTS"
    ) {
      const students = await prisma.student.findMany({
        where: {
          companyId: ctx.companyId,
          ...(audienceSpec.academicLevelId || audienceSpec.classroomId
            ? {
                StudentAcademicLevel: {
                  some: {
                    ...(audienceSpec.academicLevelId
                      ? { academicLevelId: audienceSpec.academicLevelId }
                      : {}),
                    ...(audienceSpec.classroomId ? { classRoomId: audienceSpec.classroomId } : {}),
                  },
                },
              }
            : {}),
        },
        include: {
          parent: {
            include: {
              user: { select: { name: true, email: true } },
            },
          },
          StudentAcademicLevel: {
            include: { academicLevel: true, classRoom: true },
          },
        },
      });

      const seenParents = new Set<string>();
      for (const s of students) {
        if (s.parent && !seenParents.has(s.parent.id)) {
          seenParents.add(s.parent.id);
          recipients.push({
            id: s.parent.id,
            name: s.parent.user?.name || `Parent of ${s.firstName}`,
            role: "PARENT",
            phone: s.parent.phone || undefined,
            email: s.parent.user?.email || undefined,
            studentName: `${s.firstName} ${s.lastName}`,
            detail: s.StudentAcademicLevel?.[0]?.academicLevel?.name || "Student Parent",
          });
        }
      }
    } else if (audienceSpec.audienceType === "ARREARS_PARENTS") {
      const arrears = await this.identifyStudentsWithArrears(ctx, {
        academicLevelId: audienceSpec.academicLevelId,
        classroomId: audienceSpec.classroomId,
        minBalance: audienceSpec.minArrearsBalance || 1,
      });
      for (const item of arrears.students) {
        recipients.push({
          id: item.studentId,
          name: item.parentName || `Parent of ${item.studentName}`,
          role: "PARENT",
          phone: item.parentPhone,
          email: item.parentEmail,
          studentName: item.studentName,
          detail: `Balance: KES ${item.balance.toLocaleString()}`,
        });
      }
    } else if (audienceSpec.audienceType === "ALL_TEACHERS") {
      const educators = await prisma.educator.findMany({
        where: { companyId: ctx.companyId },
        include: { user: { select: { name: true, email: true } } },
      });
      for (const ed of educators) {
        recipients.push({
          id: ed.id,
          name: ed.user?.name || "School Educator",
          role: "TEACHER",
          phone: ed.phone || undefined,
          email: ed.user?.email || undefined,
          detail: ed.specialty || "Academic Staff",
        });
      }
    } else if (audienceSpec.audienceType === "ALL_STAFF") {
      const staffUsers = await prisma.user.findMany({
        where: { companyId: ctx.companyId },
        take: 100,
      });
      for (const st of staffUsers) {
        recipients.push({
          id: st.id,
          name: st.name || st.email || "School Staff",
          role: String(st.role || "STAFF"),
          phone: st.phone || undefined,
          email: st.email || undefined,
          detail: "School Staff",
        });
      }
    } else if (audienceSpec.audienceType === "ALL_STUDENTS") {
      const students = await prisma.student.findMany({
        where: { companyId: ctx.companyId },
        take: 200,
      });
      for (const s of students) {
        recipients.push({
          id: s.id,
          name: `${s.firstName} ${s.lastName}`,
          role: "STUDENT",
          email: s.contactEmail || undefined,
          detail: `Adm: ${s.admissionNumber}`,
        });
      }
    }

    return {
      audienceType: audienceSpec.audienceType,
      recipientCount: recipients.length,
      recipientsPreview: recipients.slice(0, 25),
      allRecipients: recipients,
    };
  }

  public static async stageCommunicationDraft(
    ctx: SchoolActorContext,
    input: {
      topic: string;
      audienceType:
        | "ALL_PARENTS"
        | "GRADE_PARENTS"
        | "CLASS_PARENTS"
        | "ARREARS_PARENTS"
        | "ALL_TEACHERS"
        | "ALL_STAFF"
        | "ALL_STUDENTS";
      academicLevelId?: string;
      classroomId?: string;
      channels?: ("IN_APP" | "WHATSAPP" | "SMS" | "EMAIL")[];
      customMessage?: string;
      autoApproveAndSend?: boolean;
    },
  ) {
    const audience = await this.resolveCommunicationAudience(ctx, {
      audienceType: input.audienceType,
      academicLevelId: input.academicLevelId,
      classroomId: input.classroomId,
    });

    const prompt = `Topic: ${input.topic}
Audience: ${input.audienceType} (${audience.recipientCount} recipients)

Draft an official school communication with inAppMessage, whatsappMessage, smsMessage, and emailSubject in JSON.`;

    const res = await aiService.generateText(
      {
        prompt,
        systemPrompt: "You are a School Communications Officer.",
        jsonSchema: true,
        temperature: 0.5,
      },
      {
        companyId: ctx.companyId,
        userId: ctx.userId,
        source: "WEB",
        feature: "school_communication",
        actionId: "SCHOOL_COMMUNICATION_DRAFT",
        schoolRole: ctx.role,
        safetyProfile: ctx.safetyProfile,
      },
    );

    const drafted = (res.json as any) || {};
    const title = drafted.title || `Official School Notice: ${input.topic}`;
    const content =
      input.customMessage ||
      drafted.inAppMessage ||
      `Dear School Community, please take note of the following announcement regarding ${input.topic}.`;

    const publishStatus = input.autoApproveAndSend ? "PUBLISHED" : "PENDING";
    const authorId = await this.resolveActorUserId(ctx);

    const announcementAudienceMap: Record<string, any> = {
      ALL_PARENTS: "PARENT",
      GRADE_PARENTS: "PARENT",
      CLASS_PARENTS: "PARENT",
      ARREARS_PARENTS: "PARENT",
      ALL_TEACHERS: "EDUCATOR",
      ALL_STAFF: "STAFF",
      ALL_STUDENTS: "STUDENT",
    };

    const announcement = await prisma.announcement.create({
      data: {
        companyId: ctx.companyId,
        authorId,
        title,
        content,
        summary: content.slice(0, 140),
        audience: announcementAudienceMap[input.audienceType] || "ALL",
        status: publishStatus as any,
        publishedAt: new Date(),
      },
    });

    const requiresApproval = !input.autoApproveAndSend;
    const { taskId, approvalId } = await this.recordTaskAndApproval({
      ctx,
      taskType: "SCHOOL_COMMUNICATION_DRAFT",
      title: `Notification: ${title} (${audience.recipientCount} recipients)`,
      input,
      output: {
        announcementId: announcement.id,
        publishStatus,
        channels: input.channels || ["IN_APP", "WHATSAPP"],
        audienceType: input.audienceType,
        recipientCount: audience.recipientCount,
        recipientsPreview: audience.recipientsPreview,
        draftedMessages: {
          title,
          inAppMessage: content,
          whatsappMessage: drafted.whatsappMessage || content,
          smsMessage: drafted.smsMessage || content.slice(0, 160),
          emailSubject: drafted.emailSubject || title,
        },
      },
      requiresApproval,
      actionType: "DISPATCH_SCHOOL_COMMUNICATION",
      approvalDescription: `Approve sending "${title}" to ${audience.recipientCount} recipient(s) via ${(input.channels || ["IN_APP", "WHATSAPP"]).join(", ")}.`,
    });

    return {
      taskId,
      approvalId,
      requiresApproval,
      announcementId: announcement.id,
      publishStatus,
      recipientCount: audience.recipientCount,
      recipientsPreview: audience.recipientsPreview,
      draftedMessages: {
        title,
        inAppMessage: content,
        whatsappMessage: drafted.whatsappMessage || content,
        smsMessage: drafted.smsMessage || content.slice(0, 160),
        emailSubject: drafted.emailSubject || title,
      },
    };
  }

  public static async approveAndDispatchCommunication(
    ctx: SchoolActorContext,
    announcementId: string,
  ) {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "FINANCE", "TEACHER"], "approve and dispatch school notifications");

    const announcement = await prisma.announcement.findFirst({
      where: { id: announcementId, companyId: ctx.companyId },
    });
    if (!announcement) {
      throw new AIPlatformError("ANNOUNCEMENT_NOT_FOUND", "Announcement draft not found.", 404);
    }

    const updated = await prisma.announcement.update({
      where: { id: announcement.id },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
      },
    });

    return {
      announcementId: updated.id,
      title: updated.title,
      publishStatus: updated.status,
      publishedAt: updated.publishedAt,
      targetAudience: updated.audience,
    };
  }

  // ==========================================================================
  // 8. ADMINISTRATOR SCHOOL OPERATIONS BRIEF & EXECUTIVE REPORT
  // ==========================================================================
  public static async getSchoolOperationsBrief(ctx: SchoolActorContext) {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "FINANCE"], "view school-wide operations brief");

    const [
      studentCount,
      educatorCount,
      courseCount,
      examCount,
      pendingApprovalsCount,
      attendanceRecords,
      grades,
      feeSummary,
    ] = await Promise.all([
      prisma.student.count({ where: { companyId: ctx.companyId } }),
      prisma.educator.count({ where: { companyId: ctx.companyId } }),
      prisma.course.count({ where: { companyId: ctx.companyId } }),
      prisma.exam.count({ where: { companyId: ctx.companyId } }),
      prisma.aIAgentApproval.count({ where: { companyId: ctx.companyId, status: "PENDING" } }),
      prisma.attendanceRecord.findMany({
        where: { companyId: ctx.companyId },
        take: 250,
        orderBy: { date: "desc" },
      }),
      prisma.grade.findMany({
        where: { companyId: ctx.companyId },
        include: { course: { select: { title: true } } },
        take: 250,
      }),
      this.generateFeeCollectionReport(ctx),
    ]);

    const presentCount = attendanceRecords.filter(
      (a) => a.status === "PRESENT" || a.status === "TARDY",
    ).length;
    const attendanceRate =
      attendanceRecords.length > 0
        ? Math.round((presentCount / attendanceRecords.length) * 1000) / 10
        : 100;

    const avgAcademicScore =
      grades.length > 0
        ? Math.round(
            (grades.reduce((acc, g) => acc + g.score, 0) / grades.length) * 10,
          ) / 10
        : 0;

    return {
      schoolName: ctx.companyName,
      metrics: {
        studentCount,
        educatorCount,
        courseCount,
        examCount,
        pendingApprovalsCount,
        attendanceRatePercentage: attendanceRate,
        averageAcademicScorePercentage: avgAcademicScore,
        feeCollectionRatePercentage: feeSummary.collectionRatePercentage,
        totalFeeBilled: feeSummary.totalBilled,
        totalFeeCollected: feeSummary.totalCollected,
        totalFeeArrears: feeSummary.totalArrears,
      },
      feeSummary,
      operationalRecommendations: [
        ...(feeSummary.totalArrears > 0
          ? [
              `Stage fee reminder invoices for ${feeSummary.statusBreakdown.partialCount + feeSummary.statusBreakdown.unpaidCount} student(s) with KES ${feeSummary.totalArrears.toLocaleString()} in outstanding balances.`,
            ]
          : []),
        ...(pendingApprovalsCount > 0
          ? [`Review ${pendingApprovalsCount} pending AI task approval(s) in the Approvals Queue.`]
          : []),
        ...(attendanceRate < 92
          ? [`Follow up on class attendance (${attendanceRate}% recorded rate).`]
          : ["Attendance is healthy across recorded classes."]),
      ],
    };
  }

  // ==========================================================================
  // 9. UNIFIED APPROVAL EXECUTION ENGINE
  // ==========================================================================
  public static async approvePendingAction(
    ctx: SchoolActorContext,
    approvalId: string,
    decision: "APPROVED" | "REJECTED" = "APPROVED",
    reviewNotes?: string,
  ) {
    assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER", "FINANCE"], "review and approve AI tasks");

    const approval = await prisma.aIAgentApproval.findFirst({
      where: { id: approvalId, companyId: ctx.companyId },
    });

    if (!approval) {
      throw new AIPlatformError("APPROVAL_NOT_FOUND", "Approval request not found.", 404);
    }

    const payload = (approval.proposedAction as any) || {};
    let executionResult: any = null;

    if (decision === "APPROVED") {
      if (approval.actionType === "PUBLISH_SCHOOL_EXAM" && payload.examId) {
        executionResult = await this.approveAndPublishExam(ctx, payload.examId);
      } else if (approval.actionType === "APPROVE_LESSON_PLAN" && payload.savedLessonId) {
        assertSchoolRole(ctx, ["SCHOOL_ADMIN"], "approve and publish lesson plans");
        executionResult = await prisma.lesson.update({
          where: { id: payload.savedLessonId },
          data: { isPublished: true },
        });
      } else if (approval.actionType === "APPROVE_SCHEME_OF_WORK") {
        assertSchoolRole(ctx, ["SCHOOL_ADMIN"], "approve schemes of work");
        executionResult = { approved: true, title: payload.title || "Scheme of Work" };
      } else if (approval.actionType === "PUBLISH_SCHOOL_ASSIGNMENT" && payload.assignmentId) {
        executionResult = await this.approveAndPublishAssignment(ctx, payload.assignmentId);
      } else if (
        approval.actionType === "DISPATCH_SCHOOL_COMMUNICATION" &&
        payload.announcementId
      ) {
        executionResult = await this.approveAndDispatchCommunication(ctx, payload.announcementId);
      } else if (approval.actionType === "APPROVE_BULK_FEE_INVOICES") {
        assertSchoolRole(ctx, ["SCHOOL_ADMIN", "FINANCE"], "approve bulk fee invoices");
        const stagedInvoices: any[] = payload.stagedInvoices || [];
        let linksCreated = 0;
        let skippedDuplicates = 0;
        for (const inv of stagedInvoices) {
          if (inv.studentId && inv.feeRecordId) {
            const existingLink = await prisma.schoolFeePaymentLink.findFirst({
              where: {
                companyId: ctx.companyId,
                studentFeeRecordId: inv.feeRecordId,
                term: inv.termName || "Term 1",
                academicYear: inv.academicYear || String(new Date().getFullYear()),
                expiresAt: { gt: new Date() },
              },
              select: { id: true },
            });
            if (existingLink) {
              skippedDuplicates++;
              continue;
            }
            const code = `fee_${crypto.randomBytes(12).toString("hex")}`;
            await prisma.schoolFeePaymentLink
              .create({
                data: {
                  code,
                  companyId: ctx.companyId,
                  studentId: inv.studentId,
                  studentFeeRecordId: inv.feeRecordId,
                  academicYear: inv.academicYear || String(new Date().getFullYear()),
                  term: inv.termName || "Term 1",
                  title: `School Fee Invoice (${inv.termName || "Term 1"})`,
                  amountDue: Number(inv.outstandingBalance || 0),
                  currency: "KES",
                  expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                },
              })
              .catch(() => null);
            linksCreated++;
          }
        }
        executionResult = { approvedInvoices: stagedInvoices.length, linksCreated, skippedDuplicates };
      }
    }

    const reviewerObjectId =
      ctx.userId && /^[0-9a-fA-F]{24}$/.test(ctx.userId) ? ctx.userId : undefined;

    const updatedApproval = await prisma.aIAgentApproval.update({
      where: { id: approval.id },
      data: {
        status: decision === "APPROVED" ? "APPROVED" : "REJECTED",
        reviewedBy: reviewerObjectId,
        rejectionReason: decision === "REJECTED" ? reviewNotes || "Rejected by reviewer" : undefined,
        reviewedAt: new Date(),
      },
    });

    if (approval.taskId) {
      await prisma.aIAgentTask
        .update({
          where: { id: approval.taskId },
          data: {
            status: decision === "APPROVED" ? "COMPLETED" : "CANCELLED",
            approvedBy: reviewerObjectId,
            approvedAt: decision === "APPROVED" ? new Date() : undefined,
            completedAt: new Date(),
          },
        })
        .catch(() => null);
    }

    return {
      approval: updatedApproval,
      executionResult,
    };
  }

  // ==========================================================================
  // 10. NATURAL-LANGUAGE INSTRUCTION DISPATCHER
  // ==========================================================================
  public static async executeNaturalLanguageCommand(
    ctx: SchoolActorContext,
    instruction: string,
    options: {
      courseId?: string;
      academicLevelId?: string;
      classroomId?: string;
      termId?: string;
      examId?: string;
    } = {},
  ) {
    const clean = instruction.trim();
    const lower = clean.toLowerCase();

    const gradeMatch = clean.match(/Grade\s*\d+|PP[12]|Form\s*\d+|Class\s*\d+/i);
    const gradeLevel = gradeMatch ? gradeMatch[0] : "Grade 5";

    const subjectKeywords = [
      "Mathematics",
      "Math",
      "Science",
      "English",
      "Kiswahili",
      "Social Studies",
      "Biology",
      "Physics",
      "Chemistry",
      "Computer Science",
      "History",
      "Geography",
      "Agriculture",
      "Creative Arts",
    ];
    const matchedSubject =
      subjectKeywords.find((s) => lower.includes(s.toLowerCase())) || "Science";

    const topicMatch =
      clean.match(/(?:covering|on|about|for topic)\s+([a-zA-Z0-9\s,&-]+?)(?:\.|$)/i) ||
      clean.match(/in\s+([a-zA-Z0-9\s]+?)\s+assessment/i);
    const topic = topicMatch ? topicMatch[1].trim() : "Photosynthesis & Core Concepts";

    // 1. Lesson Plan Instruction
    if (lower.includes("lesson plan")) {
      const result = await this.createAndSaveLessonPlan(ctx, {
        courseId: options.courseId,
        subject: matchedSubject === "Math" ? "Mathematics" : matchedSubject,
        gradeLevel,
        topic,
        saveToCourse: true,
      });
      return {
        intent: "CREATE_LESSON_PLAN",
        reply: `I have prepared and saved a curriculum-aligned **Lesson Plan** for **${gradeLevel} ${result.lessonPlan.subject}** covering **${topic}**. You can review, edit, or export it as an official PDF below.`,
        result,
      };
    }

    // 2. Scheme of Work Instruction
    if (lower.includes("scheme of work") || lower.includes("term plan")) {
      const result = await this.generateSchemeOfWork(ctx, {
        courseId: options.courseId,
        subject: matchedSubject === "Math" ? "Mathematics" : matchedSubject,
        gradeLevel,
        term: "Term 1",
        weeksCount: 8,
      });
      return {
        intent: "CREATE_SCHEME_OF_WORK",
        reply: `I have generated the **Termly Scheme of Work** for **${gradeLevel} ${matchedSubject}**. You can inspect the weekly strand matrix or export the landscape PDF.`,
        result,
      };
    }

    // 3. Playgroup & Early Learning Activity Pack Instruction (Teacher / Headteacher)
    if (
      lower.includes("playgroup") ||
      lower.includes("nursery") ||
      lower.includes("pp1") ||
      lower.includes("pp2") ||
      lower.includes("story time") ||
      lower.includes("sing-along") ||
      lower.includes("sing along") ||
      lower.includes("puzzle play") ||
      lower.includes("make friends") ||
      (lower.includes("activity") &&
        (lower.includes("play") ||
          lower.includes("drawing") ||
          lower.includes("story") ||
          lower.includes("song")))
    ) {
      const requestedCat = lower.includes("story")
        ? "story-time"
        : lower.includes("sing") || lower.includes("song") || lower.includes("rhyme")
          ? "sing-along"
          : lower.includes("puzzle") || lower.includes("match")
            ? "puzzle-play"
            : lower.includes("draw") || lower.includes("trace") || lower.includes("color")
              ? "drawing"
              : lower.includes("friend") || lower.includes("share") || lower.includes("kind")
                ? "make-friends"
                : "weekly-pack";

      const result = await this.createPlaygroupActivitySuite(ctx, {
        theme: topic,
        activityCategory: requestedCat,
        ageGroup: lower.includes("pp2")
          ? "PRE_PRIMARY_2"
          : lower.includes("pp1")
            ? "PRE_PRIMARY_1"
            : "EARLY_YEARS",
        classroomId: options.classroomId,
        saveToDatabase: true,
        assignToTarget: true,
      });

      return {
        intent: "CREATE_PLAYGROUP_ACTIVITY",
        reply: `I have generated and published **${result.savedActivitiesCount} Playgroup / Early Learning Activity module(s)** on **${topic}** (including the **Teacher & Headteacher Circle-Time Facilitation Guide**) directly to the Pupil Play Hub!`,
        result,
      };
    }

    // 3B. Interactive Concept / Play Hub Activity Instruction
    if (
      lower.includes("interactive concept") ||
      lower.includes("play hub") ||
      lower.includes("early learning") ||
      lower.includes("flashcard")
    ) {
      const result = await this.createInteractiveConceptPackage(ctx, {
        subject: matchedSubject === "Math" ? "Mathematics" : matchedSubject,
        gradeLevel,
        topic,
        academicLevelId: options.academicLevelId,
        classroomId: options.classroomId,
        publishToPlayHub: true,
      });
      return {
        intent: "CREATE_INTERACTIVE_CONCEPT",
        reply: `I have created and published the **Interactive Concept Explorer** for **${topic}** (${gradeLevel} ${matchedSubject}) to the Pupil Play Hub!`,
        result,
      };
    }

    // 4. Remedial Assignment for Weak / Low-Performing Students
    if (
      (lower.includes("assignment") || lower.includes("worksheet") || lower.includes("remedial")) &&
      (lower.includes("poorly") ||
        lower.includes("weak") ||
        lower.includes("below") ||
        lower.includes("struggling") ||
        lower.includes("remedial"))
    ) {
      const result = await this.generateRemedialAssignmentForWeakStudents(ctx, {
        courseId: options.courseId,
        examId: options.examId,
        subject: matchedSubject === "Math" ? "Mathematics" : matchedSubject,
        topic,
        gradeLevel,
        thresholdPercentage: 50,
      });
      return {
        intent: "CREATE_REMEDIAL_ASSIGNMENT",
        reply: `I analyzed student performance records, identified **${result.targetedStudentsCount} student(s)** scoring below 50%, and staged a targeted **Remedial Assignment** on **${topic}** in Draft mode for your approval.`,
        result,
      };
    }

    // 5. Examination / Assessment Paper Generation
    if (
      lower.includes("examination") ||
      lower.includes("exam") ||
      lower.includes("assessment paper") ||
      lower.includes("marking scheme") ||
      lower.includes("cat")
    ) {
      const result = await this.createDraftExamWithQuestions(ctx, {
        courseId: options.courseId,
        academicLevelId: options.academicLevelId,
        termId: options.termId,
        subject: matchedSubject === "Math" ? "Mathematics" : matchedSubject,
        gradeLevel,
        topic,
        durationMinutes: 60,
        totalMarks: 30,
      });
      return {
        intent: "CREATE_EXAMINATION",
        reply:
          `I have prepared a draft **${gradeLevel} ${matchedSubject} Examination Paper** and **Confidential Marking Scheme** (${result.assessment.totalMarks} Marks). It is safely held in **Pending Approval** (` +
          `isPublished: false) until you review and approve it.`,
        result,
      };
    }

    // 6. Standard Assignment / Quiz Generation
    if (lower.includes("assignment") || lower.includes("quiz") || lower.includes("homework")) {
      const result = await this.createAndSaveAssignment(ctx, {
        courseId: options.courseId,
        subject: matchedSubject === "Math" ? "Mathematics" : matchedSubject,
        gradeLevel,
        topic,
        questionCount: 5,
      });
      return {
        intent: "CREATE_ASSIGNMENT",
        reply: `I have prepared a draft **Assignment** on **${topic}** (${gradeLevel} ${matchedSubject}) and queued it for your review before publishing to students.`,
        result,
      };
    }

    // 7. Finance: Invoices for Students with Outstanding Fees / Arrears
    if (
      lower.includes("invoice") ||
      lower.includes("outstanding fee") ||
      lower.includes("arrears") ||
      lower.includes("fee balance")
    ) {
      const result = await this.stageFeeInvoicesForArrears(ctx, {
        termId: options.termId,
        academicLevelId: options.academicLevelId,
        classroomId: options.classroomId,
      });
      return {
        intent: "STAGE_FEE_INVOICES",
        reply: `I queried the school fee ledger and identified **${result.studentsCount} student(s)** with outstanding balances totaling **KES ${result.totalOutstandingBalance.toLocaleString()}**. A draft invoice batch has been staged for Finance/Admin approval.`,
        result,
      };
    }

    // 8. Notifications / Announcements to Parents or Staff
    if (
      lower.includes("notification") ||
      lower.includes("announcement") ||
      lower.includes("inform") ||
      lower.includes("circular") ||
      lower.includes("remind parents")
    ) {
      const audienceType =
        lower.includes("arrears") || lower.includes("outstanding")
          ? "ARREARS_PARENTS"
          : lower.includes("teacher")
            ? "ALL_TEACHERS"
            : lower.includes("staff")
              ? "ALL_STAFF"
              : "ALL_PARENTS";

      const result = await this.stageCommunicationDraft(ctx, {
        topic: clean.replace(
          /^(prepare|send|draft|create)\s+(a\s+)?(notification|announcement|circular)\s+(informing|to)?\s*/i,
          "",
        ),
        audienceType,
        academicLevelId: options.academicLevelId,
        classroomId: options.classroomId,
      });
      return {
        intent: "STAGE_COMMUNICATION",
        reply: `I have drafted the notification for **${result.recipientCount} recipient(s)** (${audienceType}) and placed it in **Pending Approval** so you can verify the recipient list and message before dispatch.`,
        result,
      };
    }

    // 9. Default: Role-specific Briefing (Teacher Daily Copilot or Admin Operations Brief)
    if (ctx.role === "TEACHER") {
      const result = await this.getTeacherDailyBriefing(ctx);
      return {
        intent: "TEACHER_DAILY_BRIEFING",
        reply: `Here is your **Teacher's Daily Copilot Briefing** for ${result.dayOfWeek}: You have **${result.summaryMetrics.assignedCoursesCount} assigned course(s)**, **${result.summaryMetrics.ungradedSubmissionsCount} ungraded submission(s)**, and **${result.summaryMetrics.studentsNeedingSupportCount} student(s)** flagged for remedial support.`,
        result,
      };
    }

    const result = await this.getSchoolOperationsBrief(ctx);
    return {
      intent: "SCHOOL_OPERATIONS_BRIEF",
      reply: `Here is the live **School Operations & Executive Briefing** for **${result.schoolName}**: **${result.metrics.studentCount} students**, **${result.metrics.attendanceRatePercentage}% attendance**, **${result.metrics.averageAcademicScorePercentage}% average academic score**, and **${result.metrics.feeCollectionRatePercentage}% fee collection rate**.`,
      result,
    };
  }
}
