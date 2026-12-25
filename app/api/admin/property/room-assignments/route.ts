import { roomAssignments } from "@/lib/properties/roomAssignments";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

// Not cached: the screen reloads this straight after moving someone.
async function getRoomAssignments(_req: Request, context: HandlerContext) {
  if (!context.companyId) return formatResponse(false, null, "Tenant context is required", 403);
  return formatResponse(true, await roomAssignments(context.companyId), "Room assignments fetched successfully", 200);
}

export const GET = withApiHandler(getRoomAssignments, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] });
