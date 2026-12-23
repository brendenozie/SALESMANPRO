import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { generateReferenceCode, recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { dispatchNonprofitNotification } from "@/lib/nonprofit/notifications";
import { z } from "zod";

const createMemberSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
  category: z.enum(["REGULAR", "YOUTH", "CORPORATE", "HONORARY", "LIFE"]).default("REGULAR"),
  region: z.string().optional().nullable(),
  interests: z.array(z.string()).default([]),
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED", "REJECTED", "EXPIRED"]).default("ACTIVE"),
  feeAmount: z.number().nonnegative().default(0),
  feePaid: z.boolean().default(false),
  notes: z.string().optional().nullable(),
});

const updateMemberSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED", "REJECTED", "EXPIRED"]).optional(),
  category: z.enum(["REGULAR", "YOUTH", "CORPORATE", "HONORARY", "LIFE"]).optional(),
  region: z.string().optional().nullable(),
  feePaid: z.boolean().optional(),
  notes: z.string().optional().nullable(),
});

export const GET = withApiHandler(
  async (request: Request, { companyId, user, permissions }) => {
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);
    if (!hasNonprofitCapability(user, "MEMBERSHIP_ADMIN", permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || undefined;

    const members = await prisma.nonprofitMember.findMany({
      where: { companyId, ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return formatResponse(true, { data: members }, null, 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view"] }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
    if (!hasNonprofitCapability(user, "MEMBERSHIP_ADMIN", context.permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const raw = await request.json();
    const parsed = createMemberSchema.safeParse(raw);
    if (!parsed.success) {
      return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid payload", 400);
    }

    const d = parsed.data;
    const existing = await prisma.nonprofitMember.findFirst({
      where: { companyId, email: d.email },
    });
    if (existing) {
      return formatResponse(false, null, "A member with this email already exists in your organization.", 409);
    }

    const membershipNumber = d.status === "ACTIVE" ? generateReferenceCode("MEM") : null;
    const member = await prisma.nonprofitMember.create({
      data: {
        companyId,
        membershipNumber,
        fullName: d.fullName,
        email: d.email,
        phone: d.phone || null,
        category: d.category,
        region: d.region || null,
        interests: d.interests,
        status: d.status,
        feeAmount: d.feeAmount,
        feePaid: d.feePaid,
        notes: d.notes || null,
        reviewedBy: user.id,
        reviewedAt: new Date(),
        joinedAt: d.status === "ACTIVE" ? new Date() : null,
      },
    });

    await recordNonprofitAudit({
      action: "MEMBER_CREATED",
      userId: user.id,
      companyId,
      entityType: "NonprofitMember",
      entityId: member.id,
      metadata: { status: member.status, membershipNumber },
    });

    return formatResponse(true, { data: member }, "Member created", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"] }
);

export const PATCH = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
    if (!hasNonprofitCapability(user, "MEMBERSHIP_ADMIN", context.permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const raw = await request.json();
    const parsed = updateMemberSchema.safeParse(raw);
    if (!parsed.success) {
      return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid payload", 400);
    }

    const { id, ...updates } = parsed.data;
    const existing = await prisma.nonprofitMember.findFirst({ where: { id, companyId } });
    if (!existing) return formatResponse(false, null, "Member not found", 404);

    const becomingActive = updates.status === "ACTIVE" && existing.status !== "ACTIVE";
    const membershipNumber =
      becomingActive && !existing.membershipNumber ? generateReferenceCode("MEM") : existing.membershipNumber;

    const updated = await prisma.nonprofitMember.update({
      where: { id },
      data: {
        ...updates,
        membershipNumber,
        reviewedBy: user.id,
        reviewedAt: new Date(),
        joinedAt: becomingActive && !existing.joinedAt ? new Date() : existing.joinedAt,
      },
    });

    await recordNonprofitAudit({
      action: "MEMBER_UPDATED",
      userId: user.id,
      companyId,
      entityType: "NonprofitMember",
      entityId: id,
      metadata: { prevStatus: existing.status, nextStatus: updated.status },
    });

    if (updates.status && updates.status !== existing.status && ["ACTIVE", "REJECTED", "SUSPENDED"].includes(updates.status)) {
      const statusMessage =
        updates.status === "ACTIVE"
          ? `Congratulations ${updated.fullName}! Your membership is now ACTIVE. Membership Number: ${updated.membershipNumber || "Assigned"}.`
          : `Your membership status has been updated to ${updates.status}. Please contact the organization administrator for details.`;

      await dispatchNonprofitNotification({
        companyId,
        userId: updated.userId,
        recipientEmail: updated.email,
        recipientPhone: updated.phone,
        recipientName: updated.fullName,
        eventType: "STORE_ANNOUNCEMENT",
        title: `Membership Application ${updates.status}`,
        subject: `Membership Status Update: ${updates.status}`,
        message: statusMessage,
        idempotencyKey: `member_status_${updated.id}_${updates.status}`,
      });
    }

    return formatResponse(true, { data: updated }, "Member updated", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"] }
);
