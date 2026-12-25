/**
 * lib/school/cbcEngine.ts
 *
 * Official Kenyan Competency-Based Curriculum (CBC / CBE) Assessment Engine.
 * Formulated under Kenya Institute of Curriculum Development (KICD) & KNEC frameworks.
 *
 * Provides:
 * 1. 4-Level Performance Scale (EE, ME, AE, BE) with descriptors and rubric scoring.
 * 2. KICD Standard Learning Areas Matrix (Pre-Primary, Lower Primary, Upper Primary, Junior Secondary).
 * 3. 7 Core Competencies & 8 Core National Values tracking.
 * 4. CBC-Compliant Termly & Annual Report Card generator.
 */

import prisma from "@/server/db/prismadb";
import { isUnset } from "@/lib/isUnset";
import { RELEASED_GRADES } from "@/lib/school/portalAccess";
import { computeWeightedSubjectAverage, getEffectiveGradingPolicy } from "@/lib/school/assessmentPolicyService";
import { CBC_REMARK_TEMPLATES, type CbcRatingCode } from "./cbcConstants";

export type { CbcRatingCode };
export { CBC_REMARK_TEMPLATES };

export interface CbcRating {
  level: number;
  code: CbcRatingCode;
  descriptor: string;
  summary: string;
  color: string;
  minScore: number;
  maxScore: number;
}

export const CBC_PERFORMANCE_LEVELS: Record<CbcRatingCode, CbcRating> = {
  EE: {
    level: 4,
    code: "EE",
    descriptor: "Exceeding Expectation",
    summary: "Demonstrates exemplary competence, consistently and independently applying knowledge, skills, and values.",
    color: "#10b981", // Emerald
    minScore: 80,
    maxScore: 100,
  },
  ME: {
    level: 3,
    code: "ME",
    descriptor: "Meeting Expectation",
    summary: "Demonstrates competence as expected. Successfully accomplishes learning area tasks.",
    color: "#3b82f6", // Blue
    minScore: 65,
    maxScore: 79,
  },
  AE: {
    level: 2,
    code: "AE",
    descriptor: "Approaching Expectation",
    summary: "Demonstrates competence with occasional teacher guidance and support.",
    color: "#f59e0b", // Amber
    minScore: 50,
    maxScore: 64,
  },
  BE: {
    level: 1,
    code: "BE",
    descriptor: "Below Expectation",
    summary: "Demonstrates competence with frequent and intensive teacher intervention and remedial support.",
    color: "#ef4444", // Red
    minScore: 0,
    maxScore: 49,
  },
};

/**
 * Maps a numeric score (0-100) to the official KICD 4-level competency rating.
 */
export function scoreToCbcRating(score: number): CbcRating {
  if (score >= 80) return CBC_PERFORMANCE_LEVELS.EE;
  if (score >= 65) return CBC_PERFORMANCE_LEVELS.ME;
  if (score >= 50) return CBC_PERFORMANCE_LEVELS.AE;
  return CBC_PERFORMANCE_LEVELS.BE;
}

/**
 * 7 Core Competencies of Kenyan CBC
 */
export const CBC_CORE_COMPETENCIES = [
  "Communication and Collaboration",
  "Critical Thinking and Problem Solving",
  "Creativity and Imagination",
  "Citizenship",
  "Digital Literacy",
  "Learning to Learn",
  "Self-Efficacy",
];

/**
 * 8 Core Values under CBC
 */
export const CBC_CORE_VALUES = [
  "Love",
  "Responsibility",
  "Respect",
  "Unity",
  "Peace",
  "Patriotism",
  "Social Justice",
  "Integrity",
];

export interface KicdLearningArea {
  name: string;
  code: string;
  category: "Core" | "Optional" | "Activity";
  compulsory: boolean;
}

/**
 * Authoritative KICD Learning Area Matrix by Level
 */
