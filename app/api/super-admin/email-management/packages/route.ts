import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { EmailUsageEngine } from "@/lib/email/usage/emailUsageEngine";

const createPackageSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z.string().min(2).max(100).optional(),
  description: z.string().max(500).optional().nullable(),
  emailCredits: z.number().int().min(1).max(10000000),
  price: z.number().min(0).max(100000000),
  currency: z.string().min(3).max(5).default("KES"),
  isActive: z.boolean().default(true),
  isRecommended: z.boolean().default(false),
  isPromotional: z.boolean().default(false),
  promoLabel: z.string().max(60).optional().nullable(),
  isRecurringMonthly: z.boolean().default(false),
  expiryMode: z.enum(["END_OF_MONTH", "FIXED_DAYS", "NEVER"]).default("END_OF_MONTH"),
  expiryDays: z.number().int().min(1).max(3650).optional().nullable(),
  targetCompanyId: z.string().optional().nullable(),
  sortOrder: z.number().int().min(0).max(999).default(10),
});

const updatePackageSchema = createPackageSchema.partial().extend({
  id: z.string().min(1),
});

function toSlug(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") +
    "-" +
    Date.now().toString(36).slice(-4)
  );
}

export const GET = withApiHandler(
  async () => {
    await EmailUsageEngine.ensureDefaultPackages();
    const packages = await prisma.emailCreditPackage.findMany({
      include: {
        targetCompany: {
          select: { id: true, name: true, slug: true },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    });
    return formatResponse(true, packages, "Email credit packages retrieved");
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const parsed = await parseJsonBody(req, createPackageSchema);
    if (!parsed.success) return parsed.response;

    const d = parsed.data;
    const slug = d.slug?.trim() || toSlug(d.name);
    const created = await prisma.emailCreditPackage.create({
      data: {
        name: d.name.trim(),
        slug,
        description: d.description || null,
        emailCredits: d.emailCredits,
        price: d.price,
        currency: d.currency.toUpperCase(),
        isActive: d.isActive,
        isRecommended: d.isRecommended,
        isPromotional: d.isPromotional,
        promoLabel: d.promoLabel || null,
        isRecurringMonthly: d.isRecurringMonthly,
        expiryMode: d.expiryMode,
        expiryDays: d.expiryMode === "FIXED_DAYS" ? d.expiryDays ?? 30 : null,
        targetCompanyId: d.targetCompanyId || null,
        sortOrder: d.sortOrder,
        version: 1,
        versionHistory: [
          {
            version: 1,
            name: d.name.trim(),
            emailCredits: d.emailCredits,
            price: d.price,
            currency: d.currency.toUpperCase(),
            expiryMode: d.expiryMode,
            expiryDays: d.expiryMode === "FIXED_DAYS" ? d.expiryDays ?? 30 : null,
            updatedAt: new Date().toISOString(),
            updatedBy: context.user!.id,
          },
        ],
        createdBy: context.user!.id,
        updatedBy: context.user!.id,
      },
    });

    return formatResponse(true, created, "Email credit package created", 201);
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  }
);

export const PUT = withApiHandler(
  async (req: NextRequest, context) => {
    const parsed = await parseJsonBody(req, updatePackageSchema);
    if (!parsed.success) return parsed.response;

    const { id, ...d } = parsed.data;
    const existing = await prisma.emailCreditPackage.findUnique({ where: { id } });
    if (!existing) {
      return formatResponse(false, null, "Package not found", 404);
    }

    const nextVersion = existing.version + 1;
    const prevHistory = Array.isArray(existing.versionHistory)
      ? (existing.versionHistory as any[])
      : [];

    const nextName = d.name?.trim() ?? existing.name;
    const nextCredits = d.emailCredits ?? existing.emailCredits;
    const nextPrice = d.price ?? existing.price;
    const nextCurrency = (d.currency ?? existing.currency).toUpperCase();
    const nextExpiryMode = d.expiryMode ?? existing.expiryMode;
    const nextExpiryDays =
      nextExpiryMode === "FIXED_DAYS"
        ? d.expiryDays ?? existing.expiryDays ?? 30
        : null;

    const updated = await prisma.emailCreditPackage.update({
      where: { id },
      data: {
        name: nextName,
        ...(d.description !== undefined ? { description: d.description } : {}),
        emailCredits: nextCredits,
        price: nextPrice,
        currency: nextCurrency,
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        ...(d.isRecommended !== undefined ? { isRecommended: d.isRecommended } : {}),
        ...(d.isPromotional !== undefined ? { isPromotional: d.isPromotional } : {}),
        ...(d.promoLabel !== undefined ? { promoLabel: d.promoLabel } : {}),
        ...(d.isRecurringMonthly !== undefined
          ? { isRecurringMonthly: d.isRecurringMonthly }
          : {}),
        expiryMode: nextExpiryMode,
        expiryDays: nextExpiryDays,
        ...(d.targetCompanyId !== undefined
          ? { targetCompanyId: d.targetCompanyId || null }
          : {}),
        ...(d.sortOrder !== undefined ? { sortOrder: d.sortOrder } : {}),
        version: nextVersion,
        versionHistory: [
          ...prevHistory,
          {
            version: nextVersion,
            name: nextName,
            emailCredits: nextCredits,
            price: nextPrice,
            currency: nextCurrency,
            expiryMode: nextExpiryMode,
            expiryDays: nextExpiryDays,
            updatedAt: new Date().toISOString(),
            updatedBy: context.user!.id,
          },
        ],
        updatedBy: context.user!.id,
      },
    });

    return formatResponse(true, updated, "Email credit package updated");
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  }
);

export const DELETE = withApiHandler(
  async (req: NextRequest) => {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return formatResponse(false, null, "Package id is required", 400);
    }

    // Soft-disable rather than hard-delete to preserve historical references
    const updated = await prisma.emailCreditPackage.update({
      where: { id },
      data: { isActive: false },
    });

    return formatResponse(true, updated, "Email credit package disabled");
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  }
);
