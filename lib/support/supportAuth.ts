/**
 * lib/support/supportAuth.ts
 *
 * Centralized RBAC and multi-tenant authorization helpers for the Support & Ticketing APIs.
 * Ensures consistent enforcement of ownership, tenant boundaries, and internal-note isolation.
 */

export interface SupportActor {
  userId?: string;
  email?: string;
  name?: string;
  role: string;
  companyId?: string;
  storeId?: string;
  isSuperAdmin: boolean;
  isTenantAdmin: boolean;
}

export interface TicketAccessTarget {
  id: string;
  companyId?: string | null;
  storeId?: string | null;
  customerId?: string | null;
  customerEmail: string;
}

/**
 * Normalizes a NextAuth session user into a SupportActor.
 * Returns null if the session is unauthenticated.
 */
export function resolveSupportActor(session: any): SupportActor | null {
  const user = session?.user as any;
  if (!user || (!user.id && !user.email)) {
    return null;
  }

  const role = String(user.role || "CUSTOMER").toUpperCase();
  const isSuperAdmin = role === "SUPER_ADMIN";
  const isTenantAdmin = !isSuperAdmin && (role === "ADMIN" || role === "OWNER" || role === "MANAGER");

  return {
    userId: user.id ? String(user.id) : undefined,
    email: user.email ? String(user.email).toLowerCase().trim() : undefined,
    name: user.name ? String(user.name) : undefined,
    role,
    companyId: user.companyId ? String(user.companyId) : undefined,
    storeId: user.storeId ? String(user.storeId) : undefined,
    isSuperAdmin,
    isTenantAdmin,
  };
}

/**
 * Checks whether the actor is the submitter/owner of the ticket.
 */
export function isTicketOwner(actor: SupportActor, ticket: TicketAccessTarget): boolean {
  if (actor.userId && ticket.customerId && ticket.customerId === actor.userId) {
    return true;
  }
  if (actor.email && ticket.customerEmail.toLowerCase().trim() === actor.email) {
    return true;
  }
  return false;
}

/**
 * Checks whether the actor is authorized to read the ticket.
 * - SUPER_ADMIN: platform-wide access
 * - Tenant ADMIN/MANAGER: scoped to their own companyId (or their own submitted tickets)
 * - Customer/User: scoped strictly to their own submitted tickets
 */
export function canViewTicket(actor: SupportActor, ticket: TicketAccessTarget): boolean {
  if (actor.isSuperAdmin) return true;
  if (isTicketOwner(actor, ticket)) return true;
  if (actor.isTenantAdmin && actor.companyId && ticket.companyId === actor.companyId) {
    return true;
  }
  return false;
}

/**
 * Checks whether the actor is authorized to post a message on the ticket.
 */
export function canPostTicketMessage(actor: SupportActor, ticket: TicketAccessTarget): boolean {
  return canViewTicket(actor, ticket);
}

/**
 * Checks whether the actor is authorized to submit CSAT feedback on the ticket.
 */
export function canSubmitCsat(actor: SupportActor, ticket: TicketAccessTarget): boolean {
  if (isTicketOwner(actor, ticket)) return true;
  if (actor.isTenantAdmin && actor.companyId && ticket.companyId === actor.companyId) {
    return true;
  }
  return false;
}
