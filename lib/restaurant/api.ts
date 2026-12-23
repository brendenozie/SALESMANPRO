import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, type ApiHandlerOptions, type HandlerContext } from "@/lib/hooks/withApiHandler";
import { PosPaymentError } from "@/lib/pos/posMpesaSettlement";
import type { PermissionId } from "@/lib/rbac/permissions";
import { OrderRefusedError } from "./orderPolicies";

type Handler = (req: any, context: HandlerContext) => Promise<Response>;

/** A restaurant staff API: signed in, right company, holding one of `anyOf`. A refusal reaches the screen as its own message. */
export function restaurantApi(anyOf: PermissionId[], handler: Handler, options: ApiHandlerOptions = {}) {
  return withApiHandler(
    async (req: any, context: HandlerContext) => {
      if (!context.companyId) return formatResponse(false, null, "Authorized companyId is required", 403);
      try {
        return await handler(req, context);
      } catch (e: any) {
        if (e instanceof OrderRefusedError || e instanceof PosPaymentError) return formatResponse(false, null, e.message, e.status);
        throw e;
      }
    },
    { requireAuth: true, requireTenant: true, requiredPermissions: anyOf, ...options }
  );
}

export const actorOf = (context: HandlerContext) => ({
  id: context.user?.id || null,
  name: context.user?.name || "Staff",
  role: context.authContext?.roleName || context.user?.role || "STAFF",
});
