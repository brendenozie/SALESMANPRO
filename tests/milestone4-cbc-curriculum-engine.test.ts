/**
 * tests/milestone4-cbc-curriculum-engine.test.ts
 *
 * Automated Test Suite for Milestone 4:
 * Kenyan CBC Assessment & Curriculum Engine
 *
 * Tests:
 * 1. 4-level competency rating mapper (EE, ME, AE, BE) boundary testing.
 * 2. KICD Learning Areas Matrix resolution across educational levels.
 * 3. Seed CBC test school, student, learning areas, grades, and attendance.
 * 4. Execute generateCbcReportCard() and verify full schema compliance.
 * 5. Verify core values assessment and teacher narrative generation.
 * 6. Verify financial clearance integration on the report card.
 * 7. Teardown and clean up test data.
 */

import prisma from "../server/db/prismadb";
import {
  scoreToCbcRating,
  getKicdLearningAreas,
  generateCbcReportCard,
  CBC_CORE_COMPETENCIES,
  CBC_CORE_VALUES,
} from "../lib/school/cbcEngine";

async function runMilestone4Tests() {
  console.log("\n=======================================================");
  console.log("  MILESTONE 4: KENYAN CBC ASSESSMENT & CURRICULUM ENGINE");
  console.log("=======================================================\n");

  let testPassed = 0;
  let testFailed = 0;

  function assert(condition: boolean, testName: string, details?: any) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      testPassed++;
    } else {
      console.error(`  ❌ FAIL: ${testName}`, details || "");
      testFailed++;
    }
  }

  const timestamp = Date.now();
  let companyId: string | null = null;
  let studentId: string | null = null;
  let educatorId: string | null = null;
  let courseIds: string[] = [];

  try {
    // -----------------------------------------------------------------
    // 1. CBC 4-LEVEL PERFORMANCE SCALE & RUBRIC BOUNDARY TESTS
    // -----------------------------------------------------------------
    const ratingEE = scoreToCbcRating(92);
    assert(
      ratingEE.code === "EE" && ratingEE.level === 4 && ratingEE.descriptor === "Exceeding Expectation",
      "Score 92% maps to EE (Level 4: Exceeding Expectation)",
    );

    const ratingME = scoreToCbcRating(74);
    assert(
      ratingME.code === "ME" && ratingME.level === 3 && ratingME.descriptor === "Meeting Expectation",
      "Score 74% maps to ME (Level 3: Meeting Expectation)",
    );

    const ratingAE = scoreToCbcRating(56);
    assert(
      ratingAE.code === "AE" && ratingAE.level === 2 && ratingAE.descriptor === "Approaching Expectation",
      "Score 56% maps to AE (Level 2: Approaching Expectation)",
    );

    const ratingBE = scoreToCbcRating(38);
    assert(
      ratingBE.code === "BE" && ratingBE.level === 1 && ratingBE.descriptor === "Below Expectation",
      "Score 38% maps to BE (Level 1: Below Expectation)",
    );

    // -----------------------------------------------------------------
    // 2. KICD LEARNING AREAS MATRIX BY EDUCATIONAL TIER
    // -----------------------------------------------------------------
    const ppAreas = getKicdLearningAreas("PP2 Blue");
    assert(ppAreas.length === 5, "Pre-Primary resolves 5 standard activity areas");

    const lowerPrimaryAreas = getKicdLearningAreas("Grade 2 East");
    assert(lowerPrimaryAreas.length === 8, "Lower Primary (Grade 1-3) resolves 8 standard areas");

    const upperPrimaryAreas = getKicdLearningAreas("Grade 5 West");
    assert(upperPrimaryAreas.length === 8, "Upper Primary (Grade 4-6) resolves 8 core areas");

    const jssAreas = getKicdLearningAreas("Grade 8 JSS");
    assert(jssAreas.length === 10, "Junior Secondary (Grade 7-9) resolves 10 standard learning areas");

    // Verify Core Competencies & National Values
    assert(CBC_CORE_COMPETENCIES.length === 7, "7 CBC Core Competencies defined according to KICD");
    assert(CBC_CORE_VALUES.length === 8, "8 Core National Values defined according to KICD");

    // -----------------------------------------------------------------
    // 3. SEED SCHOOL, STUDENT, LEARNING AREAS & ASSESSMENT GRADES
    // -----------------------------------------------------------------
    const company = await prisma.company.create({
      data: {
        name: `Nairobi Premier Academy ${timestamp}`,
        slug: `nairobi-premier-${timestamp}`,
        contactEmail: `headteacher_${timestamp}@npa.sc.ke`,
        currency: "KES",
      },
    });
    companyId = company.id;

    const student = await prisma.student.create({
      data: {
        firstName: "Makena",
        lastName: "Mutua",
        admissionNumber: `NPA${Math.floor(1000 + Math.random() * 9000)}`,
        loginCode: Math.floor(100000 + Math.random() * 900000).toString(),
        companyId: company.id,
        currentClass: "Grade 5 Alpha",
      },
    });
    studentId = student.id;

    const educator = await prisma.educator.create({
      data: {
        companyId: company.id,
        loginCode: Math.floor(100000 + Math.random() * 900000).toString(),
      },
    });
    educatorId = educator.id;

    const courseMath = await prisma.course.create({
      data: { title: "Mathematics", code: `MATH-${timestamp}`, companyId: company.id },
    });
    const courseScience = await prisma.course.create({
      data: { title: "Science and Technology", code: `SCI-${timestamp}`, companyId: company.id },
    });
    const courseArts = await prisma.course.create({
      data: { title: "Creative Arts and Sports", code: `ARTS-${timestamp}`, companyId: company.id },
    });
    courseIds = [courseMath.id, courseScience.id, courseArts.id];

    // Seed continuous assessment marks
    await prisma.grade.createMany({
      data: [
        {
          studentId: student.id,
          courseId: courseMath.id,
          companyId: company.id,
          score: 87,
          gradeValue: "EE",
          comments: "Exemplary proficiency in algebraic thinking and geometry.",
        },
        {
          studentId: student.id,
          courseId: courseScience.id,
          companyId: company.id,
          score: 72,
          gradeValue: "ME",
          comments: "Consistently demonstrates sound scientific inquiry skills.",
        },
        {
          studentId: student.id,
          courseId: courseArts.id,
          companyId: company.id,
          score: 93,
          gradeValue: "EE",
          comments: "Outstanding creative talent and team sportsmanship.",
        },
      ],
    });

    // Seed attendance roll calls
    await prisma.attendanceRecord.createMany({
      data: [
        { studentId: student.id, recordedById: educator.id, companyId: company.id, date: new Date(), status: "PRESENT" },
        { studentId: student.id, recordedById: educator.id, companyId: company.id, date: new Date(Date.now() - 86400000), status: "PRESENT" },
        { studentId: student.id, recordedById: educator.id, companyId: company.id, date: new Date(Date.now() - 172800000), status: "PRESENT" },
        { studentId: student.id, recordedById: educator.id, companyId: company.id, date: new Date(Date.now() - 259200000), status: "TARDY" },
      ],
    });

    // Seed cleared fee invoice
    await prisma.studentFeeRecord.create({
      data: {
        studentId: student.id,
        academicYear: "2026",
        term: "Term 1",
        amountPaid: 30000,
        paymentStatus: "Paid",
        appliedFeeItems: [
          { name: "Tuition Fee", amount: 25000 },
          { name: "Science Lab & Robotics", amount: 5000 },
        ],
      },
    });

    // -----------------------------------------------------------------
    // 4. EXECUTE CBC REPORT CARD ENGINE
    // -----------------------------------------------------------------
    const reportCard = await generateCbcReportCard(student.id, {
      companyId: company.id,
      academicYear: "2026",
      termName: "Term 1",
    });

    assert(reportCard.student.name === "Makena Mutua", "Report card correctly generated for Makena Mutua");
    assert(reportCard.learningAreaResults.length === 8, "Report Card includes all 8 Upper Primary learning areas");

    const mathResult = reportCard.learningAreaResults.find((a) => a.name === "Mathematics");
    assert(
      mathResult?.score === 87 && mathResult?.rating.code === "EE",
      `Mathematics evaluated as EE (Score: ${mathResult?.score}%)`,
    );

    const scienceResult = reportCard.learningAreaResults.find((a) => a.name.includes("Science"));
    assert(
      scienceResult?.score === 72 && scienceResult?.rating.code === "ME",
      `Science evaluated as ME (Score: ${scienceResult?.score}%)`,
    );

    // -----------------------------------------------------------------
    // 5. VERIFY OVERALL PERFORMANCE & ATTENDANCE
    // -----------------------------------------------------------------
    assert(
      ["EE", "ME"].includes(reportCard.overallRating.code),
      `Overall performance rating computed: ${reportCard.overallRating.descriptor} (${reportCard.overallRating.code})`,
    );

    assert(
      reportCard.attendanceSummary.totalDaysHeld === 4 && reportCard.attendanceSummary.daysAttended === 4 && reportCard.attendanceSummary.daysLate === 1,
      `Attendance summary aggregated correctly (4 days attended out of 4, one of them late, Rate: ${reportCard.attendanceSummary.attendanceRate}%)`,
    );

    assert(
      reportCard.feeClearanceStatus.isCleared === true,
      `Fee status endorsed on report card: "${reportCard.feeClearanceStatus.statusText}"`,
    );

    assert(
      reportCard.generalRemarks.classTeacher.length > 20 && reportCard.generalRemarks.headTeacher.length > 20,
      "Official narrative remarks generated for Class Teacher & Headteacher endorsement",
    );
  } catch (error: any) {
    console.error("Test Suite crashed with unexpected exception:", error);
    testFailed++;
  } finally {
    // -----------------------------------------------------------------
    // 6. CLEANUP
    // -----------------------------------------------------------------
    console.log("  🧹 Cleaning up Milestone 4 test data...");
    try {
      if (studentId) {
        await prisma.grade.deleteMany({ where: { studentId } });
        await prisma.attendanceRecord.deleteMany({ where: { studentId } });
        await prisma.studentFeeRecord.deleteMany({ where: { studentId } });
      }
      if (courseIds.length > 0) {
        await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
      }
      if (studentId) await prisma.student.delete({ where: { id: studentId } });
      if (educatorId) await prisma.educator.delete({ where: { id: educatorId } });
      if (companyId) await prisma.company.delete({ where: { id: companyId } });
      console.log("  🧹 Cleanup completed.");
    } catch (cleanupErr) {
      console.warn("Cleanup warning:", cleanupErr);
    }
  }

  console.log("\n=======================================================");
  console.log(`  TEST RESULTS: ${testPassed} PASSED, ${testFailed} FAILED`);
  console.log("=======================================================\n");

  if (testFailed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runMilestone4Tests();
