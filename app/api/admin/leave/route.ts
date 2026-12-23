import { holdsEverything } from "@/lib/rbac";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const patchLeaveSchema = z.object({
  requestId: objectIdSchema,
  status: z.string().trim().min(1, "Status is required"),
  adminNote: z.string().optional(),
});

export const GET = withApiHandler(
  async (request: Request, context) => {
    const { searchParams } = new URL(request.url);
    const companyId = context.companyId;
    const status = searchParams.get("status");

    if (!companyId) return formatResponse(false, null, "Authorized company ID is required", 400);

    try {
      const cacheKey = buildTenantCacheKey(companyId, "leave", { status });

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const requests = await prisma.leaveRequest.findMany({
        where: {
          companyId,
          ...(status && status !== "All" && { status: status.toUpperCase() as any }),
        },
        include: {
          user: { select: { name: true } },
          backupStaff: { select: { user: { select: { name: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      });

      try {
        await cacheSet(cacheKey, { data: requests }, 60);
      } catch (e) {}

      return formatResponse(true, { data: requests }, "Leave requests fetched", 200);
    } catch (error) {
      return formatResponse(false, null, "Failed to fetch leave", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.view", "staff.edit"], companyRecords: { requestId: "leaveRequest" } },
);

export const PATCH = withApiHandler(
  async (request: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized company ID is required", 400);

      const parsed = await parseJsonBody(request, patchLeaveSchema);
      if (!parsed.success) return parsed.response;

      const { requestId, status, adminNote } = parsed.data;

      const existing = await prisma.leaveRequest.findFirst({
        where: { id: requestId, companyId },
        select: { id: true, userId: true },
      });
      if (!existing) return formatResponse(false, null, "Leave request not found", 404);
      if (existing.userId === context.user?.id && !holdsEverything(context.authContext)) {
        return formatResponse(false, null, "Someone else must decide your own leave request", 403);
      }

      const updated = await prisma.leaveRequest.update({
        where: { id: existing.id },
        data: { status: status as any, adminNote },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:leave:*`),
          cacheDel(`admin:leave:*`),
        ]);
      } catch (e) {}
      return formatResponse(true, updated, "Leave request updated", 200);
    } catch (error) {
      return formatResponse(false, null, "Update failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.edit"], companyRecords: { requestId: "leaveRequest" } },
);
