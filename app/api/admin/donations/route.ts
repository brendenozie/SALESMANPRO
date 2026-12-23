import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { generateReferenceCode, recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { z } from "zod";

const createDonationSchema = z.object({
  donorId: z.string().min(1, "Donor ID is required"),
  amount: z.number().positive("Amount must be positive"),
  currency: z.string().min(3).max(5).default("KES"),
  paymentMethod: z.string().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  status: z.enum(["SUCCESS", "PENDING", "FAILED", "REFUNDED"]).default("PENDING"),
  donationType: z.enum(["ONE_TIME", "RECURRING", "PLEDGE", "IN_KIND"]).default("ONE_TIME"),
  isAnonymous: z.boolean().default(false),
  isRecurring: z.boolean().default(false),
  projectId: z.string().optional().nullable(),
  campaignId: z.string().optional().nullable(),
  transactionId: z.string().optional().nullable(),
});

async function getDonations(request: Request, { companyId, user, permissions }: { companyId?: string; user?: any; permissions?: string[] }) {
  if (!companyId) {
    return formatResponse(false, null, "Tenant companyId is required", 400);
  }
  if (!hasNonprofitCapability(user, "DONOR_READ", permissions)) {
    return formatResponse(false, null, "Forbidden: Insufficient permissions to view donations", 403);
  }

  const { searchParams } = new URL(request.url);
  const campaignId = searchParams.get("campaignId") || undefined;
  const status = searchParams.get("status") || undefined;
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 50)));

  const cacheKey = buildTenantCacheKey(companyId, "donations", { campaignId, status, page, limit });
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch { }

  const where: any = {
    OR: [
      { companyId },
      { project: { companyId } },
      { donor: { companyId } },
    ],
  };
  if (campaignId) where.campaignId = campaignId;
  if (status) where.status = status;

  const [total, donations] = await prisma.$transaction([
    prisma.donation.count({ where }),
    prisma.donation.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        donor: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
        project: { select: { id: true, name: true } },
        campaign: { select: { id: true, name: true } },
      },
      orderBy: { donationDate: "desc" },
    }),
  ]);

  const normalized = donations.map((d) => ({
    ...d,
    donor: {
      id: d.donor.id,
      name: d.isAnonymous ? "Anonymous Donor" : (d.donorName || d.donor.name || d.donor.user?.name || "Donor"),
      email: d.isAnonymous ? "hidden@anonymous" : (d.donorEmail || d.donor.email || d.donor.user?.email || ""),
    },
  }));

  const payload = {
    data: normalized,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };

  try {
    await cacheSet(cacheKey, payload, 60);
  } catch { }

  return formatResponse(true, payload, null, 200);
}

async function createDonation(request: Request, context: { companyId?: string; user?: any }) {
  const companyId = context.companyId;
  const user = context.user;
  if (!companyId || !user?.id) {
    return formatResponse(false, null, "Unauthorized or missing tenant context", 401);
  }
  if (!hasNonprofitCapability(user, "DONATION_FINANCE", (context as any).permissions)) {
    return formatResponse(false, null, "Forbidden: Finance permissions required to record donations", 403);
  }

  const raw = await request.json();
  const parsed = createDonationSchema.safeParse({
    ...raw,
    amount: typeof raw.amount === "string" ? Number(raw.amount) : raw.amount,
  });
  if (!parsed.success) {
    return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid donation payload", 400);
  }

  const data = parsed.data;

  // Verify donor belongs to this company
  const donor = await prisma.donor.findFirst({
    where: { id: data.donorId, companyId },
    include: { user: { select: { name: true, email: true } } },
  });
  if (!donor) {
    return formatResponse(false, null, "Donor not found in this organization", 404);
  }

  // Verify project/campaign ownership if provided
  if (data.projectId) {
    const project = await prisma.project.findFirst({ where: { id: data.projectId, companyId } });
    if (!project) return formatResponse(false, null, "Project not found in this organization", 404);
  }
  if (data.campaignId) {
    const campaign = await prisma.campaign.findFirst({ where: { id: data.campaignId, companyId } });
    if (!campaign) return formatResponse(false, null, "Campaign not found in this organization", 404);
  }

  const receiptNumber = data.status === "SUCCESS" ? generateReferenceCode("RCP") : null;

  const newDonation = await prisma.$transaction(async (tx) => {
    const created = await tx.donation.create({
      data: {
        companyId,
        donorId: donor.id,
        donorName: donor.name || donor.user?.name || null,
        donorEmail: donor.email || donor.user?.email || null,
        isAnonymous: data.isAnonymous,
        isRecurring: data.isRecurring,
        donationType: data.donationType,
        amount: data.amount,
        currency: data.currency,
        paymentMethod: data.paymentMethod || null,
        notes: data.notes || null,
        status: data.status,
        projectId: data.projectId || null,
        campaignId: data.campaignId || null,
        transactionId: data.transactionId || null,
        receiptNumber,
        verifiedAt: data.status === "SUCCESS" ? new Date() : null,
        verifiedBy: data.status === "SUCCESS" ? user.id : null,
      },
    });

    if (data.campaignId && data.status === "SUCCESS") {
      await tx.campaign.update({
        where: { id: data.campaignId },
        data: { currentAmount: { increment: data.amount } },
      });
    }

    return created;
  });

  await recordNonprofitAudit({
    action: "DONATION_RECORDED",
    userId: user.id,
    companyId,
    entityType: "Donation",
    entityId: newDonation.id,
    metadata: { amount: data.amount, currency: data.currency, status: data.status, receiptNumber },
  });

  try {
    await cacheDel(`tenant:${companyId}:donations:*`);
    await cacheDel(`tenant:${companyId}:campaigns:*`);
    await cacheDel(`tenant:${companyId}:nonprofit:*`);
  } catch { }

  return formatResponse(true, { data: newDonation }, "Donation recorded successfully", 201);
}

export const GET = withApiHandler(getDonations, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions", "customers.view"], companyRecords: { donorId: "donor", projectId: "project", campaignId: "campaign" } });
export const POST = withApiHandler(createDonation, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { donorId: "donor", projectId: "project", campaignId: "campaign" } });
