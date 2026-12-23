import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { z } from "zod";
import crypto from "crypto";

const createDonorSchema = z.object({
  userId: z.string().optional(),
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  phoneNumber: z.string().optional().nullable(),
  donorType: z.enum(["INDIVIDUAL", "CORPORATE", "FOUNDATION", "INSTITUTIONAL"]).default("INDIVIDUAL"),
  isAnonymousPreferred: z.boolean().default(false),
  notes: z.string().max(1000).optional().nullable(),
});

async function getDonors(request: Request, { companyId, user, permissions }: { companyId?: string; user?: any; permissions?: string[] }) {
  if (!companyId) {
    return formatResponse(false, null, "Tenant companyId is required", 400);
  }
  if (!hasNonprofitCapability(user, "DONOR_READ", permissions)) {
    return formatResponse(false, null, "Forbidden: Insufficient permissions to view donors", 403);
  }

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 50)));

  const cacheKey = buildTenantCacheKey(companyId, "donors", { page, limit });
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch { }

  const where = { companyId };

  const [total, donors] = await prisma.$transaction([
    prisma.donor.count({ where }),
    prisma.donor.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        user: { select: { id: true, email: true } },
        company: { select: { id: true, name: true } },
        Donation: {
          where: { OR: [{ companyId }, { companyId: null }] },
          select: { id: true, amount: true, currency: true, status: true, donationDate: true },
          orderBy: { donationDate: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const payload = { data: donors, total, page, totalPages: Math.ceil(total / limit) };

  try {
    await cacheSet(cacheKey, payload, 60);
  } catch { }

  return formatResponse(true, payload, null, 200);
}

async function createDonor(request: Request, context: { companyId?: string; user?: any }) {
  const user = context.user;
  const companyId = context.companyId;
  if (!companyId || !user?.id) {
    return formatResponse(false, null, "Unauthorized or missing tenant context", 401);
  }
  if (!hasNonprofitCapability(user, "DONATION_FINANCE", (context as any).permissions)) {
    return formatResponse(false, null, "Forbidden: Insufficient permissions to create donor", 403);
  }

  const raw = await request.json();
  const parsed = createDonorSchema.safeParse(raw);
  if (!parsed.success) {
    return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid donor payload", 400);
  }

  const data = parsed.data;
  let targetUserId = data.userId;

  if (!targetUserId) {
    if (!data.email) {
      return formatResponse(false, null, "Either userId or email is required to register a donor.", 400);
    }
    const existingUser = await prisma.user.findUnique({ where: { email: data.email } });
    if (existingUser) {
      targetUserId = existingUser.id;
    } else {
      const createdUser = await prisma.user.create({
        data: {
          email: data.email,
          name: data.name || data.email.split("@")[0],
          role: "USER",
          companyId,
          password: crypto.randomBytes(16).toString("hex"),
        },
      });
      targetUserId = createdUser.id;
    }
  }

  const existingDonor = await prisma.donor.findUnique({ where: { userId: targetUserId } });
  if (existingDonor) {
    if (existingDonor.companyId === companyId) {
      return formatResponse(false, null, "A donor profile already exists for this user in your organization.", 409);
    }
    if (!existingDonor.companyId) {
      const claimed = await prisma.donor.update({
        where: { id: existingDonor.id },
        data: {
          companyId,
          name: data.name || existingDonor.name,
          email: data.email || existingDonor.email,
          phoneNumber: data.phoneNumber ?? existingDonor.phoneNumber,
          donorType: data.donorType,
          isAnonymousPreferred: data.isAnonymousPreferred,
          notes: data.notes ?? existingDonor.notes,
        },
        include: { user: { select: { id: true, email: true } }, company: { select: { id: true, name: true } } },
      });
      return formatResponse(true, { data: claimed }, "Donor linked to organization", 200);
    }
    return formatResponse(false, null, "This user already has a donor profile with another tenant.", 409);
  }

  const newDonor = await prisma.donor.create({
    data: {
      user: { connect: { id: targetUserId } },
      company: { connect: { id: companyId } },
      name: data.name || null,
      email: data.email || null,
      phoneNumber: data.phoneNumber || null,
      donorType: data.donorType,
      isAnonymousPreferred: data.isAnonymousPreferred,
      notes: data.notes || null,
    },
    include: {
      user: { select: { id: true, email: true } },
      company: { select: { id: true, name: true } },
      Donation: true,
    },
  });

  await recordNonprofitAudit({
    action: "DONOR_CREATED",
    userId: user.id,
    companyId,
    entityType: "Donor",
    entityId: newDonor.id,
  });

  try {
    await cacheDel(`tenant:${companyId}:donors:*`);
  } catch { }

  return formatResponse(true, { data: newDonor }, "Donor created successfully", 201);
}

export const GET = withApiHandler(getDonors, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions", "customers.view"] });
export const POST = withApiHandler(createDonor, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { userId: "user" } });
