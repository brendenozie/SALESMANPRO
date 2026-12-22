import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getAuthSession } from "@/lib/auth";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { PaymentStatus } from "@prisma/client";
import {
  ESCROW_BLOCKED_ORDER_STATUSES,
  checkEscrowRelease,
  isEscrowFunded,
} from "@/lib/orders/escrowRelease";

const storefrontPayloadSchema = z.object({}).passthrough();

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const isAuthenticated = Boolean(session?.user?.id);

    const { searchParams } = new URL(req.url);
    const orderId = searchParams.get("orderId")?.trim();
    const query = searchParams.get("query")?.trim() || orderId;

    if (!query) {
      return NextResponse.json(
        { success: false, error: "Order ID or tracking reference is required" },
        { status: 400 }
      );
    }

    const clean = query.replace(/^#+/, "").trim();
    const isOid = isValidObjectId(clean);

    // Attempt to locate order by ID, trackingNumber, or transactionReference
    // Phone lookup is restricted to authenticated callers to prevent PII enumeration
    let order = await prisma.customerOrder.findFirst({
      where: {
        OR: [
          isOid ? { id: clean } : undefined,
          { trackingNumber: { equals: clean, mode: "insensitive" } },
          { transactionReference: { equals: clean, mode: "insensitive" } },
          { externalReference: { equals: clean, mode: "insensitive" } },
          { transactionId: { equals: clean, mode: "insensitive" } },
          ...(isAuthenticated ? [{ phone: clean }, { mpesaPhone: clean }] : []),
        ].filter(Boolean) as any,
      },
      include: {
        Company: {
          select: {
            id: true,
            name: true,
            slug: true,
            address: true,
            contactPhone: true,
            logoUrl: true,
          },
        },
        items: true,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!order) {
      return NextResponse.json(
        { success: false, error: "Order not found. Please check your order ID or tracking number." },
        { status: 404 }
      );
    }

    // Format actual database order
    const addressObj = typeof order.shippingAddress === "string"
      ? { address: order.shippingAddress }
      : (order.shippingAddress as any) || {};

    const shippingAddrStr = addressObj.address || addressObj.street || "Nairobi, Kenya";

    // Infer order progress
    const isCompleted = order.status === "COMPLETED" || order.deliveryStatus === "Delivered";
    const isInTransit = order.deliveryStatus === "InTransit" || order.deliveryStatus === "Dispatched" || order.status === "SHIPPED";
    const isProcessing = order.status === "PROCESSING" || order.deliveryStatus === "Processing";
    const isFunded = isEscrowFunded(order);

    const milestones = [
      {
        id: "step-1",
        title: isFunded ? "Order Placed & Escrow Secured" : "Order Placed",
        description: isFunded
          ? "Payment confirmed and held safely in Ghuba Escrow."
          : "Order received. Payment has not been confirmed yet.",
        timestamp: new Date(order.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        completed: true,
        current: !isProcessing && !isInTransit && !isCompleted,
      },
      {
        id: "step-2",
        title: "Merchant Packed & Handed to Rider",
        description: `${order.Company?.name || "Merchant"} inspected and dispatched package.`,
        timestamp: isProcessing || isInTransit || isCompleted ? "Completed" : "Pending",
        completed: isProcessing || isInTransit || isCompleted,
        current: isProcessing && !isInTransit && !isCompleted,
      },
      {
        id: "step-3",
        title: "Out for Delivery (Rider En Route)",
        description: "Express rider assigned and en route with package.",
        timestamp: isInTransit || isCompleted ? "Dispatched" : "Pending",
        completed: isInTransit || isCompleted,
        current: isInTransit && !isCompleted,
      },
      {
        id: "step-4",
        title: "Package Delivered & Escrow Released",
        description: "Buyer inspects parcel and releases funds to merchant.",
        timestamp: isCompleted ? "Escrow Released" : "Awaiting receipt",
        completed: isCompleted,
        current: isCompleted,
      },
    ];

    const subtotal = order.totalPrice || order.totalFinalPrice || 0;
    const deliveryFee = order.deliveryFee ?? 200;
    const grandTotal = order.totalFinalPrice || subtotal + deliveryFee;

    const listingIds = Array.from(
      new Set(
        (order.items || [])
          .map((it: any) => it.marketplaceListingId)
          .filter((id: any) => typeof id === "string" && isValidObjectId(id))
      )
    );
    const listings = listingIds.length > 0
      ? await prisma.marketplaceListings.findMany({
          where: { id: { in: listingIds } },
          select: { id: true, name: true, images: true, ebooks: true },
        })
      : [];
    const listingMap = new Map(listings.map((l) => [l.id, l]));

    const payStatus = String((order as any).paymentStatus || "").toUpperCase();
    const ordStatus = String(order.status || "").toUpperCase();
    const isPaidOrder =
      payStatus === "PAID" ||
      payStatus === "COMPLETED" ||
      ordStatus === "COMPLETED" ||
      ordStatus === "PAID" ||
      ordStatus === "PROCESSING";

    const maskPhone = (p?: string | null) => {
      if (!p) return "N/A";
      const s = p.trim();
      return s.length > 4 ? `***${s.slice(-4)}` : "****";
    };
    const maskAddress = (addr: string) => {
      const parts = addr.split(",").map((p) => p.trim()).filter(Boolean);
      return parts.length >= 2 ? parts.slice(-2).join(", ") : "Masked Address";
    };
    const maskName = (n?: string | null) => {
      if (!n) return "Customer";
      const parts = n.trim().split(/\s+/);
      return parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : `${parts[0][0]}***`;
    };

    const formattedOrder = {
      id: order.id,
      trackingNumber: order.trackingNumber || `TRK-${order.id.slice(-6)}`,
      createdAt: order.createdAt.toISOString(),
      status: order.status,
      deliveryStatus: order.deliveryStatus || "InTransit",
      paymentStatus: !isFunded ? order.paymentStatus : isCompleted ? "COMPLETED" : "ESCROW_HELD",
      escrowStatus: !isFunded ? "NOT_FUNDED" : isCompleted ? "RELEASED" : "HELD",
      escrowGuaranteed: true,
      customer: {
        name: isAuthenticated ? order.name : maskName(order.name),
        phone: isAuthenticated ? (order.phone || order.mpesaPhone || "N/A") : maskPhone(order.phone || order.mpesaPhone),
        shippingAddress: isAuthenticated ? shippingAddrStr : maskAddress(shippingAddrStr),
        shippingMethod: order.shippingMethod || "Express Motorbike Rider",
      },
      merchant: {
        id: order.Company?.id || "merchant",
        name: order.Company?.name || "Verified Kenyan Merchant",
        slug: order.Company?.slug || "ghuba",
        address: order.Company?.address || "Nairobi, Kenya",
        phone: order.Company?.contactPhone || "254706448146",
        verified: true,
      },
      rider: order.deliveryPersonName
        ? {
            id: order.deliveryId || "assigned-rider",
            name: order.deliveryPersonName,
            phone: order.deliveryPersonContact || null,
            vehicle: order.shippingMethod || "Assigned Courier",
            rating: null,
            tripsCompleted: null,
            currentLocation: isCompleted ? "Delivered at Destination" : "En Route",
          }
        : null,
      items: (order.items || []).map((it: any) => {
        const linked = it.marketplaceListingId ? listingMap.get(it.marketplaceListingId) : null;
        const rawEbooks = Array.isArray(linked?.ebooks) ? (linked!.ebooks as any[]) : [];
        const rawImages = Array.isArray(linked?.images) ? (linked!.images as any[]) : [];
        const firstImg =
          rawImages.length > 0
            ? typeof rawImages[0] === "string"
              ? rawImages[0]
              : rawImages[0]?.url || rawImages[0]?.cdnUrl
            : null;
        const digitalFiles = rawEbooks.map((eb: any, idx: number) => {
          const title =
            typeof eb === "string"
              ? eb.split("/").pop()?.split("?")[0] || `File ${idx + 1}`
              : String(eb?.title || eb?.name || eb?.filename || `Digital File ${idx + 1}`);
          const format = typeof eb === "object" && eb?.format ? String(eb.format) : undefined;
          return {
            title,
            format,
            locked: !isPaidOrder,
            downloadUrl:
              isPaidOrder && it.marketplaceListingId
                ? `/api/ghuba/orders/${order.id}/download?listingId=${it.marketplaceListingId}&fileIndex=${idx}`
                : null,
          };
        });
        return {
          id: it.id,
          marketplaceListingId: it.marketplaceListingId || null,
          title: linked?.name || it.serviceNotes || `Item #${it.marketplaceListingId?.slice(-6) || "Product"}`,
          quantity: it.quantity || 1,
          price: it.price || 0,
          totalPrice: it.totalPrice || (it.price * it.quantity) || 0,
          image:
            firstImg ||
            "https://images.unsplash.com/photo-1552346154-21d32810aba3?w=600&auto=format&fit=crop&q=80",
          digitalFiles,
        };
      }),
      totals: {
        subtotal,
        deliveryFee,
        grandTotal,
        currency: "KES",
      },
      milestones,
    };

    return NextResponse.json({
      success: true,
      order: formattedOrder,
    });
  } catch (error: any) {
    console.error("[GhubaOrderTracking] GET error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch order tracking status" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const user = session?.user as any;
    if (!user?.id) {
      return NextResponse.json(
        { success: false, error: "Authentication required to release escrow." },
        { status: 401 }
      );
    }

    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { orderId } = body;

    if (!orderId || !isValidObjectId(String(orderId))) {
      return NextResponse.json(
        { success: false, error: "Valid Order ID is required to release escrow" },
        { status: 400 }
      );
    }

    const existing = await prisma.customerOrder.findUnique({
      where: { id: String(orderId) },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Order not found" },
        { status: 404 }
      );
    }

    const decision = checkEscrowRelease(existing, user);
    if (!decision.allowed) {
      return NextResponse.json(
        { success: false, error: decision.error },
        { status: decision.status }
      );
    }

    // Re-check payment and state in the write itself, so a refund or cancellation
    // that lands after the read above cannot be overwritten. Never sets paymentStatus:
    // only a verified provider payment may do that (lib/payments/syncPayment.ts).
    const released = await prisma.customerOrder.updateMany({
      where: {
        id: existing.id,
        paymentStatus: PaymentStatus.COMPLETED,
        status: { notIn: ESCROW_BLOCKED_ORDER_STATUSES },
      },
      data: {
        status: "COMPLETED",
        deliveryStatus: "Delivered",
      },
    });

    if (released.count === 0) {
      return NextResponse.json(
        { success: false, error: "This order changed while escrow was being released. Refresh and try again." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Escrow funds successfully released to merchant! Order marked as complete.",
      releasedAt: new Date().toISOString(),
      orderId: existing.id,
    });
  } catch (error: any) {
    console.error("[GhubaOrderTracking] POST error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to release escrow" },
      { status: 500 }
    );
  }
}
