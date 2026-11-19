import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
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

  try {
    const updatedListing = await prisma.marketplaceListings.update({
      where: { id },
      data: {
        ...(showOnGhuba !== undefined && { showOnGhuba }),
        ...(ghubaAdminApproved !== undefined && { ghubaAdminApproved }),
        ...(ghubaStatus !== undefined && { ghubaStatus }),
        // If status is APPROVED, we automatically ensure adminApproved is true
        ...(ghubaStatus === "APPROVED" && { ghubaAdminApproved: true }),
        // If status is REJECTED, we might want to hide it automatically
        ...(ghubaStatus === "REJECTED" && { showOnGhuba: false }),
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
  allowedRoles: ["SUPER_ADMIN", "ADMIN"],
});

