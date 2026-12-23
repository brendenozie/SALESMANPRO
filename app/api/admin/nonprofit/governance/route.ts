import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { z } from "zod";

const meetingSchema = z.object({
  title: z.string().min(2),
  meetingType: z.enum(["BOARD", "COMMITTEE", "AGM", "LEADERSHIP"]).default("BOARD"),
  meetingDate: z.string().min(1),
  location: z.string().optional().nullable(),
  agenda: z.string().optional().nullable(),
  minutes: z.string().optional().nullable(),
  resolutions: z.array(z.string()).default([]),
  attendees: z.array(z.string()).default([]),
  status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]).default("SCHEDULED"),
});

export const GET = withApiHandler(
  async (_request: Request, { companyId, user, permissions }) => {
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);
    if (!hasNonprofitCapability(user, "GOVERNANCE_MANAGE", permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const meetings = await prisma.governanceMeeting.findMany({
      where: { companyId },
      orderBy: { meetingDate: "desc" },
      take: 200,
    });

    return formatResponse(true, { data: meetings }, null, 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
    if (!hasNonprofitCapability(user, "GOVERNANCE_MANAGE", context.permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const raw = await request.json();
    const parsed = meetingSchema.safeParse(raw);
    if (!parsed.success) {
      return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid meeting payload", 400);
    }

    const d = parsed.data;
    const meeting = await prisma.governanceMeeting.create({
      data: {
        companyId,
        title: d.title,
        meetingType: d.meetingType,
        meetingDate: new Date(d.meetingDate),
        location: d.location || null,
        agenda: d.agenda || null,
        minutes: d.minutes || null,
        resolutions: d.resolutions,
        attendees: d.attendees,
        status: d.status,
      },
    });

    return formatResponse(true, { data: meeting }, "Governance meeting saved", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);
