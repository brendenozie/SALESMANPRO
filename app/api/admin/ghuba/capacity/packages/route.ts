import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { ensureDefaultCapacityPackages } from "@/lib/marketplace/listingCapacityService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const createCapacityPackageSchema = z.object({
  name: z.string().trim().min(1, "Name, listingSlots, and price are required"),
  listingSlots: z.union([z.number(), z.string()]),
  price: z.union([z.number(), z.string()]),
  currency: z.string().trim().optional().default("KES"),
  description: z.string().optional(),
  features: z.array(z.string()).optional().default([]),
  isPromotional: z.boolean().optional().default(false),
  promoPrice: z.union([z.number(), z.string()]).optional().nullable(),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.union([z.number(), z.string()]).optional().default(0),
});

const patchCapacityPackageSchema = z.object({
  id: objectIdSchema,
  name: z.string().trim().optional(),
  listingSlots: z.union([z.number(), z.string()]).optional(),
  price: z.union([z.number(), z.string()]).optional(),
  currency: z.string().trim().optional(),
  description: z.string().optional().nullable(),
  features: z.array(z.string()).optional(),
  isPromotional: z.boolean().optional(),
  promoPrice: z.union([z.number(), z.string()]).optional().nullable(),
  isActive: z.boolean().optional(),
  sortOrder: z.union([z.number(), z.string()]).optional(),
});

export const GET = withApiHandler(
  async () => {
    try {
      let packages = await (prisma as any).listingCapacityPackage.findMany({
        orderBy: { sortOrder: "asc" },
        include: {
          _count: {
            select: { purchases: true },
          },
        },
        take: 100,
      });

      if (!packages || packages.length === 0) {
        await ensureDefaultCapacityPackages();
        packages = await (prisma as any).listingCapacityPackage.findMany({
          orderBy: { sortOrder: "asc" },
          include: {
            _count: {
              select: { purchases: true },
            },
          },
          take: 100,
        });
      }

      return NextResponse.json({ success: true, packages });
    } catch (error) {
      console.error("Error in superadmin GET capacity packages:", error);
      return NextResponse.json({ error: "Failed to load packages" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"] }
);

export const POST = withApiHandler(
  async (req) => {
    try {
      const parsed = await parseJsonBody(req, createCapacityPackageSchema);
      if (!parsed.success) {
        return parsed.response;
      }

      const {
        name,
        listingSlots,
        price,
        currency,
        description,
        features,
        isPromotional,
        promoPrice,
        isActive,
        sortOrder,
      } = parsed.data;

      const slug = name
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, "")
        .replace(/[\s_-]+/g, "-")
        .replace(/^-+|-+$/g, "");

      const newPackage = await (prisma as any).listingCapacityPackage.create({
        data: {
          name,
          slug: `${slug}-${Date.now().toString(36)}`,
          listingSlots: Number(listingSlots),
          price: Number(price),
          currency,
          description,
          features: Array.isArray(features) ? features : [],
          isPromotional: Boolean(isPromotional),
          promoPrice: promoPrice != null ? Number(promoPrice) : null,
          isActive: Boolean(isActive),
          sortOrder: Number(sortOrder),
        },
      });

      return NextResponse.json({ success: true, package: newPackage }, { status: 201 });
    } catch (error) {
      console.error("Error in superadmin POST capacity package:", error);
      return NextResponse.json({ error: "Failed to create package" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"] }
);

export const PATCH = withApiHandler(
  async (req) => {
    try {
      const parsed = await parseJsonBody(req, patchCapacityPackageSchema);
      if (!parsed.success) {
        return parsed.response;
      }

      const {
        id,
        name,
        listingSlots,
        price,
        currency,
        description,
        features,
        isPromotional,
        promoPrice,
        isActive,
        sortOrder,
      } = parsed.data;

      const updateData: any = {};
      if (name) updateData.name = name;
      if (listingSlots != null) updateData.listingSlots = Number(listingSlots);
      if (price != null) updateData.price = Number(price);
      if (currency) updateData.currency = currency;
      if (description !== undefined) updateData.description = description;
      if (Array.isArray(features)) updateData.features = features;
      if (typeof isPromotional === "boolean") updateData.isPromotional = isPromotional;
      if (promoPrice !== undefined)
        updateData.promoPrice = promoPrice != null ? Number(promoPrice) : null;
      if (typeof isActive === "boolean") updateData.isActive = isActive;
      if (sortOrder != null) updateData.sortOrder = Number(sortOrder);

      const updated = await (prisma as any).listingCapacityPackage.update({
        where: { id },
        data: updateData,
      });

      return NextResponse.json({ success: true, package: updated });
    } catch (error) {
      console.error("Error in superadmin PATCH capacity package:", error);
      return NextResponse.json({ error: "Failed to update package" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"] }
);
