import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { adjustCapacityManually } from "@/lib/marketplace/listingCapacityService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const adjustSchema = z.object({
  companyId: objectIdSchema,
  slotsDelta: z.number(),
  reason: z.string().trim().min(1, "companyId, slotsDelta, and reason are required."),
  notes: z.string().trim().optional(),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const parsed = await parseJsonBody(req, adjustSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { slotsDelta, reason, notes } = parsed.data;
      const companyId = context.companyId || context.user?.companyId || parsed.data.companyId;

      const targetCompany = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true },
      });

      if (!targetCompany) {
        return NextResponse.json({ error: "Store not found" }, { status: 404 });
      }

      const result = await adjustCapacityManually({
        companyId,
        adminUserId: context.user?.id || "SUPERADMIN",
        slotsDelta: Number(slotsDelta),
        reason,
        notes,
      });

      return NextResponse.json({
        success: true,
        message: `Successfully adjusted capacity by ${
          slotsDelta > 0 ? `+${slotsDelta}` : slotsDelta
        } slots for ${targetCompany.name}.`,
        result,
      });
    } catch (error) {
      console.error("Error in superadmin manual capacity adjustment:", error);
      return NextResponse.json({ error: "Failed to adjust capacity" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
