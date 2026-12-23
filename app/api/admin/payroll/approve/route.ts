import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const approvePayrollSchema = z.object({
  isLocked: z.boolean(),
});

export const POST = withApiHandler(
  async (request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(request, approvePayrollSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { isLocked } = parsed.data;

      await prisma.company.update({
        where: { id: companyId },
        data: { payrollLocked: isLocked },
      });

      return formatResponse(
        true,
        {
          success: true,
          locked: isLocked,
          message: isLocked
            ? "Payroll locked for disbursement."
            : "Payroll unlocked for editing.",
        },
        `Payroll period has been ${isLocked ? "locked" : "unlocked"}.`,
        200
      );
    } catch (error) {
      console.error("[PAYROLL_APPROVE_ERROR]", error);
      return formatResponse(false, null, "Failed to update approval status", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["payroll.manage"] }
);
