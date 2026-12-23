import { cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";

const freezeSchema = z.object({
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().min(1, "End date is required"),
  label: z.string().trim().min(1, "Label is required"),
  departmentScope: z.string().trim().optional(),
});

export const POST = withApiHandler(
  async (request: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return NextResponse.json({ error: "Authorized companyId required" }, { status: 400 });

      const parsed = await parseJsonBody(request, freezeSchema);
      if (!parsed.success) return parsed.response;

      const { startDate, endDate, label, departmentScope } = parsed.data;

      const freeze = await prisma.leaveFreeze.create({
        data: {
          companyId,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          label,
          departmentScope: departmentScope || "ALL",
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:freeze:*`),
          cacheDel(`admin:freeze:*`),
        ]);
      } catch (e) { }
      return NextResponse.json({ success: true, data: freeze }, { status: 201 });
    } catch (error) {
      return NextResponse.json({ error: "Failed to set freeze period" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.edit"] },
);
