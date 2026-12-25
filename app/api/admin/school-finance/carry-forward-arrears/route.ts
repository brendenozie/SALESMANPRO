import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { carryForwardTermlyArrears } from "@/lib/school/ancillaryBillingService";

    const carryForwardSchema = z.object({
      fromTerm: z.string().trim().min(1, "fromTerm is required"),
      toTerm: z.string().trim().min(1, "toTerm is required"),
      academicYear: z.string().trim().optional(),
    });

    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed = await parseJsonBody(req, carryForwardSchema);
          if (!parsed.success) {
      return parsed.response;
    }

            const { fromTerm, toTerm, academicYear } = parsed.data;

            const result = await carryForwardTermlyArrears({
              companyId,
              fromTerm,
              toTerm,
              academicYear: academicYear || "2026",
            });

            return NextResponse.json({
              success: true,
              message: `Carried forward prior arrears for ${result.carriedCount} learners (Total: KES ${result.totalArrearsCarried.toLocaleString()}).`,
              data: result,
            });
          } catch (error: any) {
            console.error("[CARRY_FORWARD_ARREARS_ERROR]", error);
            return NextResponse.json(
        { success: false, message: "Failed to carry forward arrears" },
              { status: 500 }
            );
          }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"] }
);
