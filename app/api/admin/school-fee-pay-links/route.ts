import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import crypto from "crypto";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// =========================================================================
// GET: List School Fee Payment Links
// =========================================================================
export const GET = withApiHandler(
  async (request: NextRequest, context: any) => {
    const { searchParams } = new URL(request.url);
    const companyId = context.companyId;
    const studentId = searchParams.get("studentId");
    const studentFeeRecordId = searchParams.get("studentFeeRecordId");
    const status = searchParams.get("status");

    if (!companyId) {
      return formatResponse(false, null, "companyId is required", 400);
    }

    const where: any = { companyId };
    if (studentId) where.studentId = studentId;
    if (studentFeeRecordId) where.studentFeeRecordId = studentFeeRecordId;
    if (status && status !== "ALL") where.status = status;

    const links = await prisma.schoolFeePaymentLink.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    // Populate student information for each link
    const studentIds: string[] = Array.from(new Set(links.map((l: any) => l.studentId as string)));
    const students = await prisma.student.findMany({
      where: { id: { in: studentIds } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        admissionNumber: true,
        currentClass: true,
        phone: true,
        contactEmail: true,
      },
    });

    const studentMap = new Map(students.map((s) => [s.id, s]));

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://salesmanpro.store";

    const formatted = links.map((link: any) => {
      const student = studentMap.get(link.studentId);
      const studentName = student
        ? `${student.firstName} ${student.lastName}`.trim()
        : "Student";

      return {
        ...link,
        studentName,
        admissionNumber: student?.admissionNumber || "N/A",
        currentClass: student?.currentClass || "Unassigned",
        studentPhone: student?.phone || null,
        paymentUrl: `${baseUrl}/pay/fee/${link.code}`,
      };
    });

    return formatResponse(
      true,
      formatted,
      "School fee payment links retrieved successfully",
      200,
    );
  },
  { requireAuth: true, requiredPermissions: ["finance.view", "finance.transactions", "school.manage"], companyRecords: { studentId: "student", studentFeeRecordId: "studentFeeRecord", studentIds: "student" } },
);

// =========================================================================
// POST: Generate a Secure School Fee Direct Payment Link
// =========================================================================
export const POST = withApiHandler(
  async (request: NextRequest, context: any) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const companyId = context.companyId;
    const {
      studentFeeRecordId,
      allowPartial = true,
      minimumAmount = 100,
      expiresInDays = 30,
      title,
      notes,
    } = body;

    if (!companyId || !studentFeeRecordId) {
      return formatResponse(
        false,
        null,
        "companyId and studentFeeRecordId are required.",
        400,
      );
    }

    // 1. Locate and validate student fee record
    const feeRecord = await prisma.studentFeeRecord.findUnique({
      where: { id: studentFeeRecordId },
      include: {
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            admissionNumber: true,
            currentClass: true,
            companyId: true,
          },
        },
      },
    });

    if (!feeRecord) {
      return formatResponse(false, null, "Student fee record not found.", 404);
    }

    if (feeRecord.student.companyId !== companyId) {
      return formatResponse(
        false,
        null,
        "Unauthorized: Record belongs to another school.",
        403,
      );
    }

    // 2. Compute current outstanding balance
    const appliedItems = (feeRecord.appliedFeeItems as any[]) || [];
    const totalDue = appliedItems.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0,
    );
    const amountPaid = feeRecord.amountPaid || 0;
    const balance = Math.max(0, totalDue - amountPaid);

    if (balance <= 0) {
      return formatResponse(
        false,
        null,
        "This fee invoice has already been fully paid.",
        400,
      );
    }

    // 3. Generate unpredictable cryptographic token
    const randomSuffix = crypto.randomBytes(8).toString("hex");
    const code = `fee_${feeRecord.academicYear.replace(/[^a-zA-Z0-9]/g, "")}_${randomSuffix}`;

    // 4. Calculate expiry date
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + Number(expiresInDays || 30));

    const studentFullName = `${feeRecord.student.firstName} ${feeRecord.student.lastName}`.trim();
    const defaultTitle = `${studentFullName} - ${feeRecord.term} ${feeRecord.academicYear} Tuition & Fees`;

    // 5. Persist SchoolFeePaymentLink in database
    const paymentLink = await prisma.schoolFeePaymentLink.create({
      data: {
        code,
        companyId,
        studentFeeRecordId: feeRecord.id,
        studentId: feeRecord.student.id,
        academicYear: feeRecord.academicYear,
        term: feeRecord.term,
        title: title || defaultTitle,
        amountDue: balance,
        allowPartial: Boolean(allowPartial),
        minimumAmount: Number(minimumAmount) || 100,
        currency: "KES",
        status: "ACTIVE",
        expiresAt,
        notes: notes || "Direct online school fee payment",
        creatorId: context.user?.id || null,
      },
    });

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://salesmanpro.store";
    const paymentUrl = `${baseUrl}/pay/fee/${code}`;

    return formatResponse(
      true,
      {
        ...paymentLink,
        paymentUrl,
        studentName: studentFullName,
        admissionNumber: feeRecord.student.admissionNumber,
        totalDue,
        amountPaid,
        balance,
      },
      "Direct fee payment link created successfully",
      201,
    );
  },
  { requireAuth: true, requiredPermissions: ["finance.transactions"], companyRecords: { studentId: "student", studentFeeRecordId: "studentFeeRecord", studentIds: "student" } },
);

