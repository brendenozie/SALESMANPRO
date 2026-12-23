import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { dispatchNonprofitNotification } from "@/lib/nonprofit/notifications";
import { z } from "zod";

const opportunitySchema = z.object({
  title: z.string().min(2),
  description: z.string().optional().nullable(),
  location: z.string().optional().nullable(),
  projectId: z.string().optional().nullable(),
  requiredSkills: z.array(z.string()).default([]),
  slots: z.number().int().positive().default(10),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
});

const volunteerActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("REVIEW_VOLUNTEER"),
    volunteerId: z.string().min(1),
    status: z.enum(["APPROVED", "REJECTED", "INACTIVE", "PENDING"]),
  }),
  z.object({
    action: z.literal("CREATE_OPPORTUNITY"),
    ...opportunitySchema.shape,
  }),
  z.object({
    action: z.literal("ASSIGN_VOLUNTEER"),
    volunteerId: z.string().min(1),
    opportunityId: z.string().min(1),
    notes: z.string().optional().nullable(),
  }),
  z.object({
    action: z.literal("LOG_HOURS"),
    assignmentId: z.string().min(1),
    hoursLogged: z.number().positive(),
    status: z.enum(["COMPLETED", "ABSENT", "ACCEPTED"]).default("COMPLETED"),
  }),
]);

export const GET = withApiHandler(
  async (_request: Request, { companyId, user, permissions }) => {
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);
    if (!hasNonprofitCapability(user, "VOLUNTEER_MANAGE", permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const [volunteers, opportunities, assignments] = await Promise.all([
      prisma.volunteerProfile.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.volunteerOpportunity.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.volunteerAssignment.findMany({
        where: { companyId },
        include: {
          volunteer: { select: { id: true, fullName: true, email: true } },
          opportunity: { select: { id: true, title: true, location: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
    ]);

    return formatResponse(true, { volunteers, opportunities, assignments }, null, 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.view", "services.view", "services.manage"], companyRecords: { projectId: "project", volunteerId: "volunteerProfile", opportunityId: "volunteerOpportunity", assignmentId: "volunteerAssignment" } }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
    if (!hasNonprofitCapability(user, "VOLUNTEER_MANAGE", context.permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const raw = await request.json();
    const parsed = volunteerActionSchema.safeParse(raw);
    if (!parsed.success) {
      return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid payload", 400);
    }

    const body = parsed.data;

    if (body.action === "REVIEW_VOLUNTEER") {
      const vol = await prisma.volunteerProfile.findFirst({ where: { id: body.volunteerId, companyId } });
      if (!vol) return formatResponse(false, null, "Volunteer not found", 404);
      const updated = await prisma.volunteerProfile.update({
        where: { id: vol.id },
        data: { status: body.status, reviewedBy: user.id, reviewedAt: new Date() },
      });
      await recordNonprofitAudit({
        action: "VOLUNTEER_REVIEWED",
        userId: user.id,
        companyId,
        entityType: "VolunteerProfile",
        entityId: vol.id,
        metadata: { status: body.status },
      });
      await dispatchNonprofitNotification({
        companyId,
        userId: updated.userId,
        recipientEmail: updated.email,
        recipientPhone: updated.phone,
        recipientName: updated.fullName,
        eventType: "STORE_ANNOUNCEMENT",
        title: `Volunteer Application ${body.status}`,
        subject: `Volunteer Application Update: ${body.status}`,
        message:
          body.status === "APPROVED"
            ? `Welcome ${updated.fullName}! Your volunteer profile has been APPROVED. You can now be assigned to upcoming opportunities.`
            : `Your volunteer application status has been updated to ${body.status}.`,
        idempotencyKey: `vol_review_${vol.id}_${body.status}`,
      });
      return formatResponse(true, { data: updated }, "Volunteer status updated", 200);
    }

    if (body.action === "CREATE_OPPORTUNITY") {
      const opp = await prisma.volunteerOpportunity.create({
        data: {
          companyId,
          projectId: body.projectId || null,
          title: body.title,
          description: body.description || null,
          location: body.location || null,
          requiredSkills: body.requiredSkills,
          slots: body.slots,
          startDate: body.startDate ? new Date(body.startDate) : null,
          endDate: body.endDate ? new Date(body.endDate) : null,
        },
      });
      return formatResponse(true, { data: opp }, "Opportunity created", 201);
    }

    if (body.action === "ASSIGN_VOLUNTEER") {
      const [vol, opp] = await Promise.all([
        prisma.volunteerProfile.findFirst({ where: { id: body.volunteerId, companyId } }),
        prisma.volunteerOpportunity.findFirst({ where: { id: body.opportunityId, companyId } }),
      ]);
      if (!vol || !opp) return formatResponse(false, null, "Volunteer or opportunity not found", 404);

      const assignment = await prisma.volunteerAssignment.create({
        data: {
          companyId,
          volunteerId: vol.id,
          opportunityId: opp.id,
          notes: body.notes || null,
        },
      });
      await dispatchNonprofitNotification({
        companyId,
        userId: vol.userId,
        recipientEmail: vol.email,
        recipientPhone: vol.phone,
        recipientName: vol.fullName,
        eventType: "STORE_ANNOUNCEMENT",
        title: `New Volunteer Assignment: ${opp.title}`,
        subject: `Volunteer Assignment: ${opp.title}`,
        message: `Hello ${vol.fullName}, you have been assigned to "${opp.title}"${opp.location ? ` at ${opp.location}` : ""}.`,
        idempotencyKey: `vol_assign_${assignment.id}`,
      });
      return formatResponse(true, { data: assignment }, "Volunteer assigned", 201);
    }

    if (body.action === "LOG_HOURS") {
      const existing = await prisma.volunteerAssignment.findFirst({
        where: { id: body.assignmentId, companyId },
      });
      if (!existing) return formatResponse(false, null, "Assignment not found", 404);

      const delta = body.hoursLogged - existing.hoursLogged;
      const updated = await prisma.$transaction(async (tx) => {
        const asgn = await tx.volunteerAssignment.update({
          where: { id: existing.id },
          data: {
            hoursLogged: body.hoursLogged,
            status: body.status,
            attendanceAt: new Date(),
          },
        });
        if (delta !== 0) {
          await tx.volunteerProfile.update({
            where: { id: existing.volunteerId },
            data: { totalHours: { increment: delta } },
          });
        }
        return asgn;
      });
      return formatResponse(true, { data: updated }, "Volunteer hours logged", 200);
    }

    return formatResponse(false, null, "Unsupported action", 400);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage", "staff.edit"], companyRecords: { projectId: "project", volunteerId: "volunteerProfile", opportunityId: "volunteerOpportunity", assignmentId: "volunteerAssignment" } }
);
