import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { addMonths } from "date-fns";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";

    const updateSubSchema = z.object({
      planId: objectIdSchema,
      durationMonths: z.coerce.number().int().min(1).max(120).optional(),
      customRenewalDate: z.string().optional().nullable(),
      adminUserId: objectIdSchema.optional(),
      subscriptionId: objectIdSchema.optional().nullable(),
    });

    export const POST = withApiHandler(
      async (request: NextRequest, context, routeContext: { params: Promise<{ id: string }> }) => {
        try {
          const companyId = (await routeContext.params)?.id || context.companyId;
          if (!isValidObjectId(companyId)) {
            return NextResponse.json({ success: false, error: "Invalid company ID" }, { status: 400 });
          }

          const parsed = await parseJsonBody(request, updateSubSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const { planId, durationMonths, customRenewalDate, adminUserId, subscriptionId } = parsed.data;

          let renewalDate: Date;
          if (customRenewalDate) {
            renewalDate = new Date(customRenewalDate);
            if (isNaN(renewalDate.getTime())) {
              return NextResponse.json({ success: false, error: "Invalid customRenewalDate" }, { status: 400 });
            }
          } else {
            renewalDate = addMonths(new Date(), Number(durationMonths || 1));
          }

          const months = Number(durationMonths || 1);
          const billingCycle = customRenewalDate ? "CUSTOM" : months >= 12 ? "ANNUALLY" : "MONTHLY";
          const resolvedUserId = adminUserId || context.user!.id;

      let subscription;
    if (subscriptionId) {
      subscription = await prisma.subscriptionCompany.upsert({
        where: { id: subscriptionId },
        update: {
          planId,
          renewalDate,
          updatedAt: new Date(),
        },
        create: {
          id: subscriptionId,
          companyId,
          userId: resolvedUserId,
          planId,
          status: "ACTIVE",
          renewalDate,
          startedAt: new Date(),
          billingCycle,
        },
      });
    } else {
      subscription = await prisma.subscriptionCompany.create({
        data: {
          companyId,
          userId: resolvedUserId,
          planId,
          status: "ACTIVE",
          renewalDate,
          startedAt: new Date(),
          billingCycle,
        },
      });
    }

    return NextResponse.json({ success: true, data: subscription });
  } catch (error: any) {
    console.error("[COMPANIES_FULL_LIST_SUBSCRIPTION_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to update company subscription" },
      { status: 500 }
    );
  }
},
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
