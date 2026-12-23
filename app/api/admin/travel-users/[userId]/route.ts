import { mayEditLogin } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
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

        await prisma.user.delete({ where: { id: userId } });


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

  export const DELETE = withApiHandler(handleDELETE, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["customers.delete"], companyRecords: { userId: "user" },
  });
