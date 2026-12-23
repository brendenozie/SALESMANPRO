/**
 * lib/orders/orderViewer.ts
 *
 * Who is looking at an order. A tracking number is printed on the parcel and known to the rider,
 * so it shows progress only. Contact details, the address and the handover code are the buyer's.
 */
import prisma from "@/server/db/prismadb";
import { isEmailVerifiedForAccess } from "@/lib/auth/authorization";

export interface OrderViewer {
  id: string;
  email: string | null;
  consumerIds: string[];
  isPlatformStaff: boolean;
}

export async function getOrderViewer(user: { id?: string | null; role?: string | null } | null | undefined): Promise<OrderViewer | null> {
  if (!user?.id) return null;
  const [account, consumers] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { email: true, emailVerified: true } }),
    prisma.consumer.findMany({ where: { userId: user.id }, select: { id: true }, take: 50 }),
  ]);
  const role = String(user.role || "").toUpperCase();
  return {
    id: user.id,
    email: account?.email && isEmailVerifiedForAccess(account.emailVerified as any) ? account.email.toLowerCase() : null,
    consumerIds: [user.id, ...consumers.map((c) => c.id)],
    isPlatformStaff: role === "SUPER_ADMIN" || role === "GHUBA_ADMIN",
  };
}

export function maySeeOrder(order: { consumerId?: string | null; email?: string | null } | null | undefined, viewer: OrderViewer | null | undefined): boolean {
  if (!order || !viewer) return false;
  if (viewer.isPlatformStaff) return true;
  if (order.consumerId && viewer.consumerIds.includes(order.consumerId)) return true;
  return Boolean(viewer.email && order.email && order.email.toLowerCase() === viewer.email);
}

/** Prisma filter for the orders this person placed. */
export const ordersOf = (viewer: OrderViewer) => ({
  OR: [
    { consumerId: { in: viewer.consumerIds } },
    ...(viewer.email ? [{ email: { equals: viewer.email, mode: "insensitive" as const } }] : []),
  ],
});

export const maskPhone = (phone?: string | null) => {
  const s = String(phone || "").trim();
  return !s ? null : s.length > 4 ? `***${s.slice(-4)}` : "****";
};
export const maskEmail = (email?: string | null) => {
  const [name, domain] = String(email || "").split("@");
  return name && domain ? `${name[0]}***@${domain}` : null;
};
export const maskName = (name?: string | null) => {
  const [first, last] = String(name || "").trim().split(/\s+/);
  return !first ? null : last ? `${first} ${last[0]}.` : `${first[0]}***`;
};
/** Keeps the area, drops the street and door. */
export const maskAddress = (address?: string | null) => {
  const parts = String(address || "").split(",").map((p) => p.trim()).filter(Boolean);
  return parts.length >= 3 ? parts.slice(-2).join(", ") : parts.length === 2 ? parts[1] : null;
};
