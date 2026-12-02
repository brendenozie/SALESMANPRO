import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { EmailService } from "@/lib/email/emailService";

const retrySchema = z.object({
  jobIds: z.array(z.string()).optional(),
});

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const parsed = await parseJsonBody(req, retrySchema);
    if (!parsed.success) return parsed.response;

    const companyId = context.companyId!;
    const heldJobs = await prisma.emailHeldJob.findMany({
      where: {
        companyId,
        status: "HELD",
        ...(parsed.data.jobIds?.length ? { id: { in: parsed.data.jobIds } } : {}),
      },
      orderBy: { createdAt: "asc" },
      take: 50,
    });

    if (heldJobs.length === 0) {
      return formatResponse(true, { retried: 0, stillHeld: 0 }, "No held emails to retry");
    }

    let retried = 0;
    let stillHeld = 0;

    for (const job of heldJobs) {
      const payload = (job.payload as any) || {};
      const res = await EmailService.sendEmail({
        ...payload,
        tenantType: "STORE",
        companyId,
        async: true,
        idempotencyKey: `retry_held_${job.id}_${Date.now()}`,
      });

      if (res.success) {
        await prisma.emailHeldJob.update({
          where: { id: job.id },
          data: {
            status: "RETRIED",
            retriedAt: new Date(),
            retriedBy: context.user!.id,
          },
        });
        retried++;
      } else {
        stillHeld++;
        if (res.billingCode === "INSUFFICIENT_EMAIL_CREDITS") {
          break;
        }
      }
    }

    return formatResponse(
      true,
      { retried, stillHeld },
      `Retried ${retried} held email(s). ${stillHeld > 0 ? `${stillHeld} still held due to insufficient credits.` : ""}`
    );
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["settings.company", "marketing.manage"],
  }
);
