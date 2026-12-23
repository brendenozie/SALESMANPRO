import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { cacheDel } from "@/lib/cache";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const bulkActionSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(100),
  action: z.enum([
    "PUBLISH",
    "UNPUBLISH",
    "FEATURE",
    "UNFEATURE",
    "ARCHIVE",
    "RESTORE",
    "DELETE",
  ]),
});

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Tenant companyId is required", 400);
    }
    if (!hasNonprofitCapability(context.user, "PROJECT_MANAGE", context.permissions) && !context.authContext?.isCompanyOwner) {
      return formatResponse(false, null, "Forbidden: Insufficient permissions for bulk project actions", 403);
    }

    const parsed = await parseJsonBody(request, bulkActionSchema);
    if (!parsed.success) return parsed.response;

    const { ids, action } = parsed.data;
    const validIds = Array.from(new Set(ids)).filter((id) => isValidObjectId(id));
    if (validIds.length === 0) {
      return formatResponse(false, null, "No valid project IDs provided", 400);
    }

    const where = { id: { in: validIds }, companyId };

    let affectedCount = 0;
    if (action === "DELETE") {
      const res = await prisma.project.deleteMany({ where });
      affectedCount = res.count;
    } else {
      const dataMap: Record<string, any> = {
        PUBLISH: { isPublic: true },
        UNPUBLISH: { isPublic: false },
        FEATURE: { isFeatured: true, isPublic: true },
        UNFEATURE: { isFeatured: false },
        ARCHIVE: { status: "ARCHIVED" },
        RESTORE: { status: "ONGOING" },
      };
      const res = await prisma.project.updateMany({
        where,
        data: dataMap[action],
      });
      affectedCount = res.count;
    }

    try {
      await cacheDel(`tenant:${companyId}:projects:*`);
      await cacheDel(`admin:projects:*`);
      await revalidateCompanyCache(companyId);
    } catch {}

    return formatResponse(
      true,
      { affectedCount, action },
      `Updated ${affectedCount} project(s)`,
      200
    );
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { ids: "project" } }
);
