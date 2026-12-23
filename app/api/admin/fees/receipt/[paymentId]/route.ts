import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { generateDocument } from "@/lib/documents/engine";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return NextResponse.json({ error: "Company ID is required" }, { status: 400 });
      }

      const resolvedParams = await context.params;
      const identifier = resolvedParams?.paymentId || resolvedParams?.recordId || "";
      if (!identifier) {
        return NextResponse.json({ error: "Identifier is required" }, { status: 400 });
      }

      const { searchParams } = new URL(req.url);
      const specificPaymentId = searchParams.get("paymentId") || undefined;
      const templateId = searchParams.get("templateId") || undefined;
      const isThermal = searchParams.get("thermal") === "true";
      const isDownload = searchParams.get("download") === "true";

      let feeRecord = isValidObjectId(identifier)
        ? await prisma.studentFeeRecord.findFirst({
            where: { id: identifier, student: { companyId } },
            include: {
              student: { select: { companyId: true } },
            },
          })
        : null;

      let resolvedPaymentId = specificPaymentId;

      if (!feeRecord) {
        const records = await prisma.studentFeeRecord.findMany({
          where: {
            student: { companyId },
            payments: {
              isEmpty: false,
            },
          },
          include: {
            student: { select: { companyId: true } },
          },
          take: 100,
        });

        const matched = records.find((r) =>
          (r.payments as any[]).some(
            (p) => p.paymentId === identifier || p.receiptNumber === identifier
          )
        );

        if (matched) {
          feeRecord = matched;
          resolvedPaymentId = identifier;
        }
      }

      if (!feeRecord) {
        return NextResponse.json({ error: "Fee payment record not found" }, { status: 404 });
      }

      const sourceId = resolvedPaymentId ? `${feeRecord.id}:${resolvedPaymentId}` : feeRecord.id;

      const result = await generateDocument({
        type: "STUDENT_FEE_RECEIPT",
        companyId,
        sourceId,
        templateId,
        pageSize: isThermal ? "THERMAL_80MM" : "A4",
      });

      const disposition = isDownload ? "attachment" : "inline";

      return new NextResponse(result.buffer as any, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `${disposition}; filename="${result.fileName}"`,
          "Cache-Control": "private, max-age=60",
        },
      });
    } catch (error) {
      console.error("Receipt PDF Error:", error);
      return NextResponse.json(
        { error: "Failed to generate fee receipt" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions", "school.manage"], companyRecords: { paymentId: "studentFeeRecord" } }
);
