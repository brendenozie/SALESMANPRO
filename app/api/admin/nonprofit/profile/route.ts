import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { z } from "zod";

const profileSchema = z.object({
  organizationType: z.enum([
    "NGO",
    "CBO",
    "FOUNDATION",
    "CHARITY",
    "ASSOCIATION",
    "VOLUNTEER_ORG",
    "COMMUNITY_GROUP",
    "FAITH_BASED",
    "SOCIAL_ENTERPRISE",
  ]).default("NGO"),
  legalName: z.string().optional().nullable(),
  registrationNumber: z.string().optional().nullable(),
  taxExemptNumber: z.string().optional().nullable(),
  missionStatement: z.string().optional().nullable(),
  visionStatement: z.string().optional().nullable(),
  objectives: z.array(z.string()).default([]),
  operatingRegions: z.array(z.string()).default([]),
  operatingLanguages: z.array(z.string()).default(["English"]),
  departments: z.array(z.string()).default([]),
  foundedYear: z.number().int().min(1800).max(2100).optional().nullable(),
  safeguardingPolicy: z.string().optional().nullable(),
  privacyPolicyUrl: z.string().optional().nullable(),
  dataProtectionOfficer: z.string().optional().nullable(),
  dataRetentionDays: z.number().int().min(30).max(36500).default(2555),
  membershipFeeAmount: z.number().nonnegative().default(0),
  membershipCurrency: z.string().min(3).max(5).default("KES"),
  autoApproveMembers: z.boolean().default(false),
  enabledModules: z.record(z.boolean()).optional(),
});

export const GET = withApiHandler(
  async (_request: Request, { companyId }) => {
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);

    const [company, profile] = await Promise.all([
      prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true, slug: true, contactEmail: true, contactPhone: true, address: true, currency: true },
      }),
      prisma.nonprofitOrgProfile.findUnique({ where: { companyId } }),
    ]);

    return formatResponse(true, { company, profile }, null, 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "reports.sales", "settings.company"] }
);

export const PUT = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
    if (!hasNonprofitCapability(user, "ORG_SETTINGS", context.permissions)) {
      return formatResponse(false, null, "Forbidden: Admin permissions required", 403);
    }

    const raw = await request.json();
    const parsed = profileSchema.safeParse(raw);
    if (!parsed.success) {
      return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid profile payload", 400);
    }

    const data = parsed.data;
    const profile = await prisma.nonprofitOrgProfile.upsert({
      where: { companyId },
      create: { companyId, ...data },
      update: data,
    });

    await recordNonprofitAudit({
      action: "NONPROFIT_PROFILE_UPDATED",
      userId: user.id,
      companyId,
      entityType: "NonprofitOrgProfile",
      entityId: profile.id,
    });

    return formatResponse(true, { profile }, "Organization profile saved", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);
