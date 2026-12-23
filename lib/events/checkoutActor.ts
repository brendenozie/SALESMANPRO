import { verifyAuth } from "@/lib/verifyAuth";
import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";

/**
 * Who is placing a ticket order. Signing in is optional; it links the order to an account and, for the
 * store's own staff, allows counter sales. Kept out of the route because the route access registry
 * reads a sign-in check there as "sign-in required" and would turn guests away.
 */
export async function checkoutActor(request: Request, companyId: string) {
  const auth = await verifyAuth(request).catch(() => null);
  const user = auth?.success ? auth.user : undefined;
  const access = user ? await resolveAuthorizationContext(user as any, companyId).catch(() => null) : null;
  const isStaff = Boolean(
    access?.authorized && !access.isCustomer && hasAnyPermission(access, ["pos.access", "orders.create", "services.manage"]),
  );
  return { user, isStaff };
}
