import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { DeliveryStatus } from "@prisma/client";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { parseJsonBody } from "@/lib/api/parseBody";
import { AWAITING_PICKUP } from "@/lib/logistics/deliveryStatusGroups";
import { lifecycleErrorStatus } from "@/lib/logistics/tenantGuards";
import { acknowledgeMessage, addShipmentMessage, recordShipmentPayment, ShipmentError } from "@/lib/logistics/shipments";
import { canHandOver, DRIVER_STATUSES, failureReason, PIN_PENDING } from "@/lib/logistics/shipmentView";

const bodySchema = z.object({}).passthrough();
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const refuse = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

/** A photo is an address from our upload. A drawn signature is small enough to keep with the record. */
function readImage(value: unknown, drawing = false): string | undefined {
  const v = text(value, 80_001);
  if (/^https:\/\/[^\s"'<>]+$/.test(v) && v.length < 2000) return v;
  if (drawing && v.length <= 80_000 && /^data:image\/png;base64,[A-Za-z0-9+/=]{200,}$/.test(v)) return v;
  return undefined;
}
function readPosition(location: any): { lat?: number; lng?: number } {
  const lat = Number(location?.lat), lng = Number(location?.lng);
  const real = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  return real ? { lat, lng } : {};
}

/** The driver reports on a delivery that was given to them. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ deliveryId: string }> }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) return refuse("Too many requests", 429);
  try {
    const session = await getAuthSession();
    const userId = session?.user?.id;
    if (!session || !userId) return refuse("Unauthorized", 401);
    const { deliveryId } = await params;
    if (!isValidObjectId(deliveryId)) return refuse("Invalid ID format", 400);
    const parsed = await parseJsonBody(req, bodySchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data as any;

    const d = await prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: { driverProfile: { select: { id: true, userId: true, status: true } }, proofs: true, CustomerOrders: { take: 1, select: { paymentStatus: true, paymentOption: true } } },
    });
    // Managers have their own screen and routes. The same answer for "not yours" and "does not exist".
    if (!d || (d.riderId !== userId && d.driverProfile?.userId !== userId)) return refuse("This delivery is not assigned to you", 404);
    const profile = d.driverProfile?.userId === userId ? d.driverProfile : await prisma.transportDriver.findUnique({ where: { userId }, select: { id: true, userId: true, status: true } });
    if (profile && profile.status !== "ACTIVE") return refuse("Your driver account is not active. Contact your manager.", 403);

    const actor = { id: userId, name: session.user.name || "Driver" };
    const at = { companyId: d.companyId, deliveryId, actor };
    const move = { deliveryId, actorId: userId, actorName: actor.name, actorRole: "DRIVER", locationName: text(body.location?.name, 200) || undefined, ...readPosition(body.location) };
    const action = text(body.action, 40).toUpperCase();

    if (action === "MESSAGE") {
      await addShipmentMessage({ ...at, from: "DRIVER", to: body.to === "CUSTOMER" ? "CUSTOMER" : "TEAM", text: body.text });
      return NextResponse.json({ success: true, message: "Message sent" });
    }
    if (action === "SEEN") {
      await acknowledgeMessage({ ...at, messageId: text(body.messageId, 60), asDriver: true });
      return NextResponse.json({ success: true, message: "Marked as seen" });
    }

    if (action === "CONFIRM_DELIVERY") {
      if (!canHandOver(d.status)) return refuse("Collect the parcel and set off before you hand it over", 409);
      const recipientName = text(body.proof?.recipientName, 120);
      if (!recipientName) return refuse("Enter the name of the person who received it", 400);
      const signatureUrl = readImage(body.proof?.signatureUrl, true), imageUrl = readImage(body.proof?.imageUrl);
      const pending = d.proofs.find((p) => p.otpCode && p.notes === PIN_PENDING);
      if (pending) {
        const given = text(body.proof?.otpCode, 10);
        if (!given) return refuse("Ask the recipient for the handover PIN. If they do not have it, ask your manager to send a new one.", 422);
        if (!rateLimit(`handover-pin:${deliveryId}`, 6, 10 * 60_000)) return refuse("Too many attempts. Wait ten minutes, or ask your manager for a new PIN.", 429);
        if (given !== pending.otpCode) return refuse("That PIN is not correct. Please check it with the recipient.", 422);
      } else if (!signatureUrl && !imageUrl) {
        return refuse("Add a signature or a photo as proof of delivery", 422);
      }
      const order = d.CustomerOrders[0];
      const mustCollect = Boolean(d.serviceType) && order?.paymentStatus !== "COMPLETED" && order?.paymentOption === "CASH_ON_DELIVERY" && Number(d.totalAmount || 0) > 0;
      const method = text(body.payment?.method, 20).toUpperCase();
      const unpaidReason = text(body.payment?.unpaidReason, 300);
      if (mustCollect && !method && !unpaidReason) return refuse("Record the payment, or say why it was not collected", 422);

      // The PIN is checked, so its record becomes the proof before the status moves.
      const note = text(body.note, 500);
      const result = await transitionDeliveryStatus({
        ...move, nextStatus: "DELIVERED", locationName: move.locationName || d.deliveryAddress || undefined, skipProofCheck: Boolean(pending),
        note: [`Handed over to ${recipientName}`, note, unpaidReason && `Payment not collected: ${unpaidReason}`].filter(Boolean).join(". "),
        ...(pending ? {} : { recipientName, recipientPhone: text(body.proof?.recipientPhone, 30) || undefined, signatureUrl, imageUrl }),
      });
      if (pending) {
        await prisma.deliveryProof.update({
          where: { id: pending.id },
          data: { type: signatureUrl ? "SIGNATURE" : imageUrl ? "PHOTO" : "OTP", signatureUrl, imageUrl, recipientName, recipientPhone: text(body.proof?.recipientPhone, 30) || pending.recipientPhone, notes: "VERIFIED_HANDOVER", createdAt: new Date(), lat: move.lat, lng: move.lng },
        });
      }
      let paymentProblem: string | null = null;
      if (mustCollect && method) {
        await recordShipmentPayment({ ...at, method, reference: text(body.payment?.reference, 80) }).catch((err) => {
          console.error("[DRIVER_PAYMENT_NOT_RECORDED]", deliveryId, err?.message);
          paymentProblem = err instanceof ShipmentError ? err.message : "The delivery is saved, but the payment was not. Tell your manager.";
        });
      } else if (unpaidReason && mustCollect) {
        await addShipmentMessage({ ...at, from: "DRIVER", to: "TEAM", text: `Payment not collected: ${unpaidReason}` });
      }
      return NextResponse.json({ success: true, message: paymentProblem || "Delivery completed", paymentProblem, delivery: { id: result.id, status: result.status } });
    }

    if (action === "REPORT_EXCEPTION") {
      const code = text(body.exception?.reason, 60) || "OTHER";
      const notes = text(body.exception?.notes, 1000);
      const beforePickup = AWAITING_PICKUP.includes(d.status);
      const result = await transitionDeliveryStatus({
        ...move, nextStatus: beforePickup ? "FAILED_PICKUP" : "FAILED_DELIVERY", failureReason: code, note: [failureReason(code), notes].filter(Boolean).join(": "),
      });
      await prisma.transportIncident.create({
        data: { companyId: d.companyId, deliveryId: d.id, driverId: profile?.id, vehicleId: d.vehicleId || undefined, type: code, severity: code === "PACKAGE_DAMAGED" || code === "VEHICLE_BREAKDOWN" ? "HIGH" : "MEDIUM", notes: notes || `Reported by ${actor.name} on ${d.trackingNumber}`, status: "OPEN" },
      });
      return NextResponse.json({ success: true, message: "Reported. Your manager has been told.", delivery: { id: result.id, status: result.status } });
    }

    const status = text(body.status, 40).toUpperCase();
    if (!DRIVER_STATUSES.has(status)) return refuse(status ? "Drivers cannot set this status" : "Target status or action required", status ? 403 : 400);
    const result = await transitionDeliveryStatus({ ...move, nextStatus: status as DeliveryStatus, note: text(body.note, 500) || undefined });
    return NextResponse.json({ success: true, message: "Updated", delivery: { id: result.id, status: result.status } });
  } catch (error: any) {
    if (error instanceof ShipmentError) return refuse(error.message, error.status);
    const status = lifecycleErrorStatus(error);
    if (status === 500) console.error("[DRIVER_ACTION_ERROR]", error);
    return refuse(status === 500 ? "That did not work. Please try again." : status === 409 ? "This step does not follow from the current status. Refresh the list." : error.message, status);
  }
}
