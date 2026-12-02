import { NextRequest } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { EmailUsageEngine } from "@/lib/email/usage/emailUsageEngine";

const updatePolicySchema = z.object({
  monetizationEnabled: z.boolean().optional(),
  defaultFreeAllowance: z.number().int().min(0).max(1000000).optional(),
  freeAllowanceResetFrequency: z.enum(["NEVER", "MONTHLY", "YEARLY"]).optional(),
  freeAllowanceExpires: z.boolean().optional(),
  defaultPaidExpiryMode: z.enum(["END_OF_MONTH", "FIXED_DAYS", "NEVER"]).optional(),
  defaultPaidExpiryDays: z.number().int().min(1).max(3650).nullable().optional(),
  categoryPolicies: z
    .record(
      z.string(),
      z.enum(["METERED", "PROTECTED_PLATFORM_FUNDED", "PROTECTED_FREE"])
    )
    .optional(),
  warningThresholds: z.array(z.number().int().min(1).max(100)).optional(),
  lowPaidCreditThreshold: z.number().int().min(0).max(100000).optional(),
  defaultDailySendLimit: z.number().int().min(1).max(1000000).optional(),
  defaultMonthlySendLimit: z.number().int().min(1).max(10000000).optional(),
});

export const GET = withApiHandler(
  async () => {
    const policy = await EmailUsageEngine.getPolicy();
    return formatResponse(true, policy, "Email usage policy retrieved");
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  }
);

export const PUT = withApiHandler(
  async (req: NextRequest, context) => {
    const parsed = await parseJsonBody(req, updatePolicySchema);
    if (!parsed.success) return parsed.response;

    const updated = await EmailUsageEngine.updatePolicy(
      parsed.data,
      context.user!.id
    );
    return formatResponse(true, updated, "Email usage policy updated");
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  }
);
