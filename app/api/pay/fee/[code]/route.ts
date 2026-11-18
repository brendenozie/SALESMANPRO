import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { rateLimitAsync, TIER_LIMITS } from "@/lib/rate-limit";
import { getAuthSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: { code: string } },
) {
  const session = await getAuthSession().catch(() => null);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const allowed = await rateLimitAsync(
    `fee_link_get:${ip}`,
    TIER_LIMITS.standard.limit,
    TIER_LIMITS.standard.windowMs,
  );
  if (!allowed) {
    return formatResponse(false, null, "Too many requests. Please try again shortly.", 429);
  }

  const { code } = params;

  if (!code) {
    return formatResponse(false, null, "Payment link code is required", 400);
  }

  try {
    const paymentLink = await prisma.schoolFeePaymentLink.findUnique({
      where: { code },
    });

    if (!paymentLink) {
      return formatResponse(
        false,
        null,
        "School fee payment link not found or has been revoked.",
        404,
      );
    }

    // Check expiration
    if (paymentLink.expiresAt && new Date() > new Date(paymentLink.expiresAt)) {
      return formatResponse(
        false,
        { expired: true },
        "This payment link has expired. Please contact the school bursar for a new payment link.",
        410,
      );
    }

    // Increment visit count asynchronously
    prisma.schoolFeePaymentLink
      .update({
        where: { id: paymentLink.id },
        data: { visitCount: { increment: 1 } },
      })
      .catch(() => {});

    // Fetch related records
    const [feeRecord, student, company, paymentSettings] = await Promise.all([
      prisma.studentFeeRecord.findUnique({
        where: { id: paymentLink.studentFeeRecordId },
      }),
      prisma.student.findUnique({
        where: { id: paymentLink.studentId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNumber: true,
          currentClass: true,
          academicLevel: true,
        },
      }),
      prisma.company.findUnique({
        where: { id: paymentLink.companyId },
        select: {
          id: true,
          name: true,
          logoUrl: true,
          contactEmail: true,
          contactPhone: true,
          address: true,
          currency: true,
        },
      }),
      prisma.paymentSettings.findFirst({
        where: { company: { id: paymentLink.companyId } },
        select: {
          isMpesaEnabled: true,
          isPaystackEnabled: true,
          isStripeEnabled: true,
          mpesaShortcode: true,
        },
      }),
    ]);

    if (!feeRecord || !student || !company) {
      return formatResponse(
        false,
        null,
        "School or student record no longer available.",
        404,
      );
    }

    const appliedItems = (feeRecord.appliedFeeItems as any[]) || [];
    const totalDue = appliedItems.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0,
    );
    const amountPaid = feeRecord.amountPaid || 0;
    const balance = Math.max(0, totalDue - amountPaid);

    // M-Pesa Paybill / Till Number
    const paybillNumber =
      paymentSettings?.mpesaShortcode ||
      process.env.MPESA_SHORTCODE ||
      "882910";
    const accountReference =
      student.admissionNumber ||
      `ADM-${student.id.slice(-6).toUpperCase()}`;

    const studentFullName = `${student.firstName} ${student.lastName}`.trim();

    return formatResponse(
      true,
      {
        linkId: paymentLink.id,
        code: paymentLink.code,
        status: balance <= 0 ? "PAID" : paymentLink.status,
        allowPartial: paymentLink.allowPartial,
        minimumAmount: paymentLink.minimumAmount || 100,
        currency: paymentLink.currency || company.currency || "KES",
        academicYear: paymentLink.academicYear,
        term: paymentLink.term,
        title: paymentLink.title,
        school: {
          id: company.id,
          name: company.name,
          logo: company.logoUrl,
          phone: company.contactPhone,
          email: company.contactEmail,
          address: company.address,
        },
        student: {
          id: student.id,
          name: studentFullName,
          admissionNumber: student.admissionNumber,
          currentClass: student.currentClass || "Standard",
        },
        invoice: {
          id: feeRecord.id,
          invoiceNumber: feeRecord.invoiceNumber || `INV-${feeRecord.academicYear}-${student.admissionNumber}`,
          dueDate: feeRecord.dueDate,
          totalDue,
          amountPaid,
          balance,
          items: appliedItems.map((item) => ({
            name: item.name,
            amount: Number(item.amount) || 0,
            description: item.description || null,
          })),
        },
        paymentGateways: {
          mpesa: {
            enabled: true,
            paybillNumber,
            accountReference,
          },
          paystack: {
            enabled: Boolean(paymentSettings?.isPaystackEnabled),
          },
          card: {
            enabled: Boolean(paymentSettings?.isStripeEnabled || paymentSettings?.isPaystackEnabled),
          },
        },
      },
      "Checkout details retrieved successfully",
      200,
    );
  } catch (error: any) {
    console.error("[PUBLIC_FEE_CHECKOUT_ERROR]", error);
    return formatResponse(
      false,
      null,
      "Failed to load checkout details. Please try again later.",
      500,
    );
  }
}

