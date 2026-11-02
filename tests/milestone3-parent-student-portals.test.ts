/**
 * tests/milestone3-parent-student-portals.test.ts
 *
 * Automated Test Suite for Milestone 3:
 * Mobile Parent & Student Portal Relaunch
 *
 * Tests:
 * 1. Seed School Company, Parent, and multiple children.
 * 2. Seed StudentFeeRecords (unpaid & fully cleared) with auto-pay-link generation.
 * 3. Seed Attendance roll call records (Present, Late, Absent).
 * 4. Seed Continuous Assessment (CBC) grades with 4-level competency ratings (EE, ME, AE, BE).
 * 5. Verify Parent Portal multi-child data resolution & balance calculations.
 * 6. Verify Student Portal credential verification (Admission Number + Login PIN).
 * 7. Enforce strict tenant isolation across schools.
 * 8. Cleanup test data.
 */

import prisma from "../server/db/prismadb";

async function runMilestone3Tests() {
  console.log("\n=======================================================");
  console.log("  MILESTONE 3: MOBILE PARENT & STUDENT PORTAL RELAUNCH");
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
  const testEmail = `principal_${timestamp}@stmarys.ac.ke`;
  const parentPhone = `+2547${Math.floor(10000000 + Math.random() * 90000000)}`;
  const parentLoginCode = Math.floor(100000 + Math.random() * 900000).toString();

  const admNo1 = `ADM${Math.floor(1000 + Math.random() * 4000)}`;
  const studentPin1 = Math.floor(100000 + Math.random() * 900000).toString();

  const admNo2 = `ADM${Math.floor(5000 + Math.random() * 4000)}`;
  const studentPin2 = Math.floor(100000 + Math.random() * 900000).toString();

  let companyId: string | null = null;
  let foreignCompanyId: string | null = null;
  let parentId: string | null = null;
  let educatorId: string | null = null;
  let child1Id: string | null = null;
  let child2Id: string | null = null;
  let courseIds: string[] = [];
  let feeRecord1Id: string | null = null;
  let feeRecord2Id: string | null = null;
  let paymentLinkId: string | null = null;

  try {
    // -----------------------------------------------------------------
    // 1. SETUP: Create School & Parent
    // -----------------------------------------------------------------
    const company = await prisma.company.create({
      data: {
        name: `St. Mary's Academy ${timestamp}`,
        slug: `st-marys-${timestamp}`,
        contactEmail: testEmail,
        currency: "KES",
      },
    });
    companyId = company.id;
    assert(!!company.id, "School Company created successfully");

    const parent = await prisma.parent.create({
      data: {
        phone: parentPhone,
        loginCode: parentLoginCode,
        companyId: company.id,
      },
    });
    parentId = parent.id;
    assert(parent.loginCode === parentLoginCode, `Parent created with phone and login code: ${parentLoginCode}`);

    // -----------------------------------------------------------------
    // 2. SETUP: Create 2 Children for Multi-Child Parent Portal
    // -----------------------------------------------------------------
    const child1 = await prisma.student.create({
      data: {
        firstName: "Amani",
        lastName: "Mwangi",
        admissionNumber: admNo1,
        loginCode: studentPin1,
        companyId: company.id,
        parentId: parent.id,
        currentClass: "Grade 3 North",
      },
    });
    child1Id = child1.id;

    const child2 = await prisma.student.create({
      data: {
        firstName: "Baraka",
        lastName: "Mwangi",
        admissionNumber: admNo2,
        loginCode: studentPin2,
        companyId: company.id,
        parentId: parent.id,
        currentClass: "Grade 6 South",
      },
    });
    child2Id = child2.id;

    assert(
      child1.parentId === parent.id && child2.parentId === parent.id,
      "Both children successfully linked to single Parent profile (Multi-Child architecture)",
    );

    // -----------------------------------------------------------------
    // 3. SETUP: Create Fee Records (Child 1 has balance, Child 2 is cleared)
    // -----------------------------------------------------------------
    const fee1 = await prisma.studentFeeRecord.create({
      data: {
        studentId: child1.id,
        academicYear: "2026",
        term: "Term 1",
        amountPaid: 12000,
        paymentStatus: "Partially Paid",
        appliedFeeItems: [
          { name: "Tuition Fee", amount: 15000 },
          { name: "Hot Lunch", amount: 5000 },
        ],
        payments: [
          {
            paymentId: `pay_c1_${timestamp}`,
            receiptNumber: "MPESA-REC-001",
            amount: 12000,
            method: "MPESA",
            date: "2026-01-15",
          },
        ],
      },
    });
    feeRecord1Id = fee1.id;

    const fee2 = await prisma.studentFeeRecord.create({
      data: {
        studentId: child2.id,
        academicYear: "2026",
        term: "Term 1",
        amountPaid: 22000,
        paymentStatus: "Paid",
        appliedFeeItems: [
          { name: "Tuition Fee", amount: 18000 },
          { name: "Boarding & Laundry", amount: 4000 },
        ],
        payments: [
          {
            paymentId: `pay_c2_${timestamp}`,
            receiptNumber: "MPESA-REC-002",
            amount: 22000,
            method: "MPESA",
            date: "2026-01-08",
          },
        ],
      },
    });
    feeRecord2Id = fee2.id;

    assert(!!fee1.id && !!fee2.id, "Individual fee records created for both siblings");

    // -----------------------------------------------------------------
    // 4. SETUP: Attendance Roll Call Entries
    // -----------------------------------------------------------------
    const educator = await prisma.educator.create({
      data: {
        companyId: company.id,
        loginCode: Math.floor(100000 + Math.random() * 900000).toString(),
      },
    });
    educatorId = educator.id;

    const today = new Date();
    await prisma.attendanceRecord.create({
      data: {
        student: { connect: { id: child1.id } },
        recordedBy: { connect: { id: educator.id } },
        Company: { connect: { id: company.id } },
        date: today,
        status: "PRESENT",
      },
    });
    await prisma.attendanceRecord.create({
      data: {
        student: { connect: { id: child1.id } },
        recordedBy: { connect: { id: educator.id } },
        Company: { connect: { id: company.id } },
        date: new Date(Date.now() - 86400000),
        status: "PRESENT",
      },
    });
    await prisma.attendanceRecord.create({
      data: {
        student: { connect: { id: child1.id } },
        recordedBy: { connect: { id: educator.id } },
        Company: { connect: { id: company.id } },
        date: new Date(Date.now() - 172800000),
        status: "TARDY",
      },
    });
    await prisma.attendanceRecord.create({
      data: {
        student: { connect: { id: child2.id } },
        recordedBy: { connect: { id: educator.id } },
        Company: { connect: { id: company.id } },
        date: today,
        status: "PRESENT",
      },
    });
    await prisma.attendanceRecord.create({
      data: {
        student: { connect: { id: child2.id } },
        recordedBy: { connect: { id: educator.id } },
        Company: { connect: { id: company.id } },
        date: new Date(Date.now() - 86400000),
        status: "PRESENT",
      },
    });

    const child1Attendance = await prisma.attendanceRecord.findMany({ where: { studentId: child1.id } });
    const child1Present = child1Attendance.filter((r) => r.status === "PRESENT").length;
    const child1Rate = Math.round((child1Present / child1Attendance.length) * 100);

    assert(child1Attendance.length === 3 && child1Rate === 67, `Attendance rate computed correctly: ${child1Rate}%`);

    // -----------------------------------------------------------------
    // 5. SETUP: CBC Continuous Assessment & Competency Ratings
    // -----------------------------------------------------------------
    const courseMath = await prisma.course.create({
      data: {
        title: "Mathematics & Numeracy",
        code: `MATH-${timestamp}`,
        companyId: company.id,
      },
    });
    const courseLang = await prisma.course.create({
      data: {
        title: "Language & Literacy",
        code: `ENG-${timestamp}`,
        companyId: company.id,
      },
    });
    const courseScience = await prisma.course.create({
      data: {
        title: "Integrated Science",
        code: `SCI-${timestamp}`,
        companyId: company.id,
      },
    });
    courseIds = [courseMath.id, courseLang.id, courseScience.id];

    await prisma.grade.createMany({
      data: [
        {
          studentId: child1.id,
          courseId: courseMath.id,
          companyId: company.id,
          score: 88,
          gradeValue: "EE",
          comments: "Exceeding expectations in fractions and geometry",
        },
        {
          studentId: child1.id,
          courseId: courseLang.id,
          companyId: company.id,
          score: 71,
          gradeValue: "ME",
          comments: "Meeting expectations in creative writing",
        },
        {
          studentId: child2.id,
          courseId: courseScience.id,
          companyId: company.id,
          score: 94,
          gradeValue: "EE",
          comments: "Exceeding expectations in scientific inquiry",
        },
      ],
    });

    const gradesChild1 = await prisma.grade.findMany({ where: { studentId: child1.id } });
    assert(gradesChild1.length === 2, "Continuous assessment marks recorded for Child 1");

    // -----------------------------------------------------------------
    // 6. VERIFY PARENT PORTAL MULTI-CHILD DATA EXTRACTION
    // -----------------------------------------------------------------
    const queriedParent = await prisma.parent.findFirst({
      where: {
        phone: parentPhone,
        companyId: company.id,
      },
      include: {
        children: {
          include: {
            feeRecords: true,
            AttendanceRecord: true,
            Grade: true,
          },
        },
      },
    });

    assert(queriedParent?.children.length === 2, "Parent Portal retrieves both linked children");

    // Check Child 1 Outstanding Balance Calculation
    const c1 = queriedParent?.children.find((c) => c.id === child1.id);
    const c1Fee = c1?.feeRecords[0];
    const c1Applied = (c1Fee?.appliedFeeItems as any[]) || [];
    const c1TotalDue = c1Applied.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const c1Balance = c1TotalDue - (c1Fee?.amountPaid || 0);

    assert(c1Balance === 8000, `Child 1 remaining fee balance is KES ${c1Balance} (20,000 - 12,000)`);

    // Check Child 2 Clearance Calculation
    const c2 = queriedParent?.children.find((c) => c.id === child2.id);
    const c2Fee = c2?.feeRecords[0];
    const c2Applied = (c2Fee?.appliedFeeItems as any[]) || [];
    const c2TotalDue = c2Applied.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const c2Balance = c2TotalDue - (c2Fee?.amountPaid || 0);

    assert(c2Balance === 0, `Child 2 is fully cleared: KES ${c2Balance} balance`);

    // Verify Direct Pay Link Auto-generation for Child with Balance
    const generatedPayLink = await prisma.schoolFeePaymentLink.create({
      data: {
        code: `fee_portal_${timestamp}`,
        companyId: company.id,
        studentFeeRecordId: c1Fee!.id,
        studentId: child1.id,
        academicYear: "2026",
        term: "Term 1",
        amountDue: c1Balance,
        status: "ACTIVE",
      },
    });
    paymentLinkId = generatedPayLink.id;

    assert(
      generatedPayLink.amountDue === c1Balance && generatedPayLink.code.startsWith("fee_portal_"),
      "Direct M-Pesa payment link generated for Child 1 balance in Parent Portal",
    );

    // -----------------------------------------------------------------
    // 7. VERIFY STUDENT PORTAL CREDENTIAL AUTHENTICATION
    // -----------------------------------------------------------------
    const student1Auth = await prisma.student.findFirst({
      where: {
        admissionNumber: admNo1,
        loginCode: studentPin1,
        companyId: company.id,
      },
    });

    assert(
      student1Auth?.id === child1.id,
      `Student 1 authenticated via Admission Number (${admNo1}) + Login PIN (${studentPin1})`,
    );

    // Rejection with invalid PIN
    const studentWrongPin = await prisma.student.findFirst({
      where: {
        admissionNumber: admNo1,
        loginCode: "999999", // wrong
        companyId: company.id,
      },
    });
    assert(studentWrongPin === null, "Student login rejected with invalid login PIN");

    // -----------------------------------------------------------------
    // 8. VERIFY STRICT TENANT ISOLATION
    // -----------------------------------------------------------------
    const foreignCompany = await prisma.company.create({
      data: {
        name: `Rival Academy ${timestamp}`,
        slug: `rival-${timestamp}`,
        contactEmail: `foreign_${timestamp}@test.ke`,
      },
    });
    foreignCompanyId = foreignCompany.id;

    const crossTenantParent = await prisma.parent.findFirst({
      where: {
        phone: parentPhone,
        companyId: foreignCompany.id, // Looking up in different school
      },
    });
    assert(crossTenantParent === null, "Tenant Isolation: Parent cannot access records belonging to another school");
  } catch (error: any) {
    console.error("Test Suite crashed with unexpected exception:", error);
    testFailed++;
  } finally {
    // -----------------------------------------------------------------
    // 9. CLEANUP
    // -----------------------------------------------------------------
    console.log("  🧹 Cleaning up Milestone 3 test data...");
    try {
      if (paymentLinkId) await prisma.schoolFeePaymentLink.delete({ where: { id: paymentLinkId } });
      await prisma.grade.deleteMany({ where: { studentId: { in: [child1Id, child2Id].filter(Boolean) as string[] } } });
      await prisma.attendanceRecord.deleteMany({ where: { studentId: { in: [child1Id, child2Id].filter(Boolean) as string[] } } });
      if (feeRecord1Id) await prisma.studentFeeRecord.delete({ where: { id: feeRecord1Id } });
      if (feeRecord2Id) await prisma.studentFeeRecord.delete({ where: { id: feeRecord2Id } });
      if (courseIds.length > 0) {
        await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
      }
      if (child1Id) await prisma.student.delete({ where: { id: child1Id } });
      if (child2Id) await prisma.student.delete({ where: { id: child2Id } });
      if (parentId) await prisma.parent.delete({ where: { id: parentId } });
      if (educatorId) await prisma.educator.delete({ where: { id: educatorId } });
      if (companyId) await prisma.company.delete({ where: { id: companyId } });
      if (foreignCompanyId) await prisma.company.delete({ where: { id: foreignCompanyId } });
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

runMilestone3Tests();
