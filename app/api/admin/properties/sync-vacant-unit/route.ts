import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { PropertyError, publishUnit } from "@/lib/properties/units";

const schema = z.object({ roomId: z.string().refine(isValidObjectId) }).passthrough();

/** Puts a vacant unit on the website. */
async function syncVacantUnitToListing(req: Request, context: HandlerContext) {
  if (!context.companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return formatResponse(false, null, "Invalid roomId", 400);
  try {
    const { listing, created } = await publishUnit(context.companyId, parsed.data.roomId);
    return formatResponse(true, listing, created ? "Unit published on the website" : "Website listing updated", created ? 201 : 200);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

export const POST = withApiHandler(syncVacantUnitToListing, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] });
