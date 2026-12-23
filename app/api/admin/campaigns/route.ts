import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { z } from "zod";

const createCampaignSchema = z.object({
  name: z.string().min(2, "Campaign name is required"),
  description: z.string().min(2, "Description is required"),
  cause: z.string().optional().nullable(),
  imageUrl: z.string().optional().nullable(),
  currency: z.string().min(3).max(5).default("KES"),
  isPublic: z.boolean().default(true),
  projectId: z.string().optional().nullable(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  goalAmount: z.number().positive("Goal amount must be positive"),
  status: z.enum(["PLANNED", "ACTIVE", "COMPLETED", "PAUSED", "CANCELLED"]).default("ACTIVE"),
});

const getCampaigns = async (request: Request, context: { user?: any; companyId?: string; permissions?: string[] }) => {
  const companyId = context.companyId;
  if (!companyId) {
    return NextResponse.json({ error: "Tenant companyId is required" }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 20)));
  const status = searchParams.get("status") || undefined;
  const skip = (page - 1) * limit;

  const where: any = { companyId };
  if (status) where.status = status;

  const cacheKey = buildTenantCacheKey(companyId, "campaigns", { status, page, limit });
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return NextResponse.json(cached, { status: 200 });
  } catch { }

  const [total, campaigns] = await prisma.$transaction([
    prisma.campaign.count({ where }),
    prisma.campaign.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        companyId: true,
        projectId: true,
        name: true,
        description: true,
        cause: true,
        imageUrl: true,
        currency: true,
        isPublic: true,
        startDate: true,
        endDate: true,
        goalAmount: true,
        currentAmount: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { donations: true } },
      },
    }),
  ]);

  const payload = {
    data: campaigns.map((c) => ({
      ...c,
      donationsCount: c._count.donations,
    })),
    page,
    totalPages: Math.ceil(total / limit),
    total,
  };

  try {
    await cacheSet(cacheKey, payload, 60);
  } catch { }

  return NextResponse.json(payload, { status: 200 });
};

const createCampaign = async (request: Request, context: { user?: any; companyId?: string; permissions?: string[] }) => {
  const { user, companyId, permissions } = context;
  if (!companyId || !user?.id) {
    return NextResponse.json({ error: "Unauthorized or missing tenant context" }, { status: 401 });
  }
  if (!hasNonprofitCapability(user, "CAMPAIGN_MANAGE", permissions)) {
    return NextResponse.json({ error: "Forbidden: Insufficient permissions to create campaigns" }, { status: 403 });
  }

  const raw = await request.json();
  const parsed = createCampaignSchema.safeParse({
    ...raw,
    goalAmount: typeof raw.goalAmount === "string" ? Number(raw.goalAmount) : raw.goalAmount,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message || "Invalid campaign payload" }, { status: 400 });
  }

  const data = parsed.data;
  const parsedStartDate = data.startDate ? new Date(data.startDate) : null;
  const parsedEndDate = data.endDate ? new Date(data.endDate) : null;
  if (parsedStartDate && parsedEndDate && parsedStartDate > parsedEndDate) {
    return NextResponse.json({ error: "End date cannot be before start date." }, { status: 400 });
  }

  const newCampaign = await prisma.campaign.create({
    data: {
      companyId,
      projectId: data.projectId || null,
      name: data.name,
      description: data.description,
      cause: data.cause || null,
      imageUrl: data.imageUrl || null,
      currency: data.currency,
      isPublic: data.isPublic,
      startDate: parsedStartDate,
      endDate: parsedEndDate,
      goalAmount: data.goalAmount,
      currentAmount: 0,
      status: data.status,
    },
  });

  await recordNonprofitAudit({
    action: "CAMPAIGN_CREATED",
    userId: user.id,
    companyId,
    entityType: "Campaign",
    entityId: newCampaign.id,
  });

  try {
    await cacheDel(`tenant:${companyId}:campaigns:*`);
    await cacheDel(`tenant:${companyId}:nonprofit:*`);
  } catch { }

  return NextResponse.json(newCampaign, { status: 201 });
};

export const GET = withApiHandler(getCampaigns, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.view", "marketing.manage"], companyRecords: { projectId: "project" } });
export const POST = withApiHandler(createCampaign, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.manage"], companyRecords: { projectId: "project" } });
