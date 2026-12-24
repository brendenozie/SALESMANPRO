import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";
  // DELETE /api/admin/travel-users/[userId]
  async function handleDELETE(_request: Request, context: HandlerContext) {
    const companyId = context.companyId;
    const userId = context.params?.userId;
    if (!isValidObjectId(userId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    if (!companyId) return formatResponse(false, null, "Company context is required", 400);
    if (!userId) return formatResponse(false, null, "User ID is required", 400);

    try {
      const userToDelete = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, companyId: true },
      });

        if (!userToDelete || userToDelete.companyId !== companyId) {
          return formatResponse(false, null, "User not found or does not belong to this company", 404);
        }

        if (!(await mayEditLogin(companyId, userToDelete))) {

          return formatResponse(false, null, "Only traveller accounts can be deleted here. Staff are managed in Staff.", 403);

        }

        const client = await prisma.client.findFirst({ where: { userId, companyId }, select: { id: true, _count: { select: { Booking: true } } } });
        if (client?._count.Booking) return formatResponse(false, null, "This traveller has bookings, so the record must stay.", 409);

        await prisma.$transaction([prisma.client.deleteMany({ where: { userId, companyId } }), prisma.user.delete({ where: { id: userId } })]);


        try {
          await cacheDel(`tenant:${companyId}:travel-users:*`);
        await cacheDel(`admin:travel-users:${companyId}:*`);
      } catch { }

      return formatResponse(true, null, "User deleted successfully");
    } catch (error: any) {
      console.error(`Error deleting user ${userId}:`, error);
      if (error.code === "P2025") {
        return formatResponse(false, null, "User not found", 404);
      }
      return formatResponse(false, null, "Failed to delete user", 500);
    }
  }

const profile = z.object({
  name: z.string().trim().min(1, "Enter a name").max(150),
  phone: z.string().trim().max(40).nullish(),
  membershipType: z.string().trim().max(60).nullish(),
  membershipStatus: z.enum(["ACTIVE", "EXPIRED", "FROZEN", "PENDING"]),
  photoUrl: z.string().trim().max(2000).nullish(),
}).partial();

// PUT /api/admin/travel-users/[userId]: a traveller's profile. Their email is their sign-in, so it stays theirs.
async function handlePUT(request: Request, context: HandlerContext) {
  const companyId = context.companyId!;
  const userId = context.params?.userId;
  if (!isValidObjectId(userId)) return formatResponse(false, null, "Traveller not found", 404);
  const parsed = await parseJsonBody(request, profile);
  if (!parsed.success) return parsed.response;
  try {
    const client = await prisma.client.findFirst({ where: { userId, companyId }, include: { user: { select: { id: true, role: true, companyId: true } } } });
    if (!client || !(await mayEditLogin(companyId, client.user))) return formatResponse(false, null, "Traveller not found", 404);
    const { name, phone, ...membership } = parsed.data;
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { ...(name ? { name } : {}), ...(phone !== undefined ? { phone: phone || null } : {}) } }),
      prisma.client.update({ where: { id: client.id }, data: membership }),
    ]);
    await cacheDel(`tenant:${companyId}:travel-users:*`).catch(() => {});
    return formatResponse(true, null, "Saved");
  } catch (error) {
    console.error("[TRAVEL_USER_PUT]", error);
    return formatResponse(false, null, "Could not save this traveller", 500);
  }
}

export const PUT = withApiHandler(handlePUT, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "services.manage"], companyRecords: { userId: "user" } });

  export const DELETE = withApiHandler(handleDELETE, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["customers.delete"], companyRecords: { userId: "user" },
  });
