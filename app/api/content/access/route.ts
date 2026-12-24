import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import prisma from "@/server/db/prismadb";
import { authOptions } from "@/lib/auth";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { checkMediaAccess } from "@/lib/media/access";
import { getMediaItem, toMediaKind } from "@/lib/media/catalogue";

/** Whether the signed-in person may open an item, and the protected parts of it when they may. */
export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const contentId = searchParams.get("contentId");
    if (!isValidObjectId(contentId)) {
      return NextResponse.json({ error: "Missing or invalid contentId" }, { status: 400 });
    }
    const kind = toMediaKind(searchParams.get("contentType") || "BLOG");
    const item = kind ? await getMediaItem(kind, contentId) : null;
    if (!item) return NextResponse.json({ error: "This item is not available." }, { status: 404 });

    const session = await getServerSession(authOptions);
    const viewer = session?.user as any;
    const access = await checkMediaAccess(item, viewer);
    const terms = { title: item.title, isPremium: item.isPremium, price: item.price, currency: item.currency };

    if (!access.allowed) {
      if (access.reason === "NOT_FOUND") return NextResponse.json({ error: "This item is not available." }, { status: 404 });
      if (access.reason === "RIGHTS") {
        return NextResponse.json({ ...terms, hasAccess: false, rightsBlocked: true, rightsStatus: item.rightsStatus, reason: item.rightsReason });
      }
      // Lets a page that is waiting for M-Pesa say so when the customer cancels.
      const lastPayment = viewer?.id
        ? await prisma.contentAccess.findFirst({
            where: { userId: viewer.id, contentId: item.id, createdAt: { gte: new Date(Date.now() - 15 * 60_000) } },
            orderBy: { createdAt: "desc" },
            select: { paymentStatus: true },
          })
        : null;
      return NextResponse.json({
        ...terms,
        hasAccess: false,
        photoCount: item.photoCount,
        ...(access.requiresLogin ? { requiresLogin: true } : {}),
        paymentStatus: lastPayment?.paymentStatus || null,
      });
    }

    const article =
      item.kind === "BLOG"
        ? await prisma.blog.findUnique({ where: { id: item.id }, select: { content: true, blocks: true } })
        : null;
    return NextResponse.json({
      ...terms,
      hasAccess: true,
      ...(access.via === "STAFF" ? { isAdminBypass: true } : {}),
      grantedBySubscription: access.via === "MEMBERSHIP",
      subscriptionPlan: access.planName,
      purchasedAt: access.purchasedAt || null,
      accessId: access.accessId || null,
      content: article?.content ?? null,
      blocks: article?.blocks ?? null,
      photos: item.photos,
      photoCount: item.photoCount,
    });
  } catch (error: any) {
    console.error("[ContentAccess] Error verifying access:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
