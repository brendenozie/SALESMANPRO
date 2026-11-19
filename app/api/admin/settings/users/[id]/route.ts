import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/settings/users/[id]/route.ts
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";

import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// PUT /api/settings/users/[id] - Update user
async function updateUser(req: Request, { params }: { params: { id: string } }) {
  
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  if (!id) return formatResponse(false, null, "User ID is required", 400);

  try {
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, email, role, status } = body;

    const updatedUser = await prisma.user.update({
      where: { id },
      data: { name, email, role, status },
    });

    
    try {
      await cacheDel(`tenant:${id}:users:*`);
      await cacheDel(`admin:users:*`);
    } catch (e) {}
    return formatResponse(true, updatedUser, "User updated successfully", 200);
  } catch (error: any) {
    console.error("Failed to update user:", error);
    return formatResponse(false, null, "Failed to update user", 500);
  }
}

// DELETE /api/settings/users/[id] - Delete user
async function deleteUser(req: Request, { params }: { params: { id: string } }) {
  
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  if (!id) return formatResponse(false, null, "User ID is required", 400);

  try {
    await prisma.user.delete({
      where: { id },
    });

    
    try {
      await cacheDel(`tenant:${id}:users:*`);
      await cacheDel(`admin:users:*`);
    } catch (e) {}
    return formatResponse(true, null, "User deleted successfully", 200);
  } catch (error: any) {
    console.error("Failed to delete user:", error);
    return formatResponse(false, null, "Failed to delete user", 500);
  }
}

// Export handlers wrapped with withApiHandler
export const PUT = withApiHandler(updateUser);
export const DELETE = withApiHandler(deleteUser);
