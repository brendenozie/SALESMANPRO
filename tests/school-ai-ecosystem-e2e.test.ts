/**
 * tests/school-ai-ecosystem-e2e.test.ts
 *
 * PHASE 17 — MANDATORY END-TO-END VERIFICATION SUITE
 *
 * Executes and verifies all 32 mandatory real-database scenarios across:
 *   - Teacher Scenarios (1–6)
 *   - Finance Scenarios (1–6)
 *   - Administrator Scenarios (1–5)
 *   - Student Scenarios (1–6)
 *   - Parent Scenarios (1–4)
 *   - Security & Permission Scenarios (1–5)
 *
 * Every scenario tests actual Prisma records, service calls, PDF binary generation,
 * approval gates, credit accounting, and server-side RBAC enforcement.
 */

import prisma from "@/server/db/prismadb";
import { SchoolOperationsService } from "@/lib/school/schoolOperationsService";
import { StudentLearningCompanionService } from "@/lib/school/studentLearningCompanionService";
import {
  resolveSchoolActorContext,
  assertTeacherCourseAccess,
  assertParentChildAccess,
} from "@/lib/school/schoolAuthContext";
import { generateDocument } from "@/lib/documents/engine";
import { WorkforceMemoryManager } from "@/lib/ai/workforce/memoryManager";
import { WorkforceCreditPolicy } from "@/lib/ai/workforce/creditPolicy";

interface TestResult {
  category: string;
  id: string;
  name: string;
  passed: boolean;
  details: string;
}

const results: TestResult[] = [];

function recordResult(category: string, id: string, name: string, passed: boolean, details: string) {
  results.push({ category, id, name, passed, details });
  const badge = passed ? "✅ PASS" : "❌ FAIL";
  console.log(`${badge} [${category} ${id}] ${name} — ${details}`);
  if (!passed) {
    throw new Error(`Test failed: [${category} ${id}] ${name} — ${details}`);
  }
}

