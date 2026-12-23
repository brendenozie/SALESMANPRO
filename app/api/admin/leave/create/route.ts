import { cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const createLeaveSchema = z.object({
  userId: objectIdSchema,
  type: z.string().trim().min(1, "Leave type is required"),
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().min(1, "End date is required"),
  backupId: objectIdSchema.optional(),
  reason: z.string().optional(),
});

export const POST = withApiHandler(
  async (request: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return NextResponse.json({ error: "Authorized companyId required" }, { status: 400 });

      const parsed = await parseJsonBody(request, createLeaveSchema);
      if (!parsed.success) return parsed.response;

      const { userId, type, startDate, endDate, backupId, reason } = parsed.data;
      const start = new Date(startDate);
      const end = new Date(endDate);
      const diffTime = Math.abs(end.getTime() - start.getTime());
      const daysRequested = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

      const overlappingFreeze = await prisma.leaveFreeze.findFirst({
        where: {
          companyId,
          startDate: { lte: end },
          endDate: { gte: start },
        },
        select: { label: true },
      });

      if (overlappingFreeze) {
        return NextResponse.json(
          { error: `Selected dates conflict with the '${overlappingFreeze.label}' freeze period.` },
          { status: 400 },
        );
      }

      const newRequest = await prisma.leaveRequest.create({
        data: {
          companyId,
          userId,
          type: type as any,
          startDate: start,
          endDate: end,
          daysRequested,
          backupStaffId: backupId || null,
          reason,
          status: "PENDING",
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:leave:*`),
          cacheDel(`tenant:${companyId}:calendar:*`),
          cacheDel(`tenant:${companyId}:conflicts:*`),
          cacheDel(`admin:leave:*`),
        ]);
      } catch (e) { }
      return NextResponse.json({ success: true, data: newRequest }, { status: 201 });
    } catch (error) {
      return NextResponse.json({ error: "Failed to post request" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.edit"], companyRecords: { userId: "user", backupId: "staffProfile", backupStaffId: "staffProfile" } },
);
