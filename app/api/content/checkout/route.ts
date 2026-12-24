import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api/parseBody";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { checkMediaAccess } from "@/lib/media/access";
import { getMediaItem, toMediaKind } from "@/lib/media/catalogue";
import { PurchaseError, startPurchase } from "@/lib/media/purchases";

const checkoutSchema = z.object({
  contentType: z.string().max(40).default("BLOG"),
  contentId: z.string().max(64),
  companyId: z.string().max(64).nullish(),
  phoneNumber: z.string().max(40).nullish(),
  paymentMethod: z.string().max(40).nullish(),
  reference: z.string().max(200).nullish(),
});

/** Buys one item. The price and the seller come from the item itself, never from the request. */
export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed = await parseJsonBody(req, checkoutSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;

    const kind = toMediaKind(body.contentType);
    const item = kind ? await getMediaItem(kind, body.contentId) : null;
    if (!item || !item.isPublic) return NextResponse.json({ error: "This item is not available." }, { status: 404 });
    if (body.companyId && body.companyId !== item.companyId) {
      return NextResponse.json({ error: "This content does not belong to that store" }, { status: 400 });
    }
    if (item.rightsReason) return NextResponse.json({ error: item.rightsReason }, { status: 403 });

    const session = await getServerSession(authOptions);
    const viewer = session?.user as any;
    // Access is tied to an account. Without one, the buyer would pay and stay locked out.
    if (!viewer?.id && (item.isPremium || item.membersOnly)) {
      return NextResponse.json(
        { error: "Sign in first, so your purchase is saved to your account.", requiresLogin: true },
        { status: 401 },
      );
    }
    const terms = { amount: item.price, currency: item.currency };
    if ((await checkMediaAccess(item, viewer)).allowed) {
      return NextResponse.json({ success: true, hasAccess: true, pending: false, ...terms, message: `"${item.title}" is open to you already.` });
    }

    const method = String(body.paymentMethod || "MPESA").toUpperCase();
    const purchase = await startPurchase({
      companyId: item.companyId,
      buyer: viewer,
      contentType: item.kind,
      contentId: item.id,
      title: item.title,
      price: item.price,
      currency: item.currency,
      method: method === "PAYSTACK" ? "CARD" : method,
      phoneNumber: body.phoneNumber || undefined,
      reference: body.reference || undefined,
    });
    const hasAccess = purchase.paymentStatus === "COMPLETED";
    return NextResponse.json({
      success: true,
      hasAccess,
      pending: !hasAccess,
      accessId: purchase.id,
      checkoutRequestId: purchase.orderId,
      ...terms,
      message: hasAccess
        ? `Access granted for "${item.title}".`
        : `Payment prompt sent for "${item.title}". Confirm on your phone to unlock.`,
    });
  } catch (error: any) {
    if (error instanceof PurchaseError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("[ContentCheckout] Error processing payment:", error);
    return NextResponse.json({ error: "We could not start the payment. Please try again." }, { status: 500 });
  }
}
