import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { checkOut } from "@/lib/properties/tenancies";
import { PropertyError } from "@/lib/properties/units";

/** `userId` is what older screens call the resident's member id. */
async function checkoutResident(req: Request, context: HandlerContext) {
  if (!context.companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const body: any = (await req.json().catch(() => null)) || {};
  const memberId = body.memberId || body.userId;
  const target = body.allocationId || memberId;
  if (!isValidObjectId(target)) return formatResponse(false, null, "Valid memberId or allocationId is required", 400);
  try {
    const done = await checkOut(context.companyId, body.allocationId ? { allocationId: body.allocationId } : { memberId });
    return formatResponse(true, done, "Resident checked out successfully", 200);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

export const PATCH = withApiHandler(checkoutResident, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] });
export const POST = withApiHandler(checkoutResident, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] });
