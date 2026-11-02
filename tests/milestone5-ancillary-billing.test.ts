/**
 * tests/milestone5-ancillary-billing.test.ts
 *
 * Automated Test Suite for Milestone 5:
 * Cross-Module Ancillary Billing Engine (Transport, Boarding, Library)
 *
 * Tests:
 * 1. Seed School, User, Student, and Baseline Tuition Fee Record.
 * 2. Setup Transport Module (Vehicle, Route, Transport Assignment).
 * 3. Setup Boarding Module (Hostel Block, Room, Member, Active Allocation).
 * 4. Setup Library Module (Category, Book, Member, Issuance, Pending Fine).
 * 5. Execute syncStudentAncillaryBilling() and verify unified statement consolidation.
 * 6. Verify automatic synchronization with SchoolFeePaymentLink amountDue.
 * 7. Enforce strict idempotency (duplicate sync does not double-charge).
 * 8. Cleanup all test data.
 */

import prisma from "../server/db/prismadb";
import { syncStudentAncillaryBilling } from "../lib/school/ancillaryBillingService";

async function runMilestone5Tests() {
  console.log("\n=======================================================");
  console.log("  MILESTONE 5: CROSS-MODULE ANCILLARY BILLING ENGINE");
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
  let userId: string | null = null;
  let studentId: string | null = null;
  let feeRecordId: string | null = null;
  let paymentLinkId: string | null = null;
  let vehicleId: string | null = null;
  let routeId: string | null = null;
  let transportAssignmentId: string | null = null;
  let hostelBlockId: string | null = null;
  let hostelRoomId: string | null = null;
  let hostelMemberId: string | null = null;
  let hostelAllocationId: string | null = null;
  let libraryCategoryId: string | null = null;
  let libraryBookId: string | null = null;
  let libraryMemberId: string | null = null;
  let libraryIssuanceId: string | null = null;
  let libraryFineId: string | null = null;

  try {
    // -----------------------------------------------------------------
    // 1. SETUP: School, User, and Student
    // -----------------------------------------------------------------
    const company = await prisma.company.create({
      data: {
        name: `Highland Boarding Academy ${timestamp}`,
        slug: `highland-${timestamp}`,
        contactEmail: `bursar_${timestamp}@highland.sc.ke`,
        currency: "KES",
      },
    });
    companyId = company.id;

    const user = await prisma.user.create({
      data: {
        name: "Faith Wanjiku",
        email: `faith_${timestamp}@student.highland.sc.ke`,
        role: "STUDENT",
      },
    });
    userId = user.id;

    const student = await prisma.student.create({
      data: {
        firstName: "Faith",
        lastName: "Wanjiku",
        admissionNumber: `HBA${Math.floor(1000 + Math.random() * 9000)}`,
        loginCode: Math.floor(100000 + Math.random() * 900000).toString(),
        userId: user.id,
        companyId: company.id,
        currentClass: "Grade 7 JSS",
      },
    });
    studentId = student.id;

    assert(student.userId === user.id, "Student successfully linked to User account");

    // -----------------------------------------------------------------
    // 2. SETUP: Baseline Tuition Fee Record & Direct Pay Link
    // -----------------------------------------------------------------
    const baselineTuition = 20000;
    const feeRecord = await prisma.studentFeeRecord.create({
      data: {
        studentId: student.id,
        academicYear: "2026",
        term: "Term 1",
        amountPaid: 0,
        paymentStatus: "Unpaid",
        appliedFeeItems: [
          {
            feeKey: "base_tuition",
            name: "Term 1 2026 Base Tuition",
            amount: baselineTuition,
            category: "TUITION",
            description: "Standard Academic Instruction",
          },
        ],
      },
    });
    feeRecordId = feeRecord.id;

    const payLink = await prisma.schoolFeePaymentLink.create({
      data: {
        code: `fee_ancillary_${timestamp}`,
        companyId: company.id,
        studentFeeRecordId: feeRecord.id,
        studentId: student.id,
        academicYear: "2026",
        term: "Term 1",
        title: "Consolidated School Fees",
        amountDue: baselineTuition,
        status: "ACTIVE",
      },
    });
    paymentLinkId = payLink.id;

    assert(payLink.amountDue === baselineTuition, `Baseline payment link initialized at KES ${baselineTuition}`);

    // -----------------------------------------------------------------
    // 3. SETUP: Transport Module (Vehicle, Route, Assignment)
    // -----------------------------------------------------------------
    const vehicle = await prisma.transportVehicle.create({
      data: {
        registration: `KBZ ${Math.floor(100 + Math.random() * 900)}X`,
        make: "Isuzu",
        model: "NQR 33-Seater",
        type: "BUS",
        capacity: 33,
        companyId: company.id,
      },
    });
    vehicleId = vehicle.id;

    const route = await prisma.transportRoute.create({
      data: {
        name: "Route 4 - Westlands / Parklands Express",
        startPoint: "Westlands Mall",
        endPoint: "Highland Academy",
        companyId: company.id,
        vehicleId: vehicle.id,
      },
    });
    routeId = route.id;

    const transportAssignment = await prisma.transportAssignment.create({
      data: {
        userId: user.id,
        routeId: route.id,
        startDate: new Date(),
      },
    });
    transportAssignmentId = transportAssignment.id;

    assert(!!transportAssignment.id, "Transport Assignment created for student on Route 4");

    // -----------------------------------------------------------------
    // 4. SETUP: Boarding & Hostel Module (Block, Room, Member, Allocation)
    // -----------------------------------------------------------------
    const hostelBlock = await prisma.hostelBlock.create({
      data: {
        name: "Mount Kenya Hall",
        type: "GIRLS",
        companyId: company.id,
      },
    });
    hostelBlockId = hostelBlock.id;

    const hostelRoom = await prisma.hostelRoom.create({
      data: {
        blockId: hostelBlock.id,
        roomNumber: "208",
        type: "QUAD",
        capacity: 4,
      },
    });
    hostelRoomId = hostelRoom.id;

    const hostelMember = await prisma.hostelMember.create({
      data: {
        companyId: company.id,
        studentId: student.id,
        memberId: `HST-${timestamp.toString().slice(-6)}`,
        status: "ACTIVE",
      },
    });
    hostelMemberId = hostelMember.id;

    const hostelAllocation = await prisma.hostelAllocation.create({
      data: {
        roomId: hostelRoom.id,
        hostelMemberId: hostelMember.id,
        status: "ACTIVE",
        startDate: new Date(),
      },
    });
    hostelAllocationId = hostelAllocation.id;

    assert(!!hostelAllocation.id, "Active Hostel Bed Allocation created in Mount Kenya Hall");

    // -----------------------------------------------------------------
    // 5. SETUP: Library Module (Category, Book, Member, Fine)
    // -----------------------------------------------------------------
    const libCategory = await prisma.libraryCategory.create({
      data: {
        name: `Reference Texts ${timestamp}`,
        companyId: company.id,
      },
    });
    libraryCategoryId = libCategory.id;

    const libBook = await prisma.libraryBook.create({
      data: {
        title: "Concise Oxford English Dictionary",
        author: "Oxford Press",
        companyId: company.id,
        categoryId: libCategory.id,
      },
    });
    libraryBookId = libBook.id;

    const libMember = await prisma.libraryMember.create({
      data: {
        companyId: company.id,
        studentId: student.id,
        memberId: `LIB-${timestamp.toString().slice(-6)}`,
        status: "ACTIVE",
      },
    });
    libraryMemberId = libMember.id;

    const issuance = await prisma.libraryIssuance.create({
      data: {
        bookId: libBook.id,
        companyId: company.id,
        libraryMemberId: libMember.id,
        dueDate: new Date(Date.now() - 86400000 * 7), // 7 days overdue
        status: "ACTIVE",
      },
    });
    libraryIssuanceId = issuance.id;

    const fineAmount = 750;
    const libraryFine = await prisma.libraryFine.create({
      data: {
        issuanceId: issuance.id,
        amount: fineAmount,
        reason: "Overdue reference text book penalty",
        status: "PENDING",
      },
    });
    libraryFineId = libraryFine.id;

    assert(!!libraryFine.id, `Pending Library Fine of KES ${fineAmount} assessed on overdue text`);

    // -----------------------------------------------------------------
    // 6. EXECUTE ANCILLARY BILLING SYNCHRONIZATION
    // -----------------------------------------------------------------
    console.log("  ⚡ Executing syncStudentAncillaryBilling()...");
    const syncResult = await syncStudentAncillaryBilling({
      studentId: student.id,
      companyId: company.id,
      academicYear: "2026",
      term: "Term 1",
    });

    const expectedTransportFee = 10500;
    const expectedBoardingFee = 28000;
    const expectedLibraryFine = 750;
    const expectedTotalConsolidated =
      baselineTuition + expectedTransportFee + expectedBoardingFee + expectedLibraryFine; // 20000 + 10500 + 28000 + 750 = 59250

    assert(
      syncResult.syncedAncillaryCount === 3,
      `All 3 ancillary modules detected and synced: Transport, Boarding, and Library`,
    );

    assert(
      syncResult.newTotalFeesDue === expectedTotalConsolidated,
      `Consolidated Total Fees calculated correctly: KES ${syncResult.newTotalFeesDue.toLocaleString()} (Expected: KES ${expectedTotalConsolidated.toLocaleString()})`,
    );

    assert(
      syncResult.balance === expectedTotalConsolidated,
      `Outstanding balance updated to KES ${syncResult.balance.toLocaleString()}`,
    );

    // -----------------------------------------------------------------
    // 7. VERIFY DIRECT PAYMENT LINK SYNCHRONIZATION
    // -----------------------------------------------------------------
    const updatedPayLink = await prisma.schoolFeePaymentLink.findUnique({
      where: { id: payLink.id },
    });

    assert(
      updatedPayLink?.amountDue === expectedTotalConsolidated,
      `SchoolFeePaymentLink amountDue automatically synchronized to full consolidated balance (${updatedPayLink?.amountDue} === ${expectedTotalConsolidated})`,
    );

    // -----------------------------------------------------------------
    // 8. ENFORCE STRICT ANCILLARY IDEMPOTENCY
    // -----------------------------------------------------------------
    console.log("  ⚡ Re-running sync to test idempotency...");
    const reSyncResult = await syncStudentAncillaryBilling({
      studentId: student.id,
      companyId: company.id,
      academicYear: "2026",
      term: "Term 1",
    });

    assert(
      reSyncResult.newTotalFeesDue === expectedTotalConsolidated,
      `Idempotency verified: Re-syncing does not duplicate ancillary items (${reSyncResult.newTotalFeesDue} === ${expectedTotalConsolidated})`,
    );

    const checkFeeRecord = await prisma.studentFeeRecord.findUnique({
      where: { id: feeRecord.id },
    });
    const finalItems = (checkFeeRecord?.appliedFeeItems as any[]) || [];
    assert(
      finalItems.length === 4,
      `Exactly 4 itemized fee lines present: Base Tuition + Transport + Boarding + Library Fine`,
    );
  } catch (error: any) {
    console.error("Test Suite crashed with unexpected exception:", error);
    testFailed++;
  } finally {
    // -----------------------------------------------------------------
    // 9. CLEANUP
    // -----------------------------------------------------------------
    console.log("  🧹 Cleaning up Milestone 5 test data...");
    try {
      if (paymentLinkId) await prisma.schoolFeePaymentLink.delete({ where: { id: paymentLinkId } });
      if (feeRecordId) await prisma.studentFeeRecord.delete({ where: { id: feeRecordId } });
      if (libraryFineId) await prisma.libraryFine.delete({ where: { id: libraryFineId } });
      if (libraryIssuanceId) await prisma.libraryIssuance.delete({ where: { id: libraryIssuanceId } });
      if (libraryMemberId) await prisma.libraryMember.delete({ where: { id: libraryMemberId } });
      if (libraryBookId) await prisma.libraryBook.delete({ where: { id: libraryBookId } });
      if (libraryCategoryId) await prisma.libraryCategory.delete({ where: { id: libraryCategoryId } });
      if (hostelAllocationId) await prisma.hostelAllocation.delete({ where: { id: hostelAllocationId } });
      if (hostelMemberId) await prisma.hostelMember.delete({ where: { id: hostelMemberId } });
      if (hostelRoomId) await prisma.hostelRoom.delete({ where: { id: hostelRoomId } });
      if (hostelBlockId) await prisma.hostelBlock.delete({ where: { id: hostelBlockId } });
      if (transportAssignmentId) await prisma.transportAssignment.delete({ where: { id: transportAssignmentId } });
      if (routeId) await prisma.transportRoute.delete({ where: { id: routeId } });
      if (vehicleId) await prisma.transportVehicle.delete({ where: { id: vehicleId } });
      if (studentId) await prisma.student.delete({ where: { id: studentId } });
      if (userId) await prisma.user.delete({ where: { id: userId } });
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

runMilestone5Tests();