export function getKicdLearningAreas(gradeLevel: string): KicdLearningArea[] {
  const normalized = gradeLevel.toLowerCase().trim();

  // Pre-Primary (PP1, PP2)
  if (normalized.includes("pp") || normalized.includes("pre-primary") || normalized.includes("nursery")) {
    return [
      { name: "Language Activities", code: "LANG", category: "Activity", compulsory: true },
      { name: "Mathematical Activities", code: "MATH", category: "Activity", compulsory: true },
      { name: "Environmental Activities", code: "ENV", category: "Activity", compulsory: true },
      { name: "Psychomotor and Creative Activities", code: "CREAT", category: "Activity", compulsory: true },
      { name: "Religious Education Activities", code: "RE", category: "Activity", compulsory: true },
    ];
  }

  // Lower Primary (Grades 1 - 3)
  if (
    normalized.includes("grade 1") ||
    normalized.includes("grade 2") ||
    normalized.includes("grade 3") ||
    normalized.includes("lower primary")
  ) {
    return [
      { name: "Indigenous Language Activities", code: "INDIG", category: "Core", compulsory: true },
      { name: "Kiswahili Language / Kenya Sign Language", code: "KISW", category: "Core", compulsory: true },
      { name: "English Language Activities", code: "ENG", category: "Core", compulsory: true },
      { name: "Mathematical Activities", code: "MATH", category: "Core", compulsory: true },
      { name: "Environmental Activities", code: "ENV", category: "Core", compulsory: true },
      { name: "Hygiene and Nutrition Activities", code: "HYGN", category: "Core", compulsory: true },
      { name: "Creative Arts and Sports", code: "ARTS", category: "Core", compulsory: true },
      { name: "Religious Education (CRE / IRE / HRE)", code: "CRE", category: "Core", compulsory: true },
    ];
  }

  // Junior Secondary (Grades 7 - 9)
  if (
    normalized.includes("grade 7") ||
    normalized.includes("grade 8") ||
    normalized.includes("grade 9") ||
    normalized.includes("jss") ||
    normalized.includes("junior")
  ) {
    return [
      { name: "English", code: "ENG", category: "Core", compulsory: true },
      { name: "Kiswahili / Kenya Sign Language", code: "KISW", category: "Core", compulsory: true },
      { name: "Mathematics", code: "MATH", category: "Core", compulsory: true },
      { name: "Integrated Science", code: "SCI", category: "Core", compulsory: true },
      { name: "Health Education", code: "HLTH", category: "Core", compulsory: true },
      { name: "Agriculture", code: "AGRI", category: "Core", compulsory: true },
      { name: "Social Studies", code: "SOC", category: "Core", compulsory: true },
      { name: "Religious Education", code: "RE", category: "Core", compulsory: true },
      { name: "Pre-Technical and Pre-Career Studies", code: "PTECH", category: "Core", compulsory: true },
      { name: "Creative Arts and Sports", code: "ARTS", category: "Core", compulsory: true },
    ];
  }

  // Default: Upper Primary (Grades 4 - 6)
  return [
    { name: "English Language", code: "ENG", category: "Core", compulsory: true },
    { name: "Kiswahili / Kenya Sign Language", code: "KISW", category: "Core", compulsory: true },
    { name: "Mathematics", code: "MATH", category: "Core", compulsory: true },
    { name: "Science and Technology", code: "SCI", category: "Core", compulsory: true },
    { name: "Agriculture and Nutrition", code: "AGRI", category: "Core", compulsory: true },
    { name: "Social Studies", code: "SOC", category: "Core", compulsory: true },
    { name: "Religious Education", code: "RE", category: "Core", compulsory: true },
    { name: "Creative Arts and Sports", code: "ARTS", category: "Core", compulsory: true },
  ];
}

