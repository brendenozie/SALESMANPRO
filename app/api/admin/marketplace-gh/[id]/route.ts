import { mayManageListing } from "@/lib/marketplace/listingAccess";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { isWebsiteOnlyService } from "@/lib/marketplace/websiteOnly";
import { enforceMarketplaceAccess, enforceMarketplaceItemLimit } from "@/lib/subscriptions/enforce-limits";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function handlePatch(
  request: Request,
  context: any
) {
  const rawParams = context.params;
  const resolvedParams = rawParams instanceof Promise ? await rawParams : rawParams;
  const id = resolvedParams?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  if (!id) {
    return formatResponse(false, null, "Listing ID is required", 400);
  }

  const raw_body = await request.json().catch(() => ({}));
  const parsed_body = portalPayloadSchema.safeParse(raw_body);
  if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
  const body = parsed_body.data as any;
  if (!body) {
    return formatResponse(false, null, "Invalid request body", 400);
  }

  const { showOnGhuba, ghubaAdminApproved, ghubaStatus } = body;
  const role = String(context.user?.role || "").toUpperCase();
  const isGlobalMod = role === "SUPER_ADMIN" || role === "GHUBA_ADMIN";

  try {
    const existing = await prisma.marketplaceListings.findUnique({ where: { id }, select: { id: true, companyId: true, itemType: true, propertyTypeId: true, showOnGhuba: true } });
    if (!existing) return formatResponse(false, null, "Listing not found", 404);
    if (!isGlobalMod) {
      if (existing.companyId !== context.companyId) return formatResponse(false, null, "Listing not found", 404);
      if (!mayManageListing(context.permissions, existing)) {
        return formatResponse(false, null, "Your role cannot change this kind of listing", 403);
      }
      if (ghubaAdminApproved !== undefined || ghubaStatus !== undefined) {
        return formatResponse(false, null, "Only Ghuba administrators can moderate approval status", 403);
      }
      // Website-only services were saved without a plan check, so it happens when they move to Ghuba.
      if (existing.companyId && showOnGhuba !== undefined && showOnGhuba !== false && isWebsiteOnlyService(existing)) {
        for (const enforce of [enforceMarketplaceAccess, enforceMarketplaceItemLimit]) {
          const check = await enforce(existing.companyId);
          if (!check.allowed) return formatResponse(false, { upgradeRequired: check.upgradeRequired }, check.message, 403);
        }
      }
    }
    const updatedListing = await prisma.marketplaceListings.update({
      where: { id },
      data: {
        ...(showOnGhuba !== undefined && { showOnGhuba }),
        ...(isGlobalMod && ghubaAdminApproved !== undefined && { ghubaAdminApproved }),
        ...(isGlobalMod && ghubaStatus !== undefined && { ghubaStatus }),
        ...(isGlobalMod && ghubaStatus === "APPROVED" && { ghubaAdminApproved: true }),
        ...(isGlobalMod && ghubaStatus === "REJECTED" && { showOnGhuba: false }),
      },
    });

    return NextResponse.json(updatedListing);
  } catch (error: any) {
    console.error("[GET /api/admin/marketplace-gh/[id]] Error:", error);
    return NextResponse.json({ error: "Failed to fetch marketplace listing" }, { status: 500 });
  }
}

export const PATCH = withApiHandler(handlePatch, {
  requireAuth: true,
  requiredPermissions: ["products.edit", "products.publish", "services.manage", "property.manage"],
});