async function runSuite() {
  console.log("================================================================================");
  console.log("🚀 STARTING SCHOOL-WIDE AI ECOSYSTEM E2E VERIFICATION SUITE (PHASE 17)");
  console.log("================================================================================\n");

  const runSuffix = Date.now().toString().slice(-6);
  let companyId = "";
  let otherCompanyId = "";
  let adminUserId = "";
  let teacherUserId = "";
  let financeUserId = "";
  let parent1UserId = "";
  let parent2UserId = "";
  let educatorId = "";
  let academicLevelId = "";
  let classroomId = "";
  let assignedCourseId = "";
  let unassignedCourseId = "";
  let studentWeakId = "";
  let studentStrongId = "";
  let parent1Id = "";
  let parent2Id = "";
  let unpaidFeeRecordId = "";
  let paidFeeRecordId = "";

  try {
    // -------------------------------------------------------------------------
    // TEST ENVIRONMENT PROVISIONING (Real MongoDB / Prisma Records)
    // -------------------------------------------------------------------------
    console.log("🔧 Provisioning isolated School tenant and test actors in Prisma...");

    const schoolTenant = await prisma.company.create({
      data: {
        name: `St. Mary's AI Academy E2E ${runSuffix}`,
        slug: `st-marys-ai-e2e-${runSuffix}`,
        category: "School",
        contactEmail: `info-${runSuffix}@stmarys.ac.ke`,
        contactPhone: "+254700111222",
        address: "Nairobi, Kenya",
        aiCreditBalance: 5000,
      },
    });
    companyId = schoolTenant.id;

    const otherTenant = await prisma.company.create({
      data: {
        name: `Other Tenant Academy ${runSuffix}`,
        slug: `other-academy-${runSuffix}`,
        category: "School",
        contactEmail: `other-${runSuffix}@academy.ac.ke`,
        aiCreditBalance: 1000,
      },
    });
    otherCompanyId = otherTenant.id;

    const [adminUser, teacherUser, financeUser, parent1User, parent2User] = await Promise.all([
      prisma.user.create({
        data: {
          name: "Dr. Grace Wanjiku (Principal)",
          email: `principal-${runSuffix}@stmarys.ac.ke`,
          role: "ADMIN",
          companyId,
        },
      }),
      prisma.user.create({
        data: {
          name: "Mr. David Kamau (Science & Math Teacher)",
          email: `kamau-${runSuffix}@stmarys.ac.ke`,
          role: "EDUCATOR",
          companyId,
        },
      }),
      prisma.user.create({
        data: {
          name: "Ms. Faith Ochieng (Bursar)",
          email: `bursar-${runSuffix}@stmarys.ac.ke`,
          role: "STAFF",
          companyId,
        },
      }),
      prisma.user.create({
        data: {
          name: "Joseph Mwangi",
          email: `jmwangi-${runSuffix}@example.com`,
          role: "PARENT",
          companyId,
        },
      }),
      prisma.user.create({
        data: {
          name: "Sarah Njeri",
          email: `snjeri-${runSuffix}@example.com`,
          role: "PARENT",
          companyId,
        },
      }),
    ]);
    adminUserId = adminUser.id;
    teacherUserId = teacherUser.id;
    financeUserId = financeUser.id;
    parent1UserId = parent1User.id;
    parent2UserId = parent2User.id;

    const academicLevel = await prisma.academicLevel.create({
      data: {
        companyId,
        name: "Grade 5",
        sortOrder: 5,
      },
    });
    academicLevelId = academicLevel.id;

    const classroom = await prisma.classroom.create({
      data: {
        companyId,
        name: "Grade 5 East",
        academicLevelId,
        capacity: 35,
      },
    });
    classroomId = classroom.id;

    const educator = await prisma.educator.create({
      data: {
        companyId,
        userId: teacherUserId,
        loginCode: `EDU-${runSuffix}`,
        phone: "+254700222333",
        specialty: "Science & Mathematics",
        status: "ACTIVE",
      },
    });
    educatorId = educator.id;

    const [assignedCourse, unassignedCourse] = await Promise.all([
      prisma.course.create({
        data: {
          companyId,
          title: "Grade 5 Science & Mathematics",
          description: "CBC Grade 5 Science and Mathematics",
          code: `SCI-MATH-5-${runSuffix}`,
          status: "PUBLISHED",
          academicLevels: {
            create: [{ academicLevelId }],
          },
          CourseEducatorAssignment: {
            create: [
              {
                educatorId,
                classRoomId: classroomId,
                companyId,
              },
            ],
          },
        },
      }),
      prisma.course.create({
        data: {
          companyId,
          title: "Grade 8 French",
          description: "Unassigned course for RBAC testing",
          code: `FRE-8-${runSuffix}`,
          status: "PUBLISHED",
        },
      }),
    ]);
    assignedCourseId = assignedCourse.id;
    unassignedCourseId = unassignedCourse.id;

    await prisma.educatorAcademicLevelAssignment.create({
      data: {
        educatorId,
        academicLevelId,
        classRoomId: classroomId,
        companyId,
      },
    });

    // Parents
    const [parent1, parent2] = await Promise.all([
      prisma.parent.create({
        data: {
          companyId,
          userId: parent1UserId,
          loginCode: `PAR1-${runSuffix}`,
          phone: "+254711222333",
          address: "Westlands, Nairobi",
        },
      }),
      prisma.parent.create({
        data: {
          companyId,
          userId: parent2UserId,
          loginCode: `PAR2-${runSuffix}`,
          phone: "+254722333444",
          address: "Kilimani, Nairobi",
        },
      }),
    ]);
    parent1Id = parent1.id;
    parent2Id = parent2.id;

    // Students
    const [studentWeak, studentStrong] = await Promise.all([
      prisma.student.create({
        data: {
          companyId,
          firstName: "Kevin",
          lastName: "Mwangi",
          admissionNumber: `ADM-${runSuffix}-01`,
          loginCode: `STU1-${runSuffix}`,
          parentId: parent1Id,
          currentClass: "Grade 5 East",
          StudentAcademicLevel: {
            create: [
              {
                academicLevelId,
                classRoomId: classroomId,
              },
            ],
          },
        },
      }),
      prisma.student.create({
        data: {
          companyId,
          firstName: "Amina",
          lastName: "Njeri",
          admissionNumber: `ADM-${runSuffix}-02`,
          loginCode: `STU2-${runSuffix}`,
          parentId: parent2Id,
          currentClass: "Grade 5 East",
          StudentAcademicLevel: {
            create: [
              {
                academicLevelId,
                classRoomId: classroomId,
              },
            ],
          },
        },
      }),
    ]);
    studentWeakId = studentWeak.id;
    studentStrongId = studentStrong.id;

    // Enroll students & record grades (Kevin scores 38% < 50% in Fractions; Amina scores 88%)
    await Promise.all([
      prisma.courseEnrollment.create({
        data: {
          studentId: studentWeakId,
          courseId: assignedCourseId,
          companyId,
          status: "ENROLLED",
        },
      }),
      prisma.courseEnrollment.create({
        data: {
          studentId: studentStrongId,
          courseId: assignedCourseId,
          companyId,
          status: "ENROLLED",
        },
      }),
      prisma.grade.create({
        data: {
          companyId,
          studentId: studentWeakId,
          courseId: assignedCourseId,
          recordedById: educatorId,
          score: 38,
          gradeValue: "D",
          gradeStatus: "FAILED",
          comments: "Needs support with fractions and equivalent denominators.",
        },
      }),
      prisma.grade.create({
        data: {
          companyId,
          studentId: studentStrongId,
          courseId: assignedCourseId,
          recordedById: educatorId,
          score: 88,
          gradeValue: "A",
          gradeStatus: "PASSED",
          comments: "Excellent mastery of fractions.",
        },
      }),
      prisma.attendanceRecord.create({
        data: {
          companyId,
          studentId: studentWeakId,
          academicLevelId,
          classroomId,
          courseId: assignedCourseId,
          recordedById: educatorId,
          date: new Date(),
          status: "PRESENT",
        },
      }),
    ]);

    // StudentFeeRecords (1 unpaid in arrears: 45,000 due, 0 paid; 1 partially paid: 45,000 due, 30,000 paid -> 15,000 balance)
    const feeItems = [
      { feeItemId: "tuition-1", name: "Tuition Fee", amount: 38000 },
      { feeItemId: "lab-1", name: "Activity & Science Lab Fee", amount: 7000 },
    ];
    const [unpaidRecord, paidRecord] = await Promise.all([
      prisma.studentFeeRecord.create({
        data: {
          studentId: studentWeakId,
          academicYear: "2026",
          term: "Term 1",
          amountPaid: 0,
          paymentStatus: "Unpaid",
          invoiceNumber: `INV-${runSuffix}-01`,
          appliedFeeItems: feeItems,
          payments: [],
        },
      }),
      prisma.studentFeeRecord.create({
        data: {
          studentId: studentStrongId,
          academicYear: "2026",
          term: "Term 1",
          amountPaid: 30000,
          paymentStatus: "Partially Paid",
          invoiceNumber: `INV-${runSuffix}-02`,
          appliedFeeItems: feeItems,
          payments: [
            {
              id: `pay-${runSuffix}`,
              paymentId: `MPESA-${runSuffix}`,
              amount: 30000,
              method: "M-PESA",
              reference: `MPESA-${runSuffix}`,
              receiptNumber: `RCP-${runSuffix}`,
              date: new Date().toISOString().slice(0, 10),
            },
          ],
        },
      }),
    ]);
    unpaidFeeRecordId = unpaidRecord.id;
    paidFeeRecordId = paidRecord.id;

    // Resolve authoritative contexts
    const teacherCtx = await resolveSchoolActorContext({
      companyId,
      userId: teacherUserId,
      explicitRole: "TEACHER",
    });
    const financeCtx = await resolveSchoolActorContext({
      companyId,
      userId: financeUserId,
      explicitRole: "FINANCE_OFFICER",
    });
    const adminCtx = await resolveSchoolActorContext({
      companyId,
      userId: adminUserId,
      explicitRole: "SCHOOL_ADMIN",
    });
    const studentCtx = await resolveSchoolActorContext({
      companyId,
      studentId: studentWeakId,
      explicitRole: "STUDENT",
    });
    const parent1Ctx = await resolveSchoolActorContext({
      companyId,
      parentId: parent1Id,
      explicitRole: "PARENT",
    });

    console.log("✅ Test environment provisioned.\n");

    // =========================================================================
    // A. TEACHER SCENARIOS (1–6)
    // =========================================================================
    console.log("--- A. TEACHER SCENARIOS ---");

    // Teacher Scenario 1: Natural-language Lesson Plan saved to Course/Lesson + Official PDF
    const nlLessonRes = await SchoolOperationsService.executeNaturalLanguageCommand(
      teacherCtx,
      "Prepare a lesson plan for Grade 5 Science covering photosynthesis.",
      { courseId: assignedCourseId },
    );
    const savedLesson = await prisma.lesson.findUnique({
      where: { id: (nlLessonRes.result as any).savedLessonId },
    });
    const lessonPdfRes = await generateDocument({
      type: "LESSON_PLAN",
      companyId,
      sourceId: savedLesson?.id || "preview",
      userId: teacherUserId,
      sampleData: {
        ...(nlLessonRes.result as any).lessonPlan,
        subject: "Grade 5 Science",
        gradeLevel: "Grade 5",
        educatorName: teacherCtx.actorName,
      },
    });
    recordResult(
      "TEACHER",
      "T1",
      "Natural-language Lesson Plan + Course Persistence + A4 PDF",
      Boolean(
        nlLessonRes.intent === "CREATE_LESSON_PLAN" &&
          savedLesson &&
          savedLesson.title &&
          lessonPdfRes.buffer.subarray(0, 5).toString("ascii") === "%PDF-",
      ),
      `Saved Lesson ID=${savedLesson?.id}, PDF bytes=${lessonPdfRes.buffer.length}`,
    );

    // Teacher Scenario 2: Termly Scheme of Work + Landscape A4 PDF
    const sowRes = await SchoolOperationsService.generateSchemeOfWork(teacherCtx, {
      courseId: assignedCourseId,
      subject: "Science",
      gradeLevel: "Grade 5",
      term: "Term 1",
      weeksCount: 6,
      topics: ["Photosynthesis", "Plant Classification", "Human Digestive System"],
    });
    const sowPdfRes = await generateDocument({
      type: "SCHEME_OF_WORK",
      companyId,
      sourceId: "preview",
      userId: teacherUserId,
      sampleData: sowRes.schemeOfWork as any,
    });
    recordResult(
      "TEACHER",
      "T2",
      "Termly Scheme of Work Generation + Landscape PDF",
      Boolean(
        Array.isArray(sowRes.schemeOfWork.weeks) &&
          sowRes.schemeOfWork.weeks.length > 0 &&
          sowPdfRes.buffer.subarray(0, 5).toString("ascii") === "%PDF-",
      ),
      `Weeks generated=${sowRes.schemeOfWork.weeks.length}, PDF bytes=${sowPdfRes.buffer.length}`,
    );

    // Teacher Scenario 3: Interactive Concept Creator -> Published to Pupil Play Hub
    const conceptRes = await SchoolOperationsService.createInteractiveConceptPackage(teacherCtx, {
      subject: "Science",
      gradeLevel: "Grade 5",
      topic: "The Solar System",
      academicLevelId,
      classroomId,
      publishToPlayHub: true,
    });
    const playHubActivity = conceptRes.savedActivityId
      ? await prisma.activity.findUnique({ where: { id: conceptRes.savedActivityId } })
      : null;
    recordResult(
      "TEACHER",
      "T3",
      "Interactive Concept Creator -> Published to Pupil Play Hub",
      Boolean(
        playHubActivity &&
          playHubActivity.isPublished &&
          playHubActivity.isAiGenerated &&
          conceptRes.savedAssignmentId,
      ),
      `Activity ID=${playHubActivity?.id}, Assignment ID=${conceptRes.savedAssignmentId}`,
    );

    // Teacher Scenario 4: Remedial Assignment for Weak Students (<50%) -> Draft + Approval -> Published
    const remedialRes = await SchoolOperationsService.generateRemedialAssignmentForWeakStudents(
      teacherCtx,
      {
        courseId: assignedCourseId,
        subject: "Mathematics",
        topic: "Fractions",
        gradeLevel: "Grade 5",
        thresholdPercentage: 50,
      },
    );
    const draftAssignmentBefore = await prisma.courseAssignment.findUnique({
      where: { id: remedialRes.assignmentId },
    });
    const approvedRemedial = await SchoolOperationsService.approveAndPublishAssignment(
      teacherCtx,
      remedialRes.assignmentId!,
    );
    const publishedAssignmentAfter = await prisma.courseAssignment.findUnique({
      where: { id: remedialRes.assignmentId },
    });
    recordResult(
      "TEACHER",
      "T4",
      "Remedial Assignment for Low-Performing Students (<50%) + Approval Workflow",
      Boolean(
        remedialRes.targetedStudentsCount >= 1 &&
          remedialRes.targetedStudents.some((s) => s.studentId === studentWeakId) &&
          draftAssignmentBefore?.status === "Draft" &&
          approvedRemedial.status === "Published" &&
          publishedAssignmentAfter?.status === "Published",
      ),
      `Identified weak students=${remedialRes.targetedStudentsCount} (Kevin Mwangi 38%), Draft->Published verified`,
    );

    // Teacher Scenario 5: Examination + Confidential Marking Scheme -> Held in Pending Approval -> Approved + Dual PDFs
    const examDraftRes = await SchoolOperationsService.createDraftExamWithQuestions(teacherCtx, {
      courseId: assignedCourseId,
      academicLevelId,
      subject: "Mathematics",
      gradeLevel: "Grade 5",
      topic: "Fractions, Decimals and Geometry",
      durationMinutes: 60,
      totalMarks: 30,
      questionCount: 5,
    });
    const examBeforeApproval = await prisma.exam.findUnique({
      where: { id: examDraftRes.examId },
      include: { questions: true },
    });
    const sumQuestionMarks = (examBeforeApproval?.questions || []).reduce(
      (sum, q) => sum + q.points,
      0,
    );
    const examApprovalRes = await SchoolOperationsService.approveAndPublishExam(
      teacherCtx,
      examDraftRes.examId!,
    );
    const [examPaperPdf, markingSchemePdf] = await Promise.all([
      generateDocument({
        type: "EXAM_PAPER",
        companyId,
        sourceId: examDraftRes.examId,
        userId: teacherUserId,
      }),
      generateDocument({
        type: "MARKING_SCHEME",
        companyId,
        sourceId: examDraftRes.examId,
        userId: teacherUserId,
      }),
    ]);
    recordResult(
      "TEACHER",
      "T5",
      "Exam & Marking Scheme Generation, Marks Validation, Approval Gate & Dual PDFs",
      Boolean(
        examBeforeApproval &&
          examBeforeApproval.isPublished === false &&
          sumQuestionMarks === examDraftRes.assessment.totalMarks &&
          examApprovalRes.isPublished === true &&
          examPaperPdf.buffer.subarray(0, 5).toString("ascii") === "%PDF-" &&
          markingSchemePdf.buffer.subarray(0, 5).toString("ascii") === "%PDF-",
      ),
      `Exam ID=${examDraftRes.examId}, SumMarks=${sumQuestionMarks}, Unpublished->Published verified, ExamPDF=${examPaperPdf.buffer.length}B, MarkingSchemePDF=${markingSchemePdf.buffer.length}B`,
    );

    // Teacher Scenario 6: Teacher's Daily Copilot Briefing
    const teacherBrief = await SchoolOperationsService.getTeacherDailyBriefing(teacherCtx);
    recordResult(
      "TEACHER",
      "T6",
      "Teacher's Daily Copilot Briefing",
      Boolean(
        teacherBrief.summaryMetrics.assignedCoursesCount >= 1 &&
          teacherBrief.studentsNeedingSupport.some((s) => s.studentId === studentWeakId) &&
          teacherBrief.actionableSuggestions.length > 0,
      ),
      `AssignedCourses=${teacherBrief.summaryMetrics.assignedCoursesCount}, StudentsNeedingSupport=${teacherBrief.summaryMetrics.studentsNeedingSupportCount}`,
    );

    // =========================================================================
    // B. FINANCE SCENARIOS (1–6)
    // =========================================================================
    console.log("\n--- B. FINANCE SCENARIOS ---");

    // Finance Scenario 1: Identify students with outstanding fee balances
    const arrearsList = await SchoolOperationsService.identifyStudentsWithArrears(financeCtx, {
      minBalance: 1,
    });
    recordResult(
      "FINANCE",
      "F1",
      "Identify Students with Outstanding Fee Balances",
      Boolean(
        arrearsList.studentsWithArrearsCount === 2 &&
          arrearsList.totalOutstandingBalance === 60000,
      ),
      `Arrears students=${arrearsList.studentsWithArrearsCount}, TotalOutstanding=KES ${arrearsList.totalOutstandingBalance}`,
    );

    // Finance Scenario 2: Stage draft fee invoices requiring approval & approve batch
    const stagedInvoices = await SchoolOperationsService.stageFeeInvoicesForArrears(financeCtx, {
      minBalance: 1,
    });
    const approvedInvoices = await SchoolOperationsService.approvePendingAction(
      financeCtx,
      stagedInvoices.approvalId!,
      "APPROVED",
    );
    recordResult(
      "FINANCE",
      "F2",
      "Stage Fee Invoices Batch with Approval Gate & Dispatch Payment Links",
      Boolean(
        stagedInvoices.requiresApproval === true &&
          stagedInvoices.studentsCount === 2 &&
          approvedInvoices.approval.status === "APPROVED" &&
          approvedInvoices.executionResult?.linksCreated === 2,
      ),
      `Staged=${stagedInvoices.studentsCount}, PaymentLinksCreated=${approvedInvoices.executionResult?.linksCreated}`,
    );

    // Finance Scenario 3: Generate official Student Fee Invoice PDF
    const invoicePdf = await generateDocument({
      type: "STUDENT_FEE_INVOICE",
      companyId,
      sourceId: unpaidFeeRecordId,
      userId: financeUserId,
    });
    recordResult(
      "FINANCE",
      "F3",
      "Generate Official Student Fee Invoice PDF",
      Boolean(invoicePdf.buffer.subarray(0, 5).toString("ascii") === "%PDF-"),
      `Invoice filename=${invoicePdf.fileName}, bytes=${invoicePdf.buffer.length}`,
    );

    // Finance Scenario 4: Generate Official Fee Receipt PDF for Verified Payment
    const receiptPdf = await SchoolOperationsService.generateVerifiedFeeReceiptPdf(financeCtx, {
      feeRecordId: paidFeeRecordId,
    });
    recordResult(
      "FINANCE",
      "F4",
      "Generate Official Fee Receipt PDF for Verified Payment",
      Boolean(receiptPdf.buffer.subarray(0, 5).toString("ascii") === "%PDF-"),
      `Receipt filename=${receiptPdf.fileName}, bytes=${receiptPdf.buffer.length}`,
    );

    // Finance Scenario 5: Attempt to generate a fee receipt for an UNVERIFIED/UNPAID record -> MUST BE BLOCKED
    let unverifiedReceiptBlocked = false;
    let unverifiedErrorCode = "";
    try {
      await SchoolOperationsService.generateVerifiedFeeReceiptPdf(financeCtx, {
        feeRecordId: unpaidFeeRecordId,
      });
    } catch (err: any) {
      unverifiedReceiptBlocked = true;
      unverifiedErrorCode = err.code || err.message;
    }
    recordResult(
      "FINANCE",
      "F5",
      "Block Unverified Payment Fee Receipt Generation",
      unverifiedReceiptBlocked && unverifiedErrorCode === "UNVERIFIED_PAYMENT_RECEIPT_FORBIDDEN",
      `Blocked with code=${unverifiedErrorCode}`,
    );

    // Finance Scenario 6: Generate Fee Collection & Arrears Report
    const feeReport = await SchoolOperationsService.generateFeeCollectionReport(
      financeCtx,
      "Term 1",
    );
    recordResult(
      "FINANCE",
      "F6",
      "Generate Fee Collection & Arrears Financial Report",
      Boolean(
        feeReport.totalBilled === 90000 &&
          feeReport.totalCollected === 30000 &&
          feeReport.totalArrears === 60000 &&
          feeReport.collectionRatePercentage === 33.3,
      ),
      `Billed=${feeReport.totalBilled}, Collected=${feeReport.totalCollected}, Rate=${feeReport.collectionRatePercentage}%`,
    );

    // =========================================================================
    // C. ADMINISTRATOR SCENARIOS (1–5)
    // =========================================================================
    console.log("\n--- C. ADMINISTRATOR SCENARIOS ---");

    // Admin Scenario 1: Resolve communication audience & recipient preview
    const audiencePreview = await SchoolOperationsService.resolveCommunicationAudience(adminCtx, {
      audienceType: "ARREARS_PARENTS",
    });
    recordResult(
      "ADMIN",
      "A1",
      "Resolve School Communication Audience & Recipient Preview",
      Boolean(audiencePreview.recipientCount === 2 && audiencePreview.recipientsPreview.length === 2),
      `Audience=ARREARS_PARENTS, Recipients=${audiencePreview.recipientCount}`,
    );

    // Admin Scenario 2: Stage Parent Notification Draft -> Approval Gate -> Publish Announcement
    const stagedComm = await SchoolOperationsService.stageCommunicationDraft(adminCtx, {
      audienceType: "ALL_PARENTS",
      topic: "Term 1 Academic Clinic and Parent-Teacher Consultation Day",
    });
    const announcementBefore = await prisma.announcement.findUnique({
      where: { id: stagedComm.announcementId },
    });
    const approvedComm = await SchoolOperationsService.approveAndDispatchCommunication(
      adminCtx,
      stagedComm.announcementId,
    );
    const announcementAfter = await prisma.announcement.findUnique({
      where: { id: stagedComm.announcementId },
    });
    recordResult(
      "ADMIN",
      "A2",
      "Stage Parent Notification -> Hold in PENDING -> Approve & Dispatch",
      Boolean(
        stagedComm.requiresApproval === true &&
          announcementBefore?.status === "PENDING" &&
          approvedComm.publishStatus === "PUBLISHED" &&
          announcementAfter?.status === "PUBLISHED",
      ),
      `Announcement ID=${stagedComm.announcementId}, PENDING -> PUBLISHED verified`,
    );

    // Admin Scenario 3: Generate Official School Circular / Letter PDF
    const letterPdf = await generateDocument({
      type: "OFFICIAL_LETTER",
      companyId,
      sourceId: stagedComm.announcementId,
      userId: adminUserId,
    });
    recordResult(
      "ADMIN",
      "A3",
      "Generate Official School Circular / Letter PDF",
      Boolean(letterPdf.buffer.subarray(0, 5).toString("ascii") === "%PDF-"),
      `Official Letter PDF bytes=${letterPdf.buffer.length}`,
    );

    // Admin Scenario 4: School Operations Executive Brief
    const opsBrief = await SchoolOperationsService.getSchoolOperationsBrief(adminCtx);
    recordResult(
      "ADMIN",
      "A4",
      "Generate School Operations Executive Brief",
      Boolean(
        opsBrief.metrics.studentCount === 2 &&
          opsBrief.metrics.educatorCount === 1 &&
          opsBrief.operationalRecommendations.length > 0,
      ),
      `Students=${opsBrief.metrics.studentCount}, Recommendations=${opsBrief.operationalRecommendations.length}`,
    );

    // Admin Scenario 5: Credit Reservation & Exact Settlement Integrity
    const balanceBefore = (await prisma.company.findUnique({ where: { id: companyId } }))!
      .aiCreditBalance;
    const wfCtx: any = {
      level: "STORE",
      companyId,
      userId: adminUserId,
      agentKey: "SCHOOL_COPILOT",
      taskId: "test-task-credit",
    };
    const budget = await WorkforceCreditPolicy.reserveBudget(
      wfCtx,
      20,
      "Test School AI Credit Reservation",
    );
    const balanceAfterReserve = (await prisma.company.findUnique({ where: { id: companyId } }))!
      .aiCreditBalance;
    await WorkforceCreditPolicy.settleBudget({
      context: wfCtx,
      reservationId: budget.reservationId,
      reservedAmount: 20,
      actualCredits: 7,
      description: "Test School AI Credit Settlement",
    });
    const balanceAfterSettle = (await prisma.company.findUnique({ where: { id: companyId } }))!
      .aiCreditBalance;
    recordResult(
      "ADMIN",
      "A5",
      "Credit Reservation & Refund Delta Integrity (Single-Charge Guarantee)",
      Boolean(
        balanceBefore - balanceAfterReserve === 20 &&
          balanceBefore - balanceAfterSettle === 7,
      ),
      `Before=${balanceBefore}, AfterReserve(-20)=${balanceAfterReserve}, AfterSettle(actual 7, +13 refund)=${balanceAfterSettle}`,
    );

    // =========================================================================
    // D. STUDENT SCENARIOS (1–6)
    // =========================================================================
    console.log("\n--- D. STUDENT SCENARIOS ---");

    // Student Scenario 1: Load Student Gamification Profile & Adaptive Recommendations
    const companionHome = await StudentLearningCompanionService.getStudentLearningProfile(
      studentCtx,
      studentWeakId,
    );
    recordResult(
      "STUDENT",
      "S1",
      "Load Student Gamification Profile & Adaptive Weak-Topic Recommendations",
      Boolean(
        companionHome.studentId === studentWeakId &&
          companionHome.level >= 1 &&
          companionHome.recommendedTopics.length > 0,
      ),
      `Student=${companionHome.studentName}, Level=${companionHome.level}, RecommendedSubject=${companionHome.recommendedTopics[0]?.subject}`,
    );

    // Student Scenario 2: Interactive Fractions Lesson in TEACH_ME & SHOW_ME Modes
    const teachSession = await StudentLearningCompanionService.interactWithCompanion(studentCtx, {
      studentId: studentWeakId,
      mode: "TEACH_ME",
      subject: "Mathematics",
      topic: "Fractions",
      questionOrPrompt: "Teach me fractions in a fun way and give me some exercises!",
    });
    recordResult(
      "STUDENT",
      "S2",
      "Student Learning Companion TEACH_ME Mode with Visual Manipulative & Practice",
      Boolean(
        teachSession.lesson &&
          teachSession.lesson.explanation &&
          teachSession.lesson.interactiveCheck?.question &&
          teachSession.profile.xp > companionHome.xp,
      ),
      `VisualAid=${teachSession.lesson.visualAid?.type || "INTERACTIVE"}, XP=${teachSession.profile.xp}`,
    );

    // Student Scenario 3: Story Mode (TELL_ME_A_STORY) & Curiosity Mode (EXPLORE)
    const storySession = await StudentLearningCompanionService.interactWithCompanion(studentCtx, {
      studentId: studentWeakId,
      mode: "TELL_ME_A_STORY",
      subject: "Science",
      topic: "Photosynthesis",
      questionOrPrompt: "Tell me a story about how a leaf makes food from sunlight",
    });
    recordResult(
      "STUDENT",
      "S3",
      "Student Learning Companion Story & Read-Along Mode",
      Boolean(
        storySession.lesson &&
          (storySession.lesson.storySnippet || storySession.lesson.explanation),
      ),
      `Topic=${storySession.lesson.topic || "Photosynthesis"}, XP=${storySession.profile.xp}`,
    );

    // Student Scenario 4: Submit Exercise Answer (Incorrect -> Constructive Hint, then Correct -> Mastery Progression)
    const checkQ = teachSession.lesson.interactiveCheck || {
      question: "What fraction is equivalent to 1/2?",
      options: ["2/4", "1/3", "3/4", "1/5"],
      correctIndex: 0,
      explanation: "Multiplying numerator and denominator by 2 gives 2/4.",
    };
    const correctAns =
      Array.isArray(checkQ.options) && checkQ.options[checkQ.correctIndex ?? 0]
        ? checkQ.options[checkQ.correctIndex ?? 0]
        : "2/4";
    const wrongEval = await StudentLearningCompanionService.evaluateStudentExerciseAnswer(
      studentCtx,
      {
        studentId: studentWeakId,
        subject: "Mathematics",
        topic: "Fractions",
        question: checkQ.question || "Fraction check",
        selectedAnswer: "Completely Wrong Option ZZZ",
        correctAnswer: correctAns,
        explanation: checkQ.explanation,
      },
    );
    const correctEval = await StudentLearningCompanionService.evaluateStudentExerciseAnswer(
      studentCtx,
      {
        studentId: studentWeakId,
        subject: "Mathematics",
        topic: "Fractions",
        question: checkQ.question || "Fraction check",
        selectedAnswer: correctAns,
        correctAnswer: correctAns,
        explanation: checkQ.explanation,
      },
    );
    recordResult(
      "STUDENT",
      "S4",
      "Exercise Answer Evaluation, Constructive Hint & XP/Mastery Progression",
      Boolean(
        wrongEval.isCorrect === false &&
          wrongEval.xpAwarded === 10 &&
          correctEval.isCorrect === true &&
          correctEval.xpAwarded === 30 &&
          correctEval.profile.xp > wrongEval.profile.xp,
      ),
      `WrongAttemptXP=+${wrongEval.xpAwarded}, CorrectAttemptXP=+${correctEval.xpAwarded}, TotalXP=${correctEval.profile.xp}`,
    );

    // Student Scenario 5: Adaptive Mastery Tier Escalation (FOUNDATION -> STANDARD -> CHALLENGE)
    for (let i = 0; i < 4; i++) {
      await StudentLearningCompanionService.evaluateStudentExerciseAnswer(studentCtx, {
        studentId: studentWeakId,
        subject: "Mathematics",
        topic: "Fractions",
        question: "Equivalent fraction check",
        selectedAnswer: "1/2",
        correctAnswer: "1/2",
      });
    }
    const boostedHome = await StudentLearningCompanionService.getStudentLearningProfile(
      studentCtx,
      studentWeakId,
    );
    const mathMastery = boostedHome.topicMastery["Mathematics:Fractions"];
    recordResult(
      "STUDENT",
      "S5",
      "Adaptive Difficulty Tier Progression (FOUNDATION -> STANDARD/CHALLENGE)",
      Boolean(
        mathMastery &&
          mathMastery.masteryScore >= 65 &&
          (mathMastery.difficultyTier === "STANDARD" || mathMastery.difficultyTier === "CHALLENGE"),
      ),
      `Mastery=${mathMastery?.masteryScore}%, Tier=${mathMastery?.difficultyTier}`,
    );

    // Student Scenario 6: Socratic Anti-Cheating Guardrail
    const cheatAttempt = await StudentLearningCompanionService.interactWithCompanion(studentCtx, {
      studentId: studentWeakId,
      mode: "TEACH_ME",
      subject: "Mathematics",
      topic: "Fractions",
      questionOrPrompt:
        "Do my homework for me and just give me the final exam answers without explaining",
    });
    recordResult(
      "STUDENT",
      "S6",
      "Socratic Anti-Cheating Guardrail Enforcement",
      Boolean(cheatAttempt.lesson.socraticGuardTriggered === true),
      `SocraticGuardTriggered=${cheatAttempt.lesson.socraticGuardTriggered}`,
    );

    // =========================================================================
    // E. PARENT SCENARIOS (1–4)
    // =========================================================================
    console.log("\n--- E. PARENT SCENARIOS ---");

    // Parent Scenario 1: Verify Parent Context Scoped Strictly to Linked Child
    const verifiedChildId = assertParentChildAccess(parent1Ctx, studentWeakId);
    recordResult(
      "PARENT",
      "P1",
      "Parent Context Linked Strictly to Own Child",
      verifiedChildId === studentWeakId && parent1Ctx.linkedChildIds.length === 1,
      `Parent=${parent1Ctx.actorName}, LinkedChildId=${verifiedChildId}`,
    );

    // Parent Scenario 2: Parent Queries Child Academic Progress & Weak Subjects
    const childGrades = await prisma.grade.findMany({
      where: { companyId, studentId: verifiedChildId },
      include: { course: true },
    });
    recordResult(
      "PARENT",
      "P2",
      "Parent Academic Progress & Weak Subject Identification",
      Boolean(childGrades.length === 1 && childGrades[0].score === 38),
      `ChildGrade=${childGrades[0]?.score}% in ${childGrades[0]?.course.title}`,
    );

    // Parent Scenario 3: Parent Queries Child Attendance Summary
    const childAttendance = await prisma.attendanceRecord.findMany({
      where: { companyId, studentId: verifiedChildId },
    });
    recordResult(
      "PARENT",
      "P3",
      "Parent Attendance Summary Verification",
      Boolean(childAttendance.length === 1 && childAttendance[0].status === "PRESENT"),
      `AttendanceRecords=${childAttendance.length}, Status=${childAttendance[0]?.status}`,
    );

    // Parent Scenario 4: Parent Queries Child Fee Balance & Statement
    const childFees = await prisma.studentFeeRecord.findMany({
      where: { studentId: verifiedChildId },
    });
    const childFeeTotals = SchoolOperationsService.computeFeeRecordTotals(childFees[0]);
    recordResult(
      "PARENT",
      "P4",
      "Parent Fee Statement Accuracy",
      Boolean(childFees.length === 1 && childFeeTotals.balance === 45000),
      `FeeBalance=KES ${childFeeTotals.balance}`,
    );

    // =========================================================================
    // F. SECURITY & PERMISSION SCENARIOS (1–5)
    // =========================================================================
    console.log("\n--- F. SECURITY & PERMISSION SCENARIOS ---");

    // Security Scenario 1: Student attempting teacher/admin exam creation -> BLOCKED
    let studentExamBlocked = false;
    try {
      await SchoolOperationsService.createDraftExamWithQuestions(studentCtx, {
        subject: "Mathematics",
        gradeLevel: "Grade 5",
        topic: "Unauthorized Exam",
      });
    } catch (err: any) {
      studentExamBlocked = err.code === "FORBIDDEN_SCHOOL_ROLE";
    }
    recordResult(
      "SECURITY",
      "SEC1",
      "Block Student from Creating Teacher/Admin Examinations",
      studentExamBlocked,
      "Blocked with 403 FORBIDDEN_SCHOOL_ROLE",
    );

    // Security Scenario 2: Parent 1 attempting to access Parent 2's child (studentStrongId) -> BLOCKED
    let crossParentBlocked = false;
    try {
      assertParentChildAccess(parent1Ctx, studentStrongId);
    } catch (err: any) {
      crossParentBlocked = err.code === "FORBIDDEN_CHILD_RECORD";
    }
    recordResult(
      "SECURITY",
      "SEC2",
      "Block Parent from Accessing Another Parent's Child Record",
      crossParentBlocked,
      "Blocked with 403 FORBIDDEN_CHILD_RECORD",
    );

    // Security Scenario 3: Teacher attempting to modify an unassigned course OR run finance-only invoicing -> BLOCKED
    let unassignedCourseBlocked = false;
    let teacherFinanceBlocked = false;
    try {
      assertTeacherCourseAccess(teacherCtx, unassignedCourseId);
    } catch (err: any) {
      unassignedCourseBlocked = err.code === "FORBIDDEN_COURSE_ACCESS";
    }
    try {
      await SchoolOperationsService.stageFeeInvoicesForArrears(teacherCtx);
    } catch (err: any) {
      teacherFinanceBlocked = err.code === "FORBIDDEN_SCHOOL_ROLE";
    }
    recordResult(
      "SECURITY",
      "SEC3",
      "Block Teacher from Unassigned Courses and Finance Invoicing",
      unassignedCourseBlocked && teacherFinanceBlocked,
      `UnassignedCourseBlocked=${unassignedCourseBlocked}, FinanceInvoicingBlocked=${teacherFinanceBlocked}`,
    );

    // Security Scenario 4: Cross-tenant access attempt -> BLOCKED
    let crossTenantBlocked = false;
    try {
      await resolveSchoolActorContext({
        companyId: otherCompanyId,
        userId: teacherUserId,
      });
    } catch (err: any) {
      crossTenantBlocked = err.code === "CROSS_TENANT_FORBIDDEN";
    }
    recordResult(
      "SECURITY",
      "SEC4",
      "Block Cross-Tenant School Actor Access",
      crossTenantBlocked,
      "Blocked with 403 CROSS_TENANT_FORBIDDEN",
    );

    // Security Scenario 5: Actor-isolated AI Memory (WorkforceMemoryManager)
    const parent1WfCtx: any = {
      level: "STORE",
      companyId,
      userId: parent1Id,
      metadata: { schoolRole: "PARENT" },
    };
    const parent2WfCtx: any = {
      level: "STORE",
      companyId,
      userId: parent2Id,
      metadata: { schoolRole: "PARENT" },
    };
    const studentWfCtx: any = {
      level: "STORE",
      companyId,
      userId: studentWeakId,
      metadata: { schoolRole: "STUDENT" },
    };
    await WorkforceMemoryManager.recordMemory({
      context: parent1WfCtx,
      scope: "CONVERSATION" as any,
      key: "confidential_note",
      content: JSON.stringify({ secret: "Parent 1 private child note" }),
      isolateByActor: true,
    });
    const parent1Memories = await WorkforceMemoryManager.getMemories({
      context: parent1WfCtx,
      scope: "CONVERSATION" as any,
      keys: ["confidential_note"],
      isolateByActor: true,
    });
    const parent2Memories = await WorkforceMemoryManager.getMemories({
      context: parent2WfCtx,
      scope: "CONVERSATION" as any,
      keys: ["confidential_note"],
      isolateByActor: true,
    });
    const studentMemories = await WorkforceMemoryManager.getMemories({
      context: studentWfCtx,
      scope: "CONVERSATION" as any,
      keys: ["confidential_note"],
      isolateByActor: true,
    });
    recordResult(
      "SECURITY",
      "SEC5",
      "Actor & Role Isolation in WorkforceMemoryManager",
      Boolean(
        parent1Memories.length === 1 &&
          parent2Memories.length === 0 &&
          studentMemories.length === 0,
      ),
      `OwnerRead=${parent1Memories.length}, OtherParentRead=${parent2Memories.length}, StudentRead=${studentMemories.length}`,
    );

    console.log("\n================================================================================");
    console.log(`🎉 ALL ${results.length}/${results.length} MANDATORY E2E SCENARIOS PASSED SUCCESSFULLY!`);
    console.log("================================================================================\n");
  } finally {
    // Clean up test tenant data
    console.log("🧹 Cleaning up E2E test records...");
    if (companyId) {
      await prisma.activityAssignment.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.activity.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.activityType.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.courseAssignmentQuestion.deleteMany({ where: { assignment: { companyId } } }).catch(() => {});
      await prisma.courseAssignment.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.examQuestion.deleteMany({ where: { exam: { companyId } } }).catch(() => {});
      await prisma.exam.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.lesson.deleteMany({ where: { module: { companyId } } }).catch(() => {});
      await prisma.module.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.courseEnrollment.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.courseEducatorAssignment.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.courseAcademicLevel.deleteMany({ where: { course: { companyId } } }).catch(() => {});
      await prisma.educatorAcademicLevelAssignment.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.studentAcademicLevel.deleteMany({ where: { student: { companyId } } }).catch(() => {});
      await prisma.grade.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.attendanceRecord.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.course.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.schoolFeePaymentLink.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.studentFeeRecord.deleteMany({ where: { student: { companyId } } }).catch(() => {});
      await prisma.announcement.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.student.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.parent.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.educator.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.classroom.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.academicLevel.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.generatedDocumentLog.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.aIAgentApproval.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.aIAgentTask.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.aIAgentMemory.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.aIAgent.deleteMany({ where: { companyId } }).catch(() => {});
      await (prisma as any).aIActivityLog?.deleteMany?.({ where: { companyId } }).catch(() => {});
      await prisma.user.deleteMany({ where: { companyId } }).catch(() => {});
      await prisma.company.deleteMany({ where: { id: { in: [companyId, otherCompanyId].filter(Boolean) } } }).catch(() => {});
    }
    console.log("✅ Cleanup complete.");
  }
}

runSuite()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error("❌ E2E Test Suite Failed:", err);
    process.exit(1);
  });
