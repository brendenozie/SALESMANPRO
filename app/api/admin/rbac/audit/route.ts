import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { getRbacAuditLogs } from "@/lib/rbac";

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const { searchParams } = new URL(req.url);
    const staffId = searchParams.get("staffId") || undefined;
    const roleId = searchParams.get("roleId") || undefined;
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10) || 50, 200);

    const logs = await getRbacAuditLogs(companyId, {
      targetStaffId: staffId,
      targetRoleId: roleId,
      limit,
    });

    return formatResponse(true, logs, "RBAC audit logs fetched successfully", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["roles.view", "roles.manage", "staff.assign_roles"],
  },
);
