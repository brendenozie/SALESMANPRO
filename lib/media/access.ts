/**
 * lib/media/access.ts
 *
 * Whether a person may open a media item. Used by the access check, playback and checkout.
 */
import prisma from "@/server/db/prismadb";
import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";
import type { MediaItem } from "./catalogue";
import { hasActiveMediaSubscription } from "./subscriptions";

export interface MediaViewer {
  id?: string | null;
  email?: string | null;
  [key: string]: unknown;
}

export type MediaAccess =
  | { allowed: true; via: "STAFF" | "FREE" | "PURCHASE" | "MEMBERSHIP"; planName?: string; purchasedAt?: Date; accessId?: string }
  | { allowed: false; reason: "NOT_FOUND" | "RIGHTS" | "SIGN_IN" | "PAYMENT"; requiresLogin: boolean };

/** Staff who work on content may preview anything of their own store, published or not. */
export async function isContentStaff(viewer: MediaViewer | null | undefined, companyId: string) {
  if (!viewer?.id) return false;
  const auth = await resolveAuthorizationContext(viewer as any, companyId);
  return auth.authorized && !auth.isCustomer && hasAnyPermission(auth, ["cms.view", "cms.publish"]);
}

export function buyerWhere(viewer: MediaViewer | null | undefined) {
  return [
    ...(viewer?.id ? [{ userId: viewer.id }, { consumerId: viewer.id }] : []),
    ...(viewer?.email ? [{ customerId: viewer.email }] : []),
  ];
}

export async function checkMediaAccess(item: MediaItem, viewer: MediaViewer | null | undefined): Promise<MediaAccess> {
  if (await isContentStaff(viewer, item.companyId)) return { allowed: true, via: "STAFF" };

  const signedIn = Boolean(viewer?.id);
  if (!item.isPublic) return { allowed: false, reason: "NOT_FOUND", requiresLogin: false };
  if (item.rightsReason) return { allowed: false, reason: "RIGHTS", requiresLogin: false };
  if (item.membersOnly && !signedIn) return { allowed: false, reason: "SIGN_IN", requiresLogin: true };
  if (!item.isPremium) return { allowed: true, via: "FREE" };

  const buyer = buyerWhere(viewer);
  if (buyer.length === 0) return { allowed: false, reason: "PAYMENT", requiresLogin: true };

  const purchase = await prisma.contentAccess.findFirst({
    where: {
      companyId: item.companyId,
      contentId: { in: [item.id, ...item.soldThrough] },
      paymentStatus: "COMPLETED",
      OR: buyer,
    },
    select: { id: true, createdAt: true },
  });
  if (purchase) return { allowed: true, via: "PURCHASE", purchasedAt: purchase.createdAt, accessId: purchase.id };

  const membership = await hasActiveMediaSubscription(item.companyId, { userId: viewer?.id, userEmail: viewer?.email });
  if (membership.active) return { allowed: true, via: "MEMBERSHIP", planName: membership.planName };
  return { allowed: false, reason: "PAYMENT", requiresLogin: !signedIn };
}