export interface CbcReportCardData {
  school: {
    id: string;
    name: string;
    logoUrl?: string | null;
    contactPhone?: string | null;
    contactEmail?: string | null;
    logo?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
  };
  student: {
    id: string;
    name: string;
    firstName: string;
    lastName: string;
    admissionNumber: string;
    currentClass: string;
    academicLevel?: string | null;
    nemisArray?: string | null;
  };
  termInfo: {
    term: string;
    academicYear: string;
    closingDate?: string | null;
    nextTermOpeningDate?: string | null;
  };
  attendanceSummary: {
    totalDaysHeld: number;
    daysAttended: number;
    daysLate: number;
    daysAbsent: number;
    /** Null when the register has no entries for the term. */
    attendanceRate: number | null;
  };
  learningAreaResults: Array<{
    code: string;
    name: string;
    score: number | null;
    isRecorded: boolean;
    rating: CbcRating | null;
    teacherComment?: string | null;
    strandsEvaluated?: string[];
  }>;
  /** Null until a subject has a mark. */
  overallRating: CbcRating | null;
  hasRecordedGrades: boolean;
  payLinkUrl?: string | null;
  coreValuesAssessment: Array<{
    value: string;
    demonstrated: boolean;
    remarks: string;
  }>;
  generalRemarks: {
    classTeacher: string;
    headTeacher: string;
  };
  feeClearanceStatus: {
    isCleared: boolean;
    balance: number;
    statusText: string;
  };
  summary: {
    overallRating: CbcRating | null;
    overallScore: number | null;
    exceedingCount: number;
    meetingCount: number;
    approachingCount: number;
    belowCount: number;
  };
  generatedAt: Date;
}

/** The term a report is for: the one named, else the school's current one. */
async function resolveReportTerm(companyId: string, options: { termId?: string; academicYear?: string; termName?: string }) {
  const include = { academicYear: { select: { name: true } } };
  if (options.termId) return prisma.term.findFirst({ where: { id: options.termId, companyId }, include });
  if (options.termName) {
    const named = await prisma.term.findMany({ where: { companyId, name: { equals: options.termName, mode: "insensitive" } }, include, orderBy: { startDate: "desc" } });
    return options.academicYear ? named.find((t) => t.academicYear?.name === options.academicYear) || null : named[0] || null;
  }
  return (
    (await prisma.term.findFirst({ where: { companyId, isActive: true }, include, orderBy: { startDate: "desc" } })) ||
    prisma.term.findFirst({ where: { companyId }, include, orderBy: { startDate: "desc" } })
  );
}

/**
 * A pupil's report card for one term, from the marks and register on record.
 * An area without a mark has no score and no rating, and is left out of the average.
 */
