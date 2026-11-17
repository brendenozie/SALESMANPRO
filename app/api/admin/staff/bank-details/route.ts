import { cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const bankDetailsSchema = z.object({
  staffId: objectIdSchema,
  bankAccount: z.string().trim().regex(/^\d{8,12}$/, "Invalid Account Number format"),
  bankCode: z.string().trim().min(1, "Bank code is required"),
  bankName: z.string().optional(),
});

export const POST = withApiHandler(
  async (request: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return NextResponse.json({ error: "Authorized companyId required" }, { status: 400 });

      const parsed = await parseJsonBody(request, bankDetailsSchema);
      if (!parsed.success) return parsed.response;

      const { staffId, bankAccount, bankCode } = parsed.data;

      const existing = await prisma.staffProfile.findFirst({
        where: { id: staffId, companyId },
        select: { id: true },
      });
      if (!existing) return NextResponse.json({ error: "Staff profile not found" }, { status: 404 });

      const updated = await prisma.staffProfile.update({
        where: { id: existing.id },
        data: {
          bankAccount,
          bankCode,
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:bank-details:*`),
          cacheDel(`admin:bank-details:*`),
        ]);
      } catch (e) {}
      return NextResponse.json({ success: true, data: updated });
    } catch (error) {
      return NextResponse.json({ error: "Failed to save bank details" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);
