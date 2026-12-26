/**
 * lib/services/jobCardSync.ts
 *
 * Keeps a booking and its job card telling the same story. The booking status is the one customers
 * and admins see; the job card stage is the detail behind IN_PROGRESS.
 */
import { randomInt } from "crypto";
import { readReturn } from "./returnVisit";
import { getVerticalProfile } from "./verticalProfiles";

const JOB_PREFIX: Record<string, string> = {
  DRYCLEANING_LAUNDRY: "DRY",
  AUTOMOTIVE_REPAIR: "AUTO",
  CLEANING_MAINTENANCE: "CLN",
  PLUMBING_ELECTRICAL: "TECH",
  APPLIANCE_ELECTRONICS: "REP",
  BARBERSHOP: "BARB",
  SALON_BEAUTY: "SAL",
  PHOTOGRAPHY_EVENTS: "PHOTO",
};

export function generateJobNumber(vertical?: string | null): string {
  return `${JOB_PREFIX[String(vertical || "")] || "JOB"}-${Date.now().toString().slice(-4)}${randomInt(1000, 10000)}`;
}

/** The booking status a job stage implies, or null when the stage says nothing about the booking. */
export function bookingStatusForStage(stage: string): "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | null {
  if (stage === "INTAKE") return null;
  if (stage === "COMPLETED" || stage === "DELIVERED") return "COMPLETED";
  if (stage === "CANCELLED") return "CANCELLED";
  return "IN_PROGRESS";
}

export interface Actor {
  id: string;
  role: string;
}

export const stageAudit = (actor: Actor, fromStage: string | null, toStage: string, reason: string) => ({
  actorId: actor.id,
  actorRole: actor.role,
  fromStage,
  toStage,
  reason,
  timestamp: new Date().toISOString(),
});

const OPEN_CARD = { stage: { notIn: ["COMPLETED", "CANCELLED", "DELIVERED"] } };

/**
 * Applies a booking change to its open job cards. Runs in the booking's transaction.
 * Creates the card when work starts in a business that works from job cards.
 */
export async function syncJobCardsFromBooking(tx: any, booking: any, actor: Actor): Promise<void> {
  const cards = await tx.serviceJobCard.findMany({
    where: { bookingId: booking.id, companyId: booking.companyId },
    include: { lineItems: { select: { productId: true } } },
    orderBy: { createdAt: "asc" },
  });

  if (["CHECKED_IN", "IN_PROGRESS"].includes(booking.status) && cards.length === 0) {
    if (!getVerticalProfile(booking.vertical).requiresJobCard) return;
    const back = readReturn(booking.propertyDetails);
    // The garments a customer listed online become the lines of the garment ticket.
    const listed =
      booking.vertical === "DRYCLEANING_LAUNDRY"
        ? await tx.serviceBookingItem.findMany({ where: { bookingId: booking.id, marketplaceListingId: { not: null } }, select: { id: true, title: true, quantity: true }, orderBy: { createdAt: "asc" } })
        : [];
    await tx.serviceJobCard.create({
      data: {
        ...(back ? { estimatedReadyDate: new Date(back.at) } : {}),
        ...(listed.length ? { servicePayload: { garments: listed.map((g: any) => ({ id: g.id, type: g.title, qty: g.quantity, status: "TAGGED" })) } } : {}),
        companyId: booking.companyId,
        bookingId: booking.id,
        orderId: booking.orderId || null,
        consumerId: booking.consumerId || null,
        marketplaceListingId: booking.marketplaceListingId || null,
        assignedStaffId: booking.assignedStaffId || null,
        jobNumber: generateJobNumber(booking.vertical),
        vertical: booking.vertical,
        stage: "INTAKE",
        customerName: booking.customerName,
        customerPhone: booking.customerPhone,
        diagnosticFindings: booking.customerInstructions || booking.notes || null,
        finalAmount: Number(booking.totalAmount) || 0,
        auditHistory: [stageAudit(actor, null, "INTAKE", "Opened when the booking started")],
      },
    });
    return;
  }

  const closesAs =
    booking.status === "COMPLETED"
      ? "COMPLETED"
      : ["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(booking.status)
        ? "CANCELLED"
        : null;

  for (const card of cards.filter((c: any) => !["COMPLETED", "CANCELLED", "DELIVERED"].includes(c.stage))) {
    const data: any = {};
    if ((card.assignedStaffId || null) !== (booking.assignedStaffId || null)) {
      data.assignedStaffId = booking.assignedStaffId || null;
    }
    // Parts already taken from stock must be returned by a person, so that card stays open for review.
    const holdsStock = card.lineItems.some((l: any) => l.productId);
    if (closesAs && !(closesAs === "CANCELLED" && holdsStock)) {
      data.stage = closesAs;
      if (closesAs === "COMPLETED") data.actualCompletedDate = new Date();
      data.auditHistory = [
        ...(Array.isArray(card.auditHistory) ? card.auditHistory : []),
        stageAudit(actor, card.stage, closesAs, `Booking ${booking.status.toLowerCase().replace(/_/g, " ")}`),
      ];
    }
    if (Object.keys(data).length > 0) await tx.serviceJobCard.update({ where: { id: card.id }, data });
  }
}

export async function hasOtherOpenJobCards(tx: any, booking: { id: string; companyId: string }, exceptCardId: string) {
  return (
    (await tx.serviceJobCard.count({
      where: { bookingId: booking.id, companyId: booking.companyId, id: { not: exceptCardId }, ...OPEN_CARD },
    })) > 0
  );
}
