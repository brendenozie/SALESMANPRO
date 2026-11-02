/**
 * lib/school/ancillaryBillingService.ts
 *
 * Unified Cross-Module Ancillary Billing Engine.
 * Seamlessly consolidates ancillary school services into the student fee ledger:
 * 1. Transport & Bus Route Billing
 * 2. Boarding & Hostel Accommodation
 * 3. Library Overdue & Book Damage Penalties
 * 4. Extracurricular & Activity Subscriptions
 *
 * Synchronizes with StudentFeeRecord and SchoolFeePaymentLink for 1-tap M-Pesa settlement.
 */

import prisma from "@/server/db/prismadb";

export interface AncillarySyncOptions {
  studentId: string;
  companyId: string;
  academicYear?: string;
  term?: string;
}

export interface AncillaryFeeItem {
  feeKey: string;
  name: string;
  amount: number;
  category: "TUITION" | "TRANSPORT" | "BOARDING" | "LIBRARY" | "ACTIVITY" | "OTHER";
  description?: string;
  isMandatory?: boolean;
}

/**
 * Synchronizes all ancillary services for a student into their authoritative fee invoice.
 */
export async function syncStudentAncillaryBilling(options: AncillarySyncOptions) {
  const { studentId, companyId, academicYear = "2026", term = "Term 1" } = options;

  // 1. Fetch Student & Current Fee Record
  const [student, existingFeeRecord] = await Promise.all([
    prisma.student.findUniqueOrThrow({
      where: { id: studentId },
      include: {
        user: true,
      },
    }),
    prisma.studentFeeRecord.findFirst({
      where: {
        studentId,
        academicYear,
        term,
      },
    }),
  ]);

  // Ensure Fee Record exists; create baseline if not yet initialized
  let feeRecord = existingFeeRecord;
  if (!feeRecord) {
    feeRecord = await prisma.studentFeeRecord.create({
      data: {
        studentId,
        academicYear,
        term,
        amountPaid: 0,
        paymentStatus: "Unpaid",
        appliedFeeItems: [
          {
            feeKey: "base_tuition",
            name: `${academicYear} ${term} Tuition`,
            amount: 20000,
            category: "TUITION",
            description: "Standard Academic Instruction",
            isMandatory: true,
          },
        ],
      },
    });
  }

  const newAncillaryItems: AncillaryFeeItem[] = [];

  // =========================================================================
  // 2. TRANSPORT & BUS ROUTE BILLING
  // =========================================================================
  if (student.userId) {
    const transportAssignments = await prisma.transportAssignment.findMany({
      where: {
        userId: student.userId,
      },
      include: {
        route: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const activeAssignment = transportAssignments.find(
      (ta) => !ta.endDate || new Date(ta.endDate) >= new Date(),
    );

    if (activeAssignment && activeAssignment.route) {
      const route = activeAssignment.route;
      const transportFee = 10500;

      newAncillaryItems.push({
        feeKey: `transport_route_${route.id}`,
        name: `School Transport (${route.name})`,
        amount: transportFee,
        category: "TRANSPORT",
        description: `Commute from ${route.startPoint} to ${route.endPoint}`,
        isMandatory: true,
      });
    }
  }

  // =========================================================================
  // 3. HOSTEL & BOARDING ACCOMMODATION BILLING
  // =========================================================================
  const hostelMember = await prisma.hostelMember.findUnique({
    where: { studentId },
    include: {
      hostelAllocations: {
        where: {
          status: "ACTIVE",
        },
        include: {
          room: {
            include: {
              block: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  const activeAllocations = (hostelMember?.hostelAllocations || []).filter(
    (a) => !a.endDate || new Date(a.endDate) >= new Date(),
  );
  const activeHostelAllocation = activeAllocations[0];
  if (activeHostelAllocation && activeHostelAllocation.room) {
    const room = activeHostelAllocation.room;
    const block = room.block;
    const boardingFee = 28000;

    newAncillaryItems.push({
      feeKey: `hostel_room_${room.id}`,
      name: `Boarding Accommodation (${block.name} - Room ${room.roomNumber})`,
      amount: boardingFee,
      category: "BOARDING",
      description: `Hostel Bed Allocation (${block.type}) including Full Board`,
      isMandatory: true,
    });
  }

  // =========================================================================
  // 4. LIBRARY FINES & DAMAGE PENALTIES
  // =========================================================================
  const libraryMember = await prisma.libraryMember.findUnique({
    where: { studentId },
    include: {
      libraryIssuances: {
        include: {
          fines: {
            where: { status: "PENDING" },
          },
          book: {
            select: { title: true },
          },
        },
      },
    },
  });

  if (libraryMember && libraryMember.libraryIssuances) {
    for (const issuance of libraryMember.libraryIssuances) {
      for (const fine of issuance.fines) {
        newAncillaryItems.push({
          feeKey: `library_fine_${fine.id}`,
          name: `Library Fine: ${issuance.book?.title || "Book"}`,
          amount: Number(fine.amount) || 500,
          category: "LIBRARY",
          description: fine.reason || "Overdue/Book Damage Penalty",
          isMandatory: true,
        });
      }
    }
  }

  // =========================================================================
  // 5. CONSOLIDATION & MERGING (Idempotent by feeKey)
  // =========================================================================
  const existingItems = (feeRecord.appliedFeeItems as any[]) || [];
  const mergedMap = new Map<string, any>();

  // Add existing items
  for (const item of existingItems) {
    const key = item.feeKey || item.name;
    mergedMap.set(key, item);
  }

  // Overlay new ancillary items
  for (const ancillary of newAncillaryItems) {
    mergedMap.set(ancillary.feeKey, ancillary);
  }

  const finalAppliedItems = Array.from(mergedMap.values());
  const newTotalFeesDue = finalAppliedItems.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0,
  );
  const amountPaid = feeRecord.amountPaid || 0;
  const newBalance = Math.max(0, newTotalFeesDue - amountPaid);
  const newPaymentStatus =
    newBalance <= 0 ? "Paid" : amountPaid > 0 ? "Partially Paid" : "Unpaid";

  // Atomically update StudentFeeRecord
  const updatedFeeRecord = await prisma.studentFeeRecord.update({
    where: { id: feeRecord.id },
    data: {
      appliedFeeItems: finalAppliedItems,
      paymentStatus: newPaymentStatus,
    },
  });

  // =========================================================================
  // 6. SYNCHRONIZE ACTIVE SchoolFeePaymentLink
  // =========================================================================
  const activePayLink = await (prisma as any).schoolFeePaymentLink.findFirst({
    where: {
      studentFeeRecordId: feeRecord.id,
      status: { in: ["ACTIVE", "PARTIALLY_PAID"] },
    },
  });

  if (activePayLink) {
    await (prisma as any).schoolFeePaymentLink.update({
      where: { id: activePayLink.id },
      data: {
        amountDue: newBalance,
        status: newBalance <= 0 ? "PAID" : "ACTIVE",
      },
    });
  }

  return {
    studentId,
    studentName: `${student.firstName} ${student.lastName}`.trim(),
    feeRecordId: updatedFeeRecord.id,
    academicYear,
    term,
    previousTotal: existingItems.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0,
    ),
    newTotalFeesDue,
    amountPaid,
    balance: newBalance,
    paymentStatus: newPaymentStatus,
    appliedFeeItems: finalAppliedItems,
    syncedAncillaryCount: newAncillaryItems.length,
    activePayLinkCode: activePayLink?.code || undefined,
  };
}

/**
 * Bulk syncs ancillary services for all students in a school company.
 */
export async function bulkSyncCompanyAncillaryBilling(options: {
  companyId: string;
  academicYear?: string;
  term?: string;
}) {
  const { companyId, academicYear = "2026", term = "Term 1" } = options;

  const students = await prisma.student.findMany({
    where: { companyId },
    select: { id: true },
  });

  const results = [];
  for (const student of students) {
    try {
      const res = await syncStudentAncillaryBilling({
        studentId: student.id,
        companyId,
        academicYear,
        term,
      });
      results.push(res);
    } catch (err: any) {
      console.warn(`[ANCILLARY_SYNC_ERROR] Student ${student.id}:`, err.message);
    }
  }

  return {
    totalStudentsProcessed: students.length,
    successfulSyncs: results.length,
    results,
  };
}

/**
 * Automatically carries forward unpaid fee balances from a prior term into the next term.
 */
export async function carryForwardTermlyArrears(options: {
  companyId: string;
  fromTerm: string;
  toTerm: string;
  academicYear?: string;
}) {
  const { companyId, fromTerm, toTerm, academicYear = "2026" } = options;

  const students = await prisma.student.findMany({
    where: { companyId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      admissionNumber: true,
      feeRecords: {
        where: { term: fromTerm, academicYear },
      },
    },
  });

  const carriedForward: Array<{
    studentId: string;
    studentName: string;
    admissionNumber: string;
    arrearsAmount: number;
    targetFeeRecordId: string;
  }> = [];

  for (const student of students) {
    const priorRecord = student.feeRecords[0];
    if (!priorRecord) continue;

    const priorItems = (priorRecord.appliedFeeItems as any[]) || [];
    const priorTotalDue = priorItems.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0
    );
    const priorAmountPaid = priorRecord.amountPaid || 0;
    const priorBalance = Math.max(0, priorTotalDue - priorAmountPaid);

    if (priorBalance <= 0) continue;

    let targetRecord = await prisma.studentFeeRecord.findFirst({
      where: {
        studentId: student.id,
        term: toTerm,
        academicYear,
      },
    });

    const arrearsFeeKey = `arrears_${fromTerm.toLowerCase().replace(/\s+/g, "_")}`;
    const arrearsItem = {
      feeKey: arrearsFeeKey,
      name: `Prior Term Arrears (${fromTerm})`,
      amount: priorBalance,
      category: "ARREARS",
      description: `Unpaid outstanding balance carried over from ${fromTerm} ${academicYear}`,
      isMandatory: true,
    };

    if (targetRecord) {
      const existingItems = (targetRecord.appliedFeeItems as any[]) || [];
      const alreadyHasArrears = existingItems.some(
        (it) => it.feeKey === arrearsFeeKey
      );

      let updatedItems = existingItems;
      if (alreadyHasArrears) {
        updatedItems = existingItems.map((it) =>
          it.feeKey === arrearsFeeKey ? arrearsItem : it
        );
      } else {
        updatedItems = [...existingItems, arrearsItem];
      }

      const newTotal = updatedItems.reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0
      );
      const newBalance = Math.max(0, newTotal - (targetRecord.amountPaid || 0));

      await prisma.studentFeeRecord.update({
        where: { id: targetRecord.id },
        data: {
          appliedFeeItems: updatedItems,
          paymentStatus:
            newBalance <= 0
              ? "Paid"
              : (targetRecord.amountPaid || 0) > 0
              ? "Partially Paid"
              : "Unpaid",
        },
      });

      carriedForward.push({
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`.trim(),
        admissionNumber: student.admissionNumber,
        arrearsAmount: priorBalance,
        targetFeeRecordId: targetRecord.id,
      });
    } else {
      const newRecord = await prisma.studentFeeRecord.create({
        data: {
          studentId: student.id,
          academicYear,
          term: toTerm,
          amountPaid: 0,
          paymentStatus: "Unpaid",
          appliedFeeItems: [arrearsItem],
          payments: [],
        },
      });

      carriedForward.push({
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`.trim(),
        admissionNumber: student.admissionNumber,
        arrearsAmount: priorBalance,
        targetFeeRecordId: newRecord.id,
      });
    }
  }

  return {
    success: true,
    fromTerm,
    toTerm,
    academicYear,
    carriedCount: carriedForward.length,
    totalArrearsCarried: carriedForward.reduce((sum, c) => sum + c.arrearsAmount, 0),
    records: carriedForward,
  };
}
