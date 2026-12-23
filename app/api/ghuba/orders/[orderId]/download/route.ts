import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getOrderViewer, maySeeOrder } from "@/lib/orders/orderViewer";
import { verifyAuth } from "@/lib/verifyAuth";

function resolveEbookUrl(entry: any): { url: string | null; title: string } {
  if (typeof entry === "string") {
    const trimmed = entry.trim();
    return {
      url: /^https?:\/\//i.test(trimmed) ? trimmed : null,
      title: trimmed.split("/").pop()?.split("?")[0] || "Digital File",
    };
  }
  if (entry && typeof entry === "object") {
    const rawUrl = String(
      entry.url || entry.fileUrl || entry.cdnUrl || entry.downloadUrl || entry.href || ""
    ).trim();
    const title = String(
      entry.title || entry.name || entry.filename || rawUrl.split("/").pop()?.split("?")[0] || "Digital File"
    ).trim();
    return {
      url: /^https?:\/\//i.test(rawUrl) ? rawUrl : null,
      title,
    };
  }
  return { url: null, title: "Digital File" };
}

export async function GET(
  req: NextRequest,
  context: { params: { orderId: string } }
) {
  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:dl:${clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  }

  try {
    const { orderId } = context.params;
    if (!orderId || !isValidObjectId(orderId)) {
      return NextResponse.json({ success: false, error: "Invalid order ID" }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const listingId = searchParams.get("listingId")?.trim();
    const fileIndex = Math.max(0, Number(searchParams.get("fileIndex") || 0) || 0);
    const wantJson = searchParams.get("json") === "1";

    if (!listingId || !isValidObjectId(listingId)) {
      return NextResponse.json({ success: false, error: "Valid listingId is required" }, { status: 400 });
    }

    const order = await prisma.customerOrder.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) {
      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }

    // The buyer, or someone holding the order's tracking number. The order id appears in links and lists.
    const ref = searchParams.get("ref")?.trim().toLowerCase();
    const hasReference = Boolean(ref && order.trackingNumber && order.trackingNumber.toLowerCase() === ref);
    if (!hasReference && !maySeeOrder(order, await getOrderViewer((await verifyAuth(req)).user))) {
      return NextResponse.json(
        { success: false, error: "Sign in with the account that placed this order, or open the download from its tracking page" },
        { status: 403 }
      );
    }

    const hasListingInOrder = (order.items || []).some(
      (it: any) => String(it.marketplaceListingId || "") === listingId
    );
    if (!hasListingInOrder) {
      return NextResponse.json(
        { success: false, error: "This digital item does not belong to this order" },
        { status: 403 }
      );
    }

    const payStatus = String((order as any).paymentStatus || "").toUpperCase();
    const ordStatus = String(order.status || "").toUpperCase();
    const isPaid =
      payStatus === "PAID" ||
      payStatus === "COMPLETED" ||
      ordStatus === "COMPLETED" ||
      ordStatus === "PAID" ||
      ordStatus === "PROCESSING";

    if (!isPaid) {
      return NextResponse.json(
        { success: false, error: "Payment must be confirmed before downloading digital files" },
        { status: 403 }
      );
    }

    const listing = await prisma.marketplaceListings.findUnique({
      where: { id: listingId },
      select: { id: true, name: true, ebooks: true },
    });

    const ebooks = Array.isArray(listing?.ebooks) ? (listing!.ebooks as any[]) : [];
    const targetEntry = ebooks[fileIndex];
    if (!targetEntry) {
      return NextResponse.json(
        { success: false, error: "Requested digital file not found" },
        { status: 404 }
      );
    }

    const { url, title } = resolveEbookUrl(targetEntry);
    if (!url) {
      return NextResponse.json(
        { success: false, error: "Digital file URL is unavailable" },
        { status: 404 }
      );
    }

    if (wantJson) {
      return NextResponse.json({ success: true, url, title });
    }

    const res = NextResponse.redirect(url, { status: 302 });
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (err: any) {
    console.error("[GhubaOrderDownload] GET error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to resolve digital download" },
      { status: 500 }
    );
  }
}
