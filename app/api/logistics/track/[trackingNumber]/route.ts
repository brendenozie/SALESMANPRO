import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api/parseBody";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { maskAddress, maskName } from "@/lib/orders/orderViewer";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";
import { customerAccess, customerAct, findLogisticsCompany, loadSettings, ShipmentError } from "@/lib/logistics/shipments";
import { onlineMethods } from "@/lib/logistics/shipmentPayment";
import { priceLines } from "@/lib/logistics/settings";
import { bucketOf, IN_TRANSIT } from "@/lib/logistics/deliveryStatusGroups";
import { CUSTOMER_CANCELLABLE, CUSTOMER_CHANGEABLE, customerMessages, isRealProof, PIN_PENDING, statusLabel } from "@/lib/logistics/shipmentView";

const bodySchema = z.object({}).passthrough();
type Context = { params: Promise<{ trackingNumber: string }> };

const limited = (req: NextRequest, kind: string, limit = TIER_LIMITS.standard.limit) =>
  !rateLimit(`${kind}:${(req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim()}`, limit, TIER_LIMITS.standard.windowMs);

async function find(req: NextRequest, reference: string, slug?: string | null) {
  const params = new URL(req.url).searchParams;
  const store = slug || params.get("companySlug") || params.get("slug") || params.get("companyId");
  const company = store ? await findLogisticsCompany(store) : null;
  if (store && !company) return null;
  const isId = /^[0-9a-f]{24}$/i.test(reference);
  return prisma.delivery.findFirst({
    where: {
      ...(company ? { companyId: company.id } : {}),
      OR: [{ trackingNumber: { equals: reference, mode: "insensitive" } }, ...(isId ? [{ CustomerOrders: { some: { id: reference } } }] : [])],
    },
    include: {
      company: { select: { id: true, name: true, slug: true, currency: true, contactPhone: true, contactEmail: true } },
      CustomerOrders: { take: 1, orderBy: { createdAt: "asc" }, select: { id: true, status: true, totalPrice: true, totalFinalPrice: true, paymentOption: true, paymentStatus: true, consumerId: true, email: true, createdAt: true } },
      rider: { select: { name: true, phone: true, image: true } },
      vehicle: { select: { registration: true, model: true } },
      tracking: { orderBy: { recordedAt: "asc" }, take: 200 },
      proofs: { orderBy: { createdAt: "desc" } },
      stops: { select: { id: true } },
    },
  });
}

