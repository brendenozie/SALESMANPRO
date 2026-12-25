import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { checkOut } from "@/lib/properties/tenancies";
import { PropertyError } from "@/lib/properties/units";

const schema = z.object({ allocationId: z.string().refine(isValidObjectId) }).passthrough();

async function checkoutHandler(req: Request, context: HandlerContext) {
  if (!context.companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return formatResponse(false, null, "Valid Allocation ID is required", 400);
  try {
    return formatResponse(true, await checkOut(context.companyId, { allocationId: parsed.data.allocationId }), "Resident checked out successfully", 200);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

export const PATCH = withApiHandler(checkoutHandler, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] });
