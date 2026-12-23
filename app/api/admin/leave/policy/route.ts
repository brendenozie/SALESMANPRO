import { cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";

const leavePolicySchema = z.object({
  policies: z
    .array(
      z.object({
        type: z.string().trim().min(1),
        days: z.coerce.number().int().min(0).max(365),
      }),
    )
    .min(1, "At least one policy is required"),
});

export const POST = withApiHandler(
  async (request: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return NextResponse.json({ error: "Authorized companyId required" }, { status: 400 });

      const parsed = await parseJsonBody(request, leavePolicySchema);
      if (!parsed.success) return parsed.response;

      const updates = await Promise.all(
        parsed.data.policies.map((policy) =>
          prisma.leavePolicy.upsert({
            where: {
              companyId_leaveType: {
                companyId,
                leaveType: policy.type as any,
              },
            },
            update: { daysAllowed: policy.days },
            create: {
              companyId,
              leaveType: policy.type as any,
              daysAllowed: policy.days,
            },
          }),
        ),
      );

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:policy:*`),
          cacheDel(`admin:policy:*`),
        ]);
      } catch (e) {}
      return NextResponse.json({ success: true, updates });
    } catch (error) {
      return NextResponse.json({ error: "Failed to save policies" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.edit"] },
);