export async function generateCbcReportCard(
  studentId: string,
  options: {
    companyId: string;
    termId?: string;
    academicYear?: string;
    termName?: string;
    /** For pupils and parents: only marks the school has released. */
    releasedOnly?: boolean;
  },
): Promise<CbcReportCardData> {
  const { companyId } = options;

  // 1. Fetch Student & School
  const [student, company, term, policy] = await Promise.all([
    prisma.student.findFirstOrThrow({ where: { id: studentId, companyId } }),
    prisma.company.findUniqueOrThrow({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        logoUrl: true,
        contactPhone: true,
        contactEmail: true,
        address: true,
      },
    }),
    resolveReportTerm(companyId, options),
    getEffectiveGradingPolicy(companyId),
  ]);
  const termName = term?.name || options.termName || "Current term";
  const academicYear = term?.academicYear?.name || options.academicYear || String(new Date().getFullYear());
  const termDates = term ? { gte: term.startDate, lte: new Date(Math.max(term.endDate.getTime(), term.startDate.getTime()) + 24 * 60 * 60 * 1000 - 1) } : undefined;

  // 2. Marks of this term. Marks saved without a term belong to the one they were entered in.
  const grades = await prisma.grade.findMany({
    where: {
      studentId,
      companyId,
      AND: [
        ...(term ? [{ OR: [{ termId: term.id }, { AND: [isUnset("termId"), { createdAt: termDates }] }] }] : []),
        ...(options.releasedOnly ? [RELEASED_GRADES] : []),
      ] as any[],
    },
    include: {
      course: true,
    },
    orderBy: { createdAt: "desc" },
  });

  // 3. Attendance. The pupil was matched to the school above; older register entries carry no school of their own.
  const attendance = await prisma.attendanceRecord.findMany({
    where: { studentId, ...(termDates ? { date: termDates } : {}) },
    select: { status: true },
  });

  const totalDaysHeld = attendance.length;
  const daysLate = attendance.filter((a) => a.status === "TARDY").length;
  const daysAttended = attendance.filter((a) => a.status === "PRESENT").length + daysLate;
  const daysAbsent = attendance.filter((a) => a.status === "ABSENT").length;
  const attendanceRate = totalDaysHeld > 0 ? Math.round((daysAttended / totalDaysHeld) * 100) : null;

  // 4. Fetch Fee Record for Clearance Status
  const feeRecord = await prisma.studentFeeRecord.findFirst({
    where: { studentId, academicYear, term: termName },
  });

  let feeClearance = {
    isCleared: true,
    balance: 0,
    statusText: "No fees billed for this term",
  };

  if (feeRecord) {
    const appliedItems = (feeRecord.appliedFeeItems as any[]) || [];
    const totalDue = appliedItems.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0,
    );
    const balance = Math.max(0, totalDue - (feeRecord.amountPaid || 0));
    feeClearance = {
      isCleared: balance <= 0,
      balance,
      statusText: balance <= 0 ? "Fees Cleared in Full" : `Outstanding Balance: KES ${balance.toLocaleString()}`,
    };
  }

  // Resolve or generate direct pay link if balance exists
  let payLinkUrl: string | null = null;
  try {
    const activePayLink = await prisma.schoolFeePaymentLink.findFirst({
      where: { studentId, companyId, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
    });

    const appBaseUrl =
      process.env.NEXTAUTH_URL ||
      process.env.APP_URL ||
      "https://salesmanpro.store";

    if (activePayLink) {
      payLinkUrl = `${appBaseUrl}/pay/fee/${activePayLink.code}`;
    } else if (feeClearance.balance > 0 && feeRecord) {
      const crypto = await import("crypto");
      const code = crypto.randomBytes(4).toString("hex").toUpperCase();
      const createdLink = await prisma.schoolFeePaymentLink.create({
        data: {
          code,
          companyId,
          studentId,
          studentFeeRecordId: feeRecord.id,
          academicYear,
          term: termName,
          amountDue: feeClearance.balance,
          allowPartial: true,
          minimumAmount: 100,
          currency: "KES",
          status: "ACTIVE",
          title: `School Fees - ${student.firstName} ${student.lastName} (${termName} ${academicYear})`,
        },
      });
      payLinkUrl = `${appBaseUrl}/pay/fee/${createdLink.code}`;
    }
  } catch (payLinkErr) {
    console.warn("Pay link resolution notice:", payLinkErr);
  }

  // 5. Structure Learning Area Results using KICD Matrix
  const byCourse = new Map<string, { title: string; code: string; items: typeof grades }>();
  for (const g of grades) {
    const entry = byCourse.get(g.courseId) || { title: g.course?.title?.trim() || "", code: g.course?.code?.toUpperCase() || "", items: [] as typeof grades };
    entry.items.push(g);
    byCourse.set(g.courseId, entry);
  }
  const unplaced = new Map(byCourse);

  const areaResult = (code: string, name: string, items: typeof grades) => {
    const { finalPercent } = computeWeightedSubjectAverage(items, policy);
    const score = finalPercent === null ? null : Math.round(finalPercent);
    const rating = score === null ? null : scoreToCbcRating(score);
    return {
      code,
      name,
      score,
      isRecorded: score !== null,
      rating,
      teacherComment: items.find((g) => g.comments)?.comments || (rating ? rating.summary : "Not assessed this term."),
      strandsEvaluated: [
        "Knowledge & Understanding",
        "Application of Core Concepts",
        "Values & Positive Attitude",
      ],
    };
  };

  const standardAreas = getKicdLearningAreas(student.currentClass || "Grade 4").map((area) => {
    const wanted = area.name.toLowerCase();
    const items: typeof grades = [];
    for (const [courseId, entry] of Array.from(unplaced)) {
      const title = entry.title.toLowerCase();
      if (entry.code === area.code || (title && (title.includes(wanted) || wanted.includes(title)))) {
        items.push(...entry.items);
        unplaced.delete(courseId);
      }
    }
    return areaResult(area.code, area.name, items);
  });
  // Subjects the school teaches outside the standard list still belong on the report.
  const learningAreaResults = [
    ...standardAreas,
    ...Array.from(unplaced.values()).map((entry) => areaResult(entry.code || "SUBJECT", entry.title || "Subject", entry.items)),
  ];

  // Calculate Overall Grade
  const recordedAreas = learningAreaResults.filter((r) => r.score !== null);
  const hasRecordedGrades = recordedAreas.length > 0;
  const averageScore = hasRecordedGrades
    ? Math.round(recordedAreas.reduce((acc, curr) => acc + (curr.score as number), 0) / recordedAreas.length)
    : null;
  const overallRating = averageScore === null ? null : scoreToCbcRating(averageScore);
  const countRated = (code: CbcRatingCode) => recordedAreas.filter((r) => r.rating?.code === code).length;

  const summary = {
    overallRating,
    overallScore: averageScore,
    exceedingCount: countRated("EE"),
    meetingCount: countRated("ME"),
    approachingCount: countRated("AE"),
    belowCount: countRated("BE"),
  };

  // 6. Core Values Assessment
  const coreValuesAssessment = CBC_CORE_VALUES.map((val) => ({
    value: val,
    demonstrated: true,
    remarks: "Consistently exhibits positive conduct and mutual respect.",
  }));

  // 7. Teacher Remarks
  const teacherRemark = !overallRating
    ? "Not yet assessed this term."
    : overallRating.code === "EE"
      ? "An exceptionally dedicated and disciplined learner who consistently exceeds curriculum expectations."
      : overallRating.code === "ME"
        ? "A focused and hardworking learner who meets expected learning area competencies."
        : overallRating.code === "AE"
          ? "Shows steady potential and effort; encouraged to put in more revision in numeracy and literacy."
          : "Requires regular parental follow-up and structured remedial work to build foundational skills.";

  const headTeacherRemark = !overallRating
    ? "Not yet assessed this term."
    : overallRating.code === "EE" || overallRating.code === "ME"
      ? "Commendable academic and personal performance."
      : "Steady progress noted. Regular attendance and extra support will foster growth.";

  return {
    school: {
      id: company.id,
      name: company.name,
      logoUrl: company.logoUrl || null,
      contactPhone: company.contactPhone || null,
      contactEmail: company.contactEmail || null,
      logo: company.logoUrl || null,
      phone: company.contactPhone || null,
      email: company.contactEmail || null,
      address: company.address || "Kenya",
    },
    student: {
      id: student.id,
      name: `${student.firstName} ${student.lastName}`.trim(),
      firstName: student.firstName,
      lastName: student.lastName,
      admissionNumber: student.admissionNumber,
      currentClass: student.currentClass || "Grade 4",
      academicLevel: student.academicLevel,
    },
    termInfo: {
      term: termName,
      academicYear,
    },
    attendanceSummary: {
      totalDaysHeld,
      daysAttended,
      daysLate,
      daysAbsent,
      attendanceRate,
    },
    learningAreaResults,
    overallRating,
    summary,
    coreValuesAssessment,
    generalRemarks: {
      classTeacher: teacherRemark,
      headTeacher: headTeacherRemark,
    },
    feeClearanceStatus: feeClearance,
    hasRecordedGrades,
    payLinkUrl,
    generatedAt: new Date(),
  };
}
