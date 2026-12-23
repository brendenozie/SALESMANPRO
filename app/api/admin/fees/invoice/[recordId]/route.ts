import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { generateDocument } from "@/lib/documents/engine";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export const GET = withApiHandler(
  async (request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return NextResponse.json({ error: "Company ID is required" }, { status: 400 });
      }

      const resolvedParams = await context.params;
      const recordId = resolvedParams?.recordId;
      if (!recordId || !isValidObjectId(recordId)) {
        return NextResponse.json({ error: "Valid record ID is required" }, { status: 400 });
      }

      const { searchParams } = new URL(request.url);
      const templateId = searchParams.get("templateId") || undefined;
      const isDownload = searchParams.get("download") === "true";

      const record = await prisma.studentFeeRecord.findFirst({
        where: { id: recordId, student: { companyId } },
        select: {
          id: true,
          invoiceNumber: true,
          student: { select: { companyId: true } },
        },
      });

      if (!record) {
        return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
      }

      const result = await generateDocument({
        type: "STUDENT_FEE_INVOICE",
        companyId,
        sourceId: recordId,
        templateId,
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
      console.error("Invoice PDF Generation Error:", error);
      return NextResponse.json(
        { error: "Failed to generate school fee invoice" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions", "school.manage"], companyRecords: { recordId: "studentFeeRecord" } }
);
