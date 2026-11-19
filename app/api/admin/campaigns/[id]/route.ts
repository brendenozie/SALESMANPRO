import { cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { z } from "zod";

import { isValidObjectId } from "@/lib/auth/tenantScope";
const updateCampaignSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional().nullable(),
  cause: z.string().optional().nullable(),
  imageUrl: z.string().optional().nullable(),
  currency: z.string().min(3).max(5).optional(),
  isPublic: z.boolean().optional(),
  projectId: z.string().optional().nullable(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  goalAmount: z.number().positive().optional(),
  status: z.enum(["PLANNED", "ACTIVE", "COMPLETED", "PAUSED", "CANCELLED"]).optional(),
});

const updateCampaign = async (
  request: Request,
  context: { params: { id: string }; user?: any; companyId?: string }
) => {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
  const companyId = context.companyId || context.user?.companyId;
  const user = context.user;

  if (!companyId || !user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasNonprofitCapability(user, "CAMPAIGN_MANAGE")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const existing = await prisma.campaign.findFirst({ where: { id, companyId } });
  if (!existing) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  const raw = await request.json();
  const parsed = updateCampaignSchema.safeParse({
    ...raw,
    goalAmount: raw.goalAmount !== undefined ? Number(raw.goalAmount) : undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message || "Invalid payload" }, { status: 400 });
  }

  const d = parsed.data;
  const updateData: any = {};
  if (d.name !== undefined) updateData.name = d.name;
  if (d.description !== undefined) updateData.description = d.description;
  if (d.cause !== undefined) updateData.cause = d.cause;
  if (d.imageUrl !== undefined) updateData.imageUrl = d.imageUrl;
  if (d.currency !== undefined) updateData.currency = d.currency;
  if (d.isPublic !== undefined) updateData.isPublic = d.isPublic;
  if (d.projectId !== undefined) updateData.projectId = d.projectId;
  if (d.goalAmount !== undefined) updateData.goalAmount = d.goalAmount;
  if (d.status !== undefined) updateData.status = d.status;
  if (d.startDate !== undefined) updateData.startDate = d.startDate ? new Date(d.startDate) : null;
  if (d.endDate !== undefined) updateData.endDate = d.endDate ? new Date(d.endDate) : null;

  const updatedCampaign = await prisma.campaign.update({
    where: { id },
    data: updateData,
  });

  await recordNonprofitAudit({
    action: "CAMPAIGN_UPDATED",
    userId: user.id,
    companyId,
    entityType: "Campaign",
    entityId: id,
  });

  try {
    await cacheDel(`tenant:${companyId}:campaigns:*`);
    await cacheDel(`tenant:${companyId}:nonprofit:*`);
  } catch { }

  return NextResponse.json(updatedCampaign, { status: 200 });
};

const deleteCampaign = async (
  _request: Request,
  context: { params: { id: string }; user?: any; companyId?: string }
) => {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
  const companyId = context.companyId || context.user?.companyId;
  const user = context.user;

  if (!companyId || !user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasNonprofitCapability(user, "CAMPAIGN_MANAGE")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const existing = await prisma.campaign.findFirst({ where: { id, companyId } });
  if (!existing) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  await prisma.campaign.delete({ where: { id } });

  await recordNonprofitAudit({
    action: "CAMPAIGN_DELETED",
    userId: user.id,
    companyId,
    entityType: "Campaign",
    entityId: id,
  });

  try {
    await cacheDel(`tenant:${companyId}:campaigns:*`);
    await cacheDel(`tenant:${companyId}:nonprofit:*`);
  } catch { }

  return new NextResponse(null, { status: 204 });
};

export const PUT = withApiHandler(updateCampaign, { requireAuth: true, requireTenant: true, requireRateLimit: true });
export const DELETE = withApiHandler(deleteCampaign, { requireAuth: true, requireTenant: true, requireRateLimit: true });
