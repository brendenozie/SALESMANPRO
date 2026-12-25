import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { transferResident } from "@/lib/properties/tenancies";
import { PropertyError } from "@/lib/properties/units";

const id = z.string().refine(isValidObjectId);
const schema = z.object({ allocationId: id, targetRoomId: id }).passthrough();

async function transferHandler(req: Request, context: HandlerContext) {
  if (!context.companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return formatResponse(false, null, "Valid allocationId and targetRoomId are required", 400);
  try {
    return formatResponse(true, await transferResident(context.companyId, parsed.data.allocationId, parsed.data.targetRoomId), "Transfer completed successfully", 200);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

export const PATCH = withApiHandler(transferHandler, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] });
