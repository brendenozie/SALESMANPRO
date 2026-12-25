import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { listTickets } from "@/lib/properties/maintenance";

async function getMaintenanceTickets(_req: Request, context: HandlerContext) {
  if (!context.companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const tickets = await listTickets(context.companyId, { access: context.authContext, id: context.user?.id });
  return formatResponse(true, tickets, "Maintenance tickets fetched successfully", 200);
}

export const GET = withApiHandler(getMaintenanceTickets, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] });
