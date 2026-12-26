/**
 * app/api/services/bookings/public/route.ts
 *
 * Customer self-service for one booking: look up, reschedule, cancel, answer a quote, pay the balance,
 * message the business and leave a review.
 * Protected by rate limiting + a signed tracking token, or bookingReference/jobNumber + phone.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import {
  BookingInputError,
  SlotConflictError,
  StateTransitionError,
  transitionServiceBookingStatus,
} from "@/lib/services/serviceLifecycle";
import { customerChangeBlock, normalizeBookingPolicies } from "@/lib/services/bookingPolicies";
import { getBookingBalance } from "@/lib/services/bookingBalance";
import { recordBookingPayment } from "@/lib/services/bookingPayment";
import { addBookingMessage } from "@/lib/services/bookingMessages";
import { getBookingReview, saveBookingReview } from "@/lib/services/bookingReviews";
import { moveBookingWithJob, stageAfterApproval, withJobBooking } from "@/lib/services/jobCardLifecycle";
import { readReturn } from "@/lib/services/returnVisit";
import { stageAudit } from "@/lib/services/jobCardSync";
import { NotificationService } from "@/lib/notifications/notificationService";
import { getStkTransactionStatus, initiateStkPush, usesStoreMpesaCredentials } from "@/lib/pos/mpesaService";
import { buildSignedTrackingToken, verifySignedTrackingToken } from "@/lib/services/trackingToken";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

function phonesMatch(stored?: string | null, provided?: string | null): boolean {
  const a = String(stored || "").replace(/\D/g, "");
  const b = String(provided || "").replace(/\D/g, "");
  return a.length >= 9 && b.length >= 9 && a.slice(-9) === b.slice(-9);
}

const COMPANY = {
  select: { id: true, name: true, slug: true, currency: true, contactPhone: true, contactEmail: true, serviceBookingPolicies: true },
};
const LISTING = { select: { id: true, name: true, sellingPrice: true, finalPrice: true } };
const BOOKING_INCLUDE = {
  marketplaceListing: LISTING,
  company: COMPANY,
  assignedStaff: { select: { jobTitle: true, user: { select: { name: true } } } },
  items: { select: { marketplaceListingId: true, title: true, quantity: true, totalPrice: true }, orderBy: { createdAt: "asc" as const } },
};

async function resolveBookingAndJobCard(params: {
  reference?: string;
  phone?: string;
  token?: string | null;
  companyId?: string | null;
  slug?: string | null;
}): Promise<{ booking: any; jobCard: any; error?: undefined } | { error: string; status: number }> {
  let companyId = params.companyId && /^[0-9a-fA-F]{24}$/.test(params.companyId) ? params.companyId : null;
  let ref = String(params.reference || "").trim().toUpperCase();

  if (params.token) {
    const verified = verifySignedTrackingToken(params.token);
    if (!verified) return { error: "This link has expired. Look up your booking with its reference and your phone number.", status: 403 };
    companyId = verified.companyId;
    ref = verified.reference;
  } else if (!companyId && params.slug) {
    const company = await prisma.company.findFirst({ where: { slug: params.slug }, select: { id: true } });
    companyId = company?.id || null;
  }
  if (!companyId) return { error: "Store identifier (slug, companyId, or token) is required.", status: 400 };
  if (!ref) return { error: "Booking or job reference is required.", status: 400 };

  let booking: any = await prisma.serviceBooking.findFirst({ where: { bookingReference: ref, companyId }, include: BOOKING_INCLUDE });
  let jobCard: any = booking
    ? await prisma.serviceJobCard.findFirst({
        where: { bookingId: booking.id, companyId },
        orderBy: { createdAt: "desc" },
        include: { marketplaceListing: LISTING },
      })
    : await prisma.serviceJobCard.findFirst({ where: { jobNumber: ref, companyId }, include: { marketplaceListing: LISTING, company: COMPANY } });
  if (!booking && jobCard?.bookingId) {
    booking = await prisma.serviceBooking.findFirst({ where: { id: jobCard.bookingId, companyId }, include: BOOKING_INCLUDE });
  }

  // The same answer for "no such reference" and "wrong phone", so references cannot be probed.
  const known = params.token || phonesMatch(booking?.customerPhone || jobCard?.customerPhone, params.phone);
  if ((!booking && !jobCard) || !known) {
    return { error: "We could not find a booking with that reference and phone number.", status: 404 };
  }
  return { booking, jobCard };
}

const STEPS: Record<string, string> = {
  REQUESTED: "Request received",
  PENDING_APPROVAL: "Waiting for the business to approve",
  AWAITING_DEPOSIT: "Waiting for payment",
  CONFIRMED: "Confirmed",
  RESCHEDULE_REQUESTED: "New time requested",
  CHECKED_IN: "Checked in",
  IN_PROGRESS: "Work started",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  REJECTED: "Declined by the business",
  NO_SHOW: "Missed appointment",
  EXPIRED: "Expired without payment",
};

function serializeLookup(booking: any, jobCard: any) {
  const company = booking?.company || jobCard?.company;
  const policies = normalizeBookingPolicies(company?.serviceBookingPolicies);
  const balance = booking ? getBookingBalance(booking, jobCard) : null;
  const changeBlockedReason = booking ? customerChangeBlock(booking, policies) : null;
  const history = (Array.isArray(booking?.auditHistory) ? booking.auditHistory : []) as any[];

  return {
    companyId: booking?.companyId || jobCard?.companyId,
    companyName: company?.name || "",
    company: { name: company?.name || "", phone: company?.contactPhone || null, email: company?.contactEmail || null, currency: company?.currency || "KES" },
    // Lets the page keep working after a lookup by phone, without sending the phone each time.
    token: buildSignedTrackingToken(booking?.companyId || jobCard?.companyId, booking?.bookingReference || jobCard?.jobNumber),
    booking: booking
      ? {
          id: booking.id,
          bookingReference: booking.bookingReference,
          status: booking.status,
          vertical: booking.vertical,
          bookingDate: new Date(booking.bookingDate).toISOString().slice(0, 10),
          startTime: booking.startTime,
          endTime: booking.endTime,
          durationMinutes: booking.durationMinutes,
          customerName: booking.customerName,
          serviceName: booking.marketplaceListing?.name || "Service Booking",
          marketplaceListingId: booking.marketplaceListingId,
          items: booking.items || [],
          returnVisit: readReturn(booking.propertyDetails),
          assignedStaffId: booking.assignedStaffId,
          staffName: booking.assignedStaff?.user?.name || null,
          serviceLocationType: booking.serviceLocationType,
          serviceAddress: booking.serviceAddress,
          customerInstructions: booking.customerInstructions,
          cancellationReason: ["CANCELLED", "REJECTED"].includes(booking.status) ? booking.cancellationReason : null,
          depositRequired: Boolean(booking.depositRequired),
          depositAmount: Number(booking.depositAmount || 0),
          depositPaid: Boolean(booking.depositPaid),
          paymentStatus: booking.paymentStatus,
          totalPrice: balance!.total,
          amountPaid: balance!.paid,
          balanceDue: balance!.due,
          payable: balance!.due > 0 && !["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(booking.status),
          timeline: history
            .filter((h) => h?.toStatus && h.toStatus !== h.fromStatus && STEPS[h.toStatus])
            .map((h) => ({ status: h.toStatus, label: STEPS[h.toStatus], at: h.timestamp })),
          messages: Array.isArray(booking.messages) ? booking.messages : [],
          review: getBookingReview(booking),
          canReview: booking.status === "COMPLETED",
        }
      : null,
    jobCard: jobCard
      ? {
          id: jobCard.id,
          jobNumber: jobCard.jobNumber,
          stage: jobCard.stage,
          vertical: jobCard.vertical,
          customerName: jobCard.customerName,
          diagnosticFindings: jobCard.diagnosticFindings,
          estimatedLaborCost: Number(jobCard.estimatedLaborCost || 0),
          estimatedPartsCost: Number(jobCard.estimatedPartsCost || 0),
          finalAmount: Number(jobCard.finalAmount || 0),
          isApprovedByCustomer: Boolean(jobCard.isApprovedByCustomer),
          serviceName: jobCard.marketplaceListing?.name || "Service Work Order",
          estimatedReadyDate: jobCard.estimatedReadyDate ? new Date(jobCard.estimatedReadyDate).toISOString() : null,
          servicePayload: jobCard.servicePayload
            ? { garments: jobCard.servicePayload.garments, rackLocation: jobCard.servicePayload.rackLocation, turnaroundTier: jobCard.servicePayload.turnaroundTier }
            : null,
          beforePhotos: jobCard.beforePhotos || [],
          afterPhotos: jobCard.stage === "COMPLETED" ? jobCard.afterPhotos || [] : [],
        }
      : null,
    policies: {
      allowCustomerReschedule: policies.allowCustomerReschedule && !changeBlockedReason,
      allowCustomerCancel: policies.allowCustomerCancel && !changeBlockedReason,
      changeBlockedReason,
      changeCutoffHours: policies.changeCutoffHours,
    },
  };
}

export const GET = withApiHandler(
  async (req: NextRequest) => {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get("token");
    const reference = searchParams.get("bookingReference") || searchParams.get("ref") || "";
    const phone = searchParams.get("phone") || "";
    if (!token && (!reference.trim() || !phone.trim())) {
      return fail("Either token or (bookingReference and phone) are required", 400);
    }
    const resolved = await resolveBookingAndJobCard({
      token,
      reference,
      phone,
      companyId: searchParams.get("companyId"),
      slug: searchParams.get("slug"),
    });
    if (resolved.error !== undefined) return fail(resolved.error, resolved.status);
    return NextResponse.json({ success: true, data: serializeLookup(resolved.booking, resolved.jobCard) });
  },
  { requireAuth: false, requireTenant: false, requireRateLimit: true }
);

export const PATCH = withApiHandler(
  async (req: NextRequest) => {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { token, action, newDate, newStartTime, reason } = body;
    const reference = String(body.bookingReference || body.ref || "").trim();
    const phone = body.phone ? String(body.phone) : undefined;
    if (!action || (!token && (!reference || !phone))) {
      return fail("action and either token or (bookingReference and phone) are required", 400);
    }

    const lookup = { token, reference, phone, companyId: body.companyId, slug: body.slug };
    const resolved = await resolveBookingAndJobCard(lookup);
    if (resolved.error !== undefined) return fail(resolved.error, resolved.status);
    const { booking, jobCard } = resolved;
    const current = async () => {
      const again = await resolveBookingAndJobCard(lookup);
      return NextResponse.json({
        success: true,
        data: again.error === undefined ? serializeLookup(again.booking, again.jobCard) : serializeLookup(booking, jobCard),
      });
    };

    try {
      if (["APPROVE_QUOTE", "REJECT_QUOTE"].includes(action)) {
        return (await answerQuote(jobCard, action === "APPROVE_QUOTE", body)) || (await current());
      }
      if (!booking) return fail("No booking associated with this reference", 400);
      const policies = normalizeBookingPolicies(booking.company?.serviceBookingPolicies);
      const change = {
        bookingId: booking.id,
        companyId: booking.companyId,
        actorId: "CUSTOMER",
        actorRole: "CUSTOMER",
      };

      if (action === "CANCEL") {
        if (!policies.allowCustomerCancel) return fail("Self-service cancellation is disabled by this business", 403);
        const blocked = customerChangeBlock(booking, policies);
        if (blocked) return fail(blocked, 409);
        if (["CHECKED_IN", "IN_PROGRESS"].includes(booking.status)) {
          return fail("Work on this booking has already started. Please contact the business.", 409);
        }
        await transitionServiceBookingStatus({
          ...change,
          toStatus: "CANCELLED",
          reason: String(reason || "Cancelled by customer via self-service portal").slice(0, 300),
        });
        return current();
      }

      if (action === "RESCHEDULE") {
        if (!policies.allowCustomerReschedule) return fail("Self-service rescheduling is disabled by this business", 403);
        const blocked = customerChangeBlock(booking, policies);
        if (blocked) return fail(blocked, 409);
        if (!newDate || !newStartTime) return fail("newDate (YYYY-MM-DD) and newStartTime (HH:MM) are required", 400);
        if (!["REQUESTED", "PENDING_APPROVAL", "CONFIRMED", "AWAITING_DEPOSIT", "RESCHEDULE_REQUESTED"].includes(booking.status)) {
          return fail("This booking can no longer be rescheduled.", 409);
        }
        // Moving never skips a step: an unpaid or unapproved booking stays unpaid or unapproved.
        const toStatus = booking.status === "CONFIRMED" && policies.confirmationMode === "MANUAL" ? "RESCHEDULE_REQUESTED" : booking.status;
        await transitionServiceBookingStatus({
          ...change,
          toStatus,
          newDate: String(newDate),
          newStartTime: String(newStartTime),
          enforceHours: true,
          reason: `Rescheduled by customer to ${newDate} ${newStartTime}`,
        });
        return current();
      }

      if (action === "MESSAGE") {
        await addBookingMessage({
          bookingId: booking.id,
          companyId: booking.companyId,
          from: "CUSTOMER",
          name: booking.customerName,
          text: body.message,
        });
        return current();
      }

      if (action === "REVIEW") {
        await saveBookingReview(booking, { rating: body.rating, comment: body.comment });
        return current();
      }

      const balance = getBookingBalance(booking, jobCard);
      // Safaricom shows and stores at most 12 characters.
      const accountReference = String(booking.bookingReference || booking.id).slice(0, 12);

      if (action === "INITIATE_BALANCE_MPESA") {
        if (balance.due <= 0) return fail("No remaining balance due on this booking", 400);
        if (["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(booking.status)) return fail("This booking is closed.", 409);
        const stkRes = await initiateStkPush({
          companyId: booking.companyId,
          phone: String(body.mpesaPhone || phone || booking.customerPhone || "").trim(),
          amount: Math.ceil(balance.due),
          accountReference,
          transactionDesc: `Balance for ${accountReference}`,
        });
        return NextResponse.json(stkRes, { status: stkRes.success ? 200 : 400 });
      }

      if (action === "CHECK_BALANCE_MPESA" || action === "SETTLE_BALANCE") {
        const checkoutRequestId = String(body.checkoutRequestId || "").trim();
        if (!checkoutRequestId) return fail("checkoutRequestId is required", 400);
        const txn = await getStkTransactionStatus(checkoutRequestId, booking.companyId);
        // A payment made for something else says nothing about this booking.
        if (!txn || txn.companyId !== booking.companyId || txn.accountReference !== accountReference) {
          return fail("Transaction not found or expired", 404);
        }
        if (action === "CHECK_BALANCE_MPESA") {
          return NextResponse.json({
            success: true,
            transaction: { status: txn.status, mpesaReceiptNumber: txn.mpesaReceiptNumber, resultDesc: txn.resultDesc, amount: txn.amount },
          });
        }
        if (txn.status !== "COMPLETED") return fail("M-Pesa payment has not completed yet", 402);
        const stored = await prisma.posMpesaTransaction.findUnique({ where: { checkoutRequestId }, select: { isSimulated: true } });
        if (stored?.isSimulated && process.env.NODE_ENV === "production") return fail("M-Pesa payment has not completed yet", 402);
        await recordBookingPayment({
          booking,
          amount: Number(txn.amount),
          provider: "MPESA",
          transactionId: txn.mpesaReceiptNumber || checkoutRequestId,
          ownership: (await usesStoreMpesaCredentials(booking.companyId)) ? "MERCHANT_MANAGED" : "GHUBA_MANAGED",
          source: "CUSTOMER_BALANCE_STK",
          metadata: { checkoutRequestId, phone: txn.phone },
        });
        return current();
      }

      return fail(`Unsupported action: ${action}`, 400);
    } catch (error: any) {
      if (error instanceof SlotConflictError) return fail(error.message.replace(/^Slot conflict: /, ""), 409);
      if (error instanceof StateTransitionError) return fail("This booking can no longer be changed that way.", 409);
      if (error instanceof BookingInputError) return fail(error.message, error.statusCode);
      console.error("[BOOKING_SELF_SERVICE]", action, error);
      return fail("Something went wrong. Please try again or contact the business.", 500);
    }
  },
  { requireAuth: false, requireTenant: false, requireRateLimit: true }
);

/** Records the customer's answer to a quote. Returns a response only when it cannot be accepted. */
async function answerQuote(jobCard: any, approved: boolean, body: any): Promise<NextResponse | null> {
  if (!jobCard) return fail("No quote/job card found for this reference", 404);
  const actor = { id: "CUSTOMER", role: "CUSTOMER" };
  const quotationId = /^[0-9a-fA-F]{24}$/.test(String(body.quotationId || "")) ? String(body.quotationId) : null;

  const answered = await withJobBooking(jobCard, actor, async (tx, changes) => {
    const card = await tx.serviceJobCard.findFirst({ where: { id: jobCard.id, companyId: jobCard.companyId } });
    // Only a quote that is waiting for an answer can be answered.
    if (!card || !["ESTIMATED", "AWAITING_APPROVAL"].includes(card.stage)) return false;
    const stage = approved ? stageAfterApproval(card.vertical) : body.cancelJob === true ? "CANCELLED" : "DIAGNOSING";
    const reason = approved ? "Customer approved the quote" : String(body.reason || "Customer declined the quote").slice(0, 300);
    await tx.serviceJobCard.update({
      where: { id: card.id },
      data: {
        stage: stage as any,
        isApprovedByCustomer: approved,
        auditHistory: [...((card.auditHistory as any[]) || []), stageAudit(actor, card.stage, stage, reason)],
      },
    });
    const quotes = await tx.quotation.findMany({
      where: { jobCardId: card.id, companyId: card.companyId, status: { in: ["DRAFT", "SENT"] }, ...(quotationId ? { id: quotationId } : {}) },
      select: { id: true },
    });
    for (const q of quotes) {
      await tx.quotation.update({ where: { id: q.id }, data: { status: approved ? "ACCEPTED" : "REJECTED" } });
    }
    await moveBookingWithJob(tx, changes, card, stage, actor);
    return true;
  });
  if (!answered) return fail("There is no quote waiting for your answer.", 409);

  NotificationService.publishEvent({
    companyId: jobCard.companyId,
    eventType: "ORDER_UPDATED",
    scope: "STORE",
    severity: approved ? "INFO" : "WARNING",
    title: `Quote ${approved ? "approved" : "declined"}: ${jobCard.jobNumber}`,
    message: `${jobCard.customerName} ${approved ? "approved the quote. Work can start." : `declined the quote.${body.reason ? ` ${String(body.reason).slice(0, 150)}` : ""}`}`,
    resourceType: "order",
    resourceId: jobCard.id,
    actionUrl: `/admin/job-cards?jobId=${jobCard.id}`,
    recipientPolicy: { type: "COMPANY_ADMINS" },
    idempotencyKey: `quote-answer-${jobCard.id}-${(jobCard.auditHistory as any[])?.length || 0}`,
  } as any).catch(() => {});
  return null;
}
