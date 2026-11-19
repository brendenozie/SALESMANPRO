import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/users/[id]/route.ts
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// PUT /api/users/[id]
// Handles updating an existing user
async function handlePUT(
  request: Request,
  context: any
) {
  try {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const raw_body = await request.json().catch(() => ({}));
    const parsed_body = portalPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
    const body = parsed_body.data as any;
    const companyId = context.companyId || context.user?.companyId || body.companyId;
    const { companyId: _bodyCompanyId, ...userData } = body;

    if (!id) {
      return formatResponse(false, null, "User ID is required", 400);
    }

    const existingUser = await prisma.user.findUnique({ where: { id } });
    if (!existingUser) {
      return formatResponse(false, null, "User not found", 404);
    }

    let updateData: any = { ...userData };

    if (companyId) {
      updateData.company = { connect: { id: companyId } };
    } else {
      updateData.company = { disconnect: true };
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
    });


    try {
      await cacheDel(`tenant:${companyId}:users:*`);
      await cacheDel(`admin:users:*`);
    } catch (e) { }
    return formatResponse(true, updatedUser, "User updated successfully", 200);
  } catch (error: any) {
    console.error("Error updating user:", error);
    console.error("[PUT /api/admin/messages-users/[id]] Error:", error);
    return formatResponse(false, null, "Failed to update user", 500);
  }
}

// DELETE /api/users/[id]
// Handles deleting a user
async function handleDELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    if (!id) {
      return formatResponse(false, null, "User ID is required", 400);
    }

    const existingUser = await prisma.user.findUnique({ where: { id } });
    if (!existingUser) {
      return formatResponse(false, null, "User not found", 404);
    }

    await prisma.user.delete({ where: { id } });


    try {
      await cacheDel(`tenant:${'global'}:users:*`);
      await cacheDel(`admin:users:*`);
    } catch (e) { }
    return formatResponse(true, null, "User deleted successfully", 204);
  } catch (error: any) {
    console.error("Error deleting user:", error);
    console.error("[DELETE /api/admin/messages-users/[id]] Error:", error);
    return formatResponse(false, null, "Failed to delete user", 500);
  }
}

// Export handlers wrapped with withApiHandler
export const PUT = withApiHandler(handlePUT);
export const DELETE = withApiHandler(handleDELETE);
