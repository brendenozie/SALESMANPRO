import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { z } from "zod";

import { isValidObjectId } from "@/lib/auth/tenantScope";
const updateDonorSchema = z.object({
  name: z.string().min(1).optional().nullable(),
  email: z.string().email().optional().nullable(),
  phoneNumber: z.string().optional().nullable(),
  donorType: z.enum(["INDIVIDUAL", "CORPORATE", "FOUNDATION", "INSTITUTIONAL"]).optional(),
  isAnonymousPreferred: z.boolean().optional(),
  notes: z.string().max(1000).optional().nullable(),
});

interface Context {
  params: { id: string };
  companyId?: string;
  user?: any;
  permissions?: string[];
}

async function getDonor(_request: Request, { params, companyId, user, permissions }: Context) {
  if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);
  if (!hasNonprofitCapability(user, "DONOR_READ", permissions)) {
    return formatResponse(false, null, "Forbidden", 403);
  }

  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const cacheKey = buildTenantCacheKey(companyId, "donor-detail", { id });
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch { }

  const donor = await prisma.donor.findFirst({
    where: { id, companyId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      company: { select: { id: true, name: true } },
      Donation: {
        where: { companyId },
        orderBy: { donationDate: "desc" },
        take: 20,
      },
    },
  });

  if (!donor) return formatResponse(false, null, "Donor profile not found.", 404);

  try {
    await cacheSet(cacheKey, { data: donor }, 60);
  } catch { }

  return formatResponse(true, { data: donor }, null, 200);
}

async function updateDonor(request: Request, context: Context & { companyId?: string }) {
  const { params, user } = context;
  const companyId = context.companyId;
  if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
  if (!hasNonprofitCapability(user, "DONATION_FINANCE", (context as any).permissions)) {
    return formatResponse(false, null, "Forbidden", 403);
  }

  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const existing = await prisma.donor.findFirst({ where: { id, companyId } });
  if (!existing) return formatResponse(false, null, "Donor profile not found.", 404);

  const raw = await request.json();
  const parsed = updateDonorSchema.safeParse(raw);
  if (!parsed.success) {
    return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid payload", 400);
  }

  const updatedDonor = await prisma.donor.update({
    where: { id },
    data: parsed.data,
    include: {
      user: { select: { id: true, name: true, email: true } },
      company: { select: { id: true, name: true } },
    },
  });

  await recordNonprofitAudit({
    action: "DONOR_UPDATED",
    userId: user.id,
    companyId,
    entityType: "Donor",
    entityId: id,
  });

  try {
    await cacheDel(`tenant:${companyId}:donors:*`);
    await cacheDel(`tenant:${companyId}:donor-detail:*`);
  } catch { }

  return formatResponse(true, { data: updatedDonor }, "Donor updated", 200);
}

async function deleteDonor(_request: Request, context: Context & { companyId?: string }) {
  const { params, user } = context;
  const companyId = context.companyId;
  if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
  if (!hasNonprofitCapability(user, "DONATION_FINANCE", (context as any).permissions)) {
    return formatResponse(false, null, "Forbidden", 403);
  }

  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const existing = await prisma.donor.findFirst({ where: { id, companyId } });
  if (!existing) return formatResponse(false, null, "Donor profile not found.", 404);

  await prisma.donor.delete({ where: { id } });

  await recordNonprofitAudit({
    action: "DONOR_DELETED",
    userId: user.id,
    companyId,
    entityType: "Donor",
    entityId: id,
  });

  try {
    await cacheDel(`tenant:${companyId}:donors:*`);
    await cacheDel(`tenant:${companyId}:donor-detail:*`);
  } catch { }

  return formatResponse(true, { message: "Donor profile deleted successfully" }, null, 200);
}

export const GET = withApiHandler(getDonor, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions", "customers.view"], companyRecords: { id: "donor" } });
export const PUT = withApiHandler(updateDonor, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { id: "donor" } });
export const DELETE = withApiHandler(deleteDonor, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { id: "donor" } });
