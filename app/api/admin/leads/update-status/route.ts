import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { cacheDel } from "@/lib/cache";

    const updateStatusSchema = z.object({
      leadId: objectIdSchema,
      scriptVersion: z.string().trim().optional(),
      stage: z.string().trim().optional(),
      automationStatus: z.string().trim().optional(),
    });

    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed = await parseJsonBody(req, updateStatusSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const { leadId, scriptVersion, stage, automationStatus } = parsed.data;

          const existing = await prisma.lead.findFirst({
            where: { id: leadId, companyId },
          });

          if (!existing) {
            return formatResponse(false, null, "Lead not found or unauthorized", 404);
          }

          const updateData: any = {
            lastPingAt: new Date(),
          };
          if (scriptVersion !== undefined) updateData.scriptVersion = scriptVersion;
          if (stage !== undefined) updateData.stage = stage;
          if (automationStatus !== undefined) updateData.automationStatus = automationStatus;

          const updated = await prisma.lead.update({
            where: { id: leadId },
            data: updateData,
          });

      try {
      await cacheDel(`tenant:${companyId}:leads:*`);
      await cacheDel(`admin:leads:*`);
    } catch (e) {
      // silent
    }

    return formatResponse(true, updated, "Lead updated successfully", 200);
  } catch (error: any) {
    console.error("[UpdateLead API Error]:", error);
    return formatResponse(false, null, "Failed to update lead", error?.statusCode || 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);