export async function GET(req: NextRequest, { params }: Context) {
  if (limited(req, "track")) return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  try {
    const reference = decodeURIComponent((await params).trackingNumber || "").trim();
    if (!reference) return NextResponse.json({ error: "Tracking number required" }, { status: 400 });
    const d = await find(req, reference);
    if (!d) return NextResponse.json({ error: `We could not find a shipment with the number "${reference}"` }, { status: 404 });

    const query = new URL(req.url).searchParams;
    const session = await getAuthSession().catch(() => null);
    const phone = req.headers.get("x-customer-phone");
    const { owner, trusted } = await customerAccess(d, { token: query.get("token"), phone, user: session?.user as any });

    const order = d.CustomerOrders[0];
    const bucket = bucketOf(d.status);
    const moving = IN_TRANSIT.includes(d.status);
    const paid = order?.paymentStatus === "COMPLETED";
    const proof = bucket === "delivered" ? d.proofs.find((p) => isRealProof(p)) : null;
    const pin = d.proofs.find((p) => p.otpCode && p.notes === PIN_PENDING)?.otpCode;
    const settings = owner ? await loadSettings(d.companyId) : null;
    const position = [...d.tracking].reverse().find((t) => t.lat !== 0 || t.lng !== 0);

    return NextResponse.json({
      success: true,
      data: {
        trackingNumber: d.trackingNumber,
        status: d.status,
        statusLabel: statusLabel(d.status),
        bucket,
        isOwner: owner,
        // Keeps the page working after a lookup by phone, without sending the number again.
        token: trusted ? buildSignedTrackingToken(d.companyId, d.trackingNumber) : null,
        pickupAddress: owner ? d.pickupAddress : maskAddress(d.pickupAddress),
        deliveryAddress: owner ? d.deliveryAddress : maskAddress(d.deliveryAddress),
        packageDescription: owner ? d.packageDescription : null,
        packageWeightKg: d.packageWeightKg || d.weightKg,
        totalDistanceKm: d.totalDistanceKm,
        estimatedTravelTime: d.estimatedTravelTime,
        scheduledFor: d.scheduledFor,
        createdAt: d.createdAt,
        driver: d.riderName || d.rider
          ? {
              name: owner ? d.rider?.name || d.riderName : maskName(d.rider?.name || d.riderName),
              phone: owner && moving ? d.rider?.phone ?? null : null,
              image: owner ? d.rider?.image ?? null : null,
              vehicle: owner && d.vehicle ? `${d.vehicle.model} (${d.vehicle.registration})` : null,
            }
          : null,
        timeline: d.tracking.filter((t) => t.status || (owner && t.note)).map((t) => ({
          // A line without a status is a note, such as a payment or a new date. Only the owner reads notes.
          id: t.id, status: t.status, label: t.status ? statusLabel(t.status) : "Update", timestamp: t.recordedAt,
          location: owner ? t.locationName : null, note: owner ? t.note : null,
        })),
        // Positions exist only when the driver's phone shared one with a step. It is where they were then, not now.
        lastPosition: owner && moving && position ? { lat: position.lat, lng: position.lng, at: position.recordedAt } : null,
        proofOfDelivery: proof
          ? {
              type: proof.type, recipientName: owner ? proof.recipientName : maskName(proof.recipientName),
              signatureUrl: trusted ? proof.signatureUrl : null, imageUrl: trusted ? proof.imageUrl : null, timestamp: proof.createdAt, verifiedByPin: proof.notes === "VERIFIED_HANDOVER",
            }
          : null,
        handoverPin: trusted && pin && !["delivered", "cancelled", "returned"].includes(bucket) ? pin : null,
        orders: owner && order ? [{ id: order.id, status: order.status, totalPrice: d.totalAmount ?? order.totalPrice, paymentOption: order.paymentOption, createdAt: order.createdAt }] : [],
        price: owner && d.totalAmount !== null
          ? { total: d.totalAmount, currency: d.company.currency || "KES", paid, refunded: order?.paymentStatus === "REFUNDED", paymentOption: order?.paymentOption || null, lines: priceLines(d.priceBreakdown as any), note: (d.priceBreakdown as any)?.note || null }
          : null,
        payment: owner && settings && !paid && d.totalAmount !== null
          ? { onDelivery: settings.acceptPayOnDelivery, online: settings.acceptOnlinePayment ? await onlineMethods(d.companyId) : [] }
          : null,
        deliveryInstructions: owner ? d.deliveryInstructions : null,
        messages: owner ? customerMessages(d.messages) : [],
        can: owner
          ? { answerQuote: d.status === "QUOTED", cancel: CUSTOMER_CANCELLABLE.includes(d.status), reschedule: CUSTOMER_CHANGEABLE.includes(d.status), message: !["cancelled", "returned"].includes(bucket) }
          : null,
        company: { name: d.company.name, phone: d.company.contactPhone, email: d.company.contactEmail },
        stopsCount: d.stops.length,
      },
    });
  } catch (error) {
    console.error("[LOGISTICS_TRACK_ERROR]", error);
    return NextResponse.json({ error: "Failed to retrieve tracking info" }, { status: 500 });
  }
}

/** What the person who booked may do without an account: accept a price, cancel, move, write to the business. */
export async function POST(req: NextRequest, { params }: Context) {
  if (limited(req, "track-act", 30)) return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  try {
    const parsed = await parseJsonBody(req, bodySchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data as any;
    const d = await find(req, decodeURIComponent((await params).trackingNumber || "").trim(), body.companySlug);
    const session = await getAuthSession().catch(() => null);
    const access = d ? await customerAccess(d, { token: body.token, phone: body.phone, user: session?.user as any }) : null;
    // One answer for "no such number" and "not yours", so numbers cannot be probed.
    if (!d || !access?.owner) return NextResponse.json({ success: false, error: "Open the link we sent you, or enter the phone number used for the booking." }, { status: 403 });
    return NextResponse.json({ success: true, ...(await customerAct(d, body)) });
  } catch (error: any) {
    if (error instanceof ShipmentError) return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    if (String(error?.message).startsWith("Invalid delivery status")) return NextResponse.json({ success: false, error: "This shipment has moved on. Refresh the page." }, { status: 409 });
    console.error("[LOGISTICS_CUSTOMER_ACTION_ERROR]", error);
    return NextResponse.json({ success: false, error: "That did not work. Please try again." }, { status: 500 });
  }
}
