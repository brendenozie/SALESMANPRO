/**
 * app/api/super-admin/ai/packages/route.ts
 *
 * Super Admin CRUD endpoint for managing AI Credit Purchase Packages.
 * Configures platform-wide pricing tiers, credit quotas, currencies, and feature highlights.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { creditLedger } from "@/lib/ai/creditLedger";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

    const createPackageSchema = z.object({
      name: z.string().trim().min(1, "name, credits (number), and price (number) are required."),
      credits: z.number(),
      price: z.number(),
      currency: z.string().trim().optional(),
      description: z.string().trim().optional().nullable(),
      badge: z.string().trim().optional().nullable(),
      isPopular: z.boolean().optional(),
      isActive: z.boolean().optional(),
      features: z.array(z.string()).optional(),
    });

    const updatePackageSchema = z.object({
      id: objectIdSchema,
      name: z.string().trim().optional(),
      credits: z.number().optional(),
      price: z.number().optional(),
      currency: z.string().trim().optional(),
      description: z.string().trim().optional().nullable(),
      badge: z.string().trim().optional().nullable(),
      isPopular: z.boolean().optional(),
      isActive: z.boolean().optional(),
      features: z.array(z.string()).optional(),
    });

        export const GET = withApiHandler(
          async () => {
            try {
              let packages = await prisma.aIPackage.findMany({
                orderBy: { price: "asc" },
                take: 100,
              });

              if (packages.length === 0) {
                await creditLedger.seedDefaultPackages();
                packages = await prisma.aIPackage.findMany({
                  orderBy: { price: "asc" },
                  take: 100,
                });
              }

              return NextResponse.json({
                success: true,
                packages,
              });
            } catch (error) {
              console.error("[SUPER_ADMIN_AI_PACKAGES_GET_ERROR]", error);
              return NextResponse.json({ success: false, error: "Failed to fetch AI packages" }, { status: 500 });
            }
          },
          { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
        );

    export const POST = withApiHandler(
      async (req) => {
        try {
          const parsed = await parseJsonBody(req, createPackageSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

              const {
                name,
                credits,
                price,
                currency = "USD",
                description,
                badge,
                isPopular = false,
                isActive = true,
                features = [],
              } = parsed.data;

              const created = await prisma.aIPackage.create({
                data: {
                  name: name.trim(),
                  credits: Math.max(1, Math.round(credits)),
                  price: Math.max(0, Number(price)),
                  currency: currency.trim().toUpperCase(),
                  description: description?.trim() || null,
                  badge: badge?.trim() || null,
                  isPopular: Boolean(isPopular),
                  isActive: Boolean(isActive),
                  features: Array.isArray(features) ? features.map((f) => f.trim()).filter(Boolean) : [],
                },
              });

                return NextResponse.json({ success: true, package: created }, { status: 201 });
              } catch (error) {
                console.error("[SUPER_ADMIN_AI_PACKAGES_POST_ERROR]", error);
                return NextResponse.json({ success: false, error: "Failed to create AI package" }, { status: 500 });
              }
            },
            { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

    export const PUT = withApiHandler(
      async (req) => {
        try {
          const parsed = await parseJsonBody(req, updatePackageSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

      const { id, name, credits, price, currency, description, badge, isPopular, isActive, features } =
      parsed.data;

        const existing = await prisma.aIPackage.findUnique({ where: { id } });
        if (!existing) {
          return NextResponse.json({ success: false, error: "Package not found." }, { status: 404 });
        }

        const updated = await prisma.aIPackage.update({
          where: { id },
          data: {
            name: name !== undefined ? name.trim() : existing.name,
            credits: credits !== undefined ? Math.max(1, Math.round(credits)) : existing.credits,
            price: price !== undefined ? Math.max(0, Number(price)) : existing.price,
            currency: currency !== undefined ? currency.trim().toUpperCase() : existing.currency,
            description: description !== undefined ? description?.trim() || null : existing.description,
            badge: badge !== undefined ? badge?.trim() || null : existing.badge,
            isPopular: isPopular !== undefined ? Boolean(isPopular) : existing.isPopular,
            isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
            features: Array.isArray(features)
              ? features.map((f) => f.trim()).filter(Boolean)
              : existing.features,
          },
        });

          return NextResponse.json({ success: true, package: updated });
        } catch (error) {
          console.error("[SUPER_ADMIN_AI_PACKAGES_PUT_ERROR]", error);
          return NextResponse.json({ success: false, error: "Failed to update AI package" }, { status: 500 });
        }
      },
      { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

      export const DELETE = withApiHandler(
        async (req) => {
          try {
            const { searchParams } = new URL(req.url);
            const id = searchParams.get("id");

      if (!id || !isValidObjectId(id)) {
        return NextResponse.json({ success: false, error: "Valid id parameter is required." }, { status: 400 });
      }

            await prisma.aIPackage.delete({ where: { id } });
            return NextResponse.json({ success: true, message: "Package removed successfully." });
          } catch (error) {
            console.error("[SUPER_ADMIN_AI_PACKAGES_DELETE_ERROR]", error);
            return NextResponse.json({ success: false, error: "Failed to delete AI package" }, { status: 500 });
          }
    },
    { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
