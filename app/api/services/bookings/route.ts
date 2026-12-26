/**
 * app/api/services/bookings/route.ts
 *
 * Authoritative Multi-Vertical Service Booking Endpoint.
 * - GET (Authenticated + Tenant-Scoped): Lists bookings strictly for the authorized companyId.
 * - POST (Public/Storefront/Ghuba/POS/Admin): Creates ServiceBooking atomically with slot lock & idempotency.
 * - PATCH (Authenticated + Tenant-Scoped): Transitions booking status with state machine & audit trail.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import {
  BookingInputError,
  createAuthoritativeServiceBooking,
  transitionServiceBookingStatus,
  SlotConflictError,
  StateTransitionError,
} from "@/lib/services/serviceLifecycle";
import { bookingTrackingUrl, deliverToCustomer } from "@/lib/services/bookingNotifier";
import { SERVICE_BASE_SELECT } from "@/lib/services/storefrontBase";
import { addBookingMessage } from "@/lib/services/bookingMessages";
import { normalizeBookingPolicies } from "@/lib/services/bookingPolicies";
import { makeReturn, returnProblem } from "@/lib/services/returnVisit";
import { getBookingBalance } from "@/lib/services/bookingBalance";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";
// Completes the payment through syncAuthoritativePayment and keeps order, payment and booking together.
import { recordBookingPayment } from "@/lib/services/bookingPayment";
import {
  bookingScope,
  isOwnRecordsOnly,
  OWN_BOOKING_STATUSES,
  resolveServiceStaff,
  SERVICE_PAYMENTS,
  SERVICE_VIEW,
} from "@/lib/services/serviceAccess";
import { hasAnyPermission } from "@/lib/rbac";
import { verifyAuth } from "@/lib/verifyAuth";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();

/** What a guest gets back: enough to confirm and track, nothing internal. */
const toPublicBooking = (b: any) => ({
  id: b.id,
  bookingReference: b.bookingReference,
  status: b.status,
  bookingDate: b.bookingDate,
  startTime: b.startTime,
  endTime: b.endTime,
  durationMinutes: b.durationMinutes,
  customerName: b.customerName,
  totalAmount: b.totalAmount,
  depositRequired: b.depositRequired,
  depositAmount: b.depositAmount,
  paymentStatus: b.paymentStatus,
  marketplaceListing: b.marketplaceListing ? { id: b.marketplaceListing.id, name: b.marketplaceListing.name } : null,
});

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const vertical = searchParams.get("vertical") as any;
    const status = searchParams.get("status") as any;
    const staffId = searchParams.get("staffId");
    const consumerId = searchParams.get("consumerId");
    const phone = searchParams.get("phone")?.trim();
    const date = searchParams.get("date");

    const whereClause: any = { companyId, ...bookingScope(context.authContext) };
    const id = searchParams.get("id");
    if (id && /^[0-9a-fA-F]{24}$/.test(id)) whereClause.id = whereClause.id ? { in: [] } : id;
    if (vertical) whereClause.vertical = vertical;
    if (status) whereClause.status = status;
    if (staffId && /^[0-9a-fA-F]{24}$/.test(staffId)) whereClause.assignedStaffId = staffId;
    if (consumerId && /^[0-9a-fA-F]{24}$/.test(consumerId) && phone) {
      const digits = phone.replace(/\D/g, "");
      const suffix = digits.length >= 9 ? digits.slice(-9) : digits;
      whereClause.OR = [
        { consumerId },
        ...(suffix ? [{ customerPhone: { endsWith: suffix } }] : []),
      ];
    } else if (consumerId && /^[0-9a-fA-F]{24}$/.test(consumerId)) {
      whereClause.consumerId = consumerId;
    } else if (phone) {
      const digits = phone.replace(/\D/g, "");
      const suffix = digits.length >= 9 ? digits.slice(-9) : digits;
      if (suffix) whereClause.customerPhone = { endsWith: suffix };
    }
    if (date) {
      const targetDate = new Date(`${date}T00:00:00.000Z`);
      if (!isNaN(targetDate.getTime())) {
        const start = new Date(targetDate);
        const end = new Date(`${date}T23:59:59.999Z`);
        whereClause.bookingDate = { gte: start, lte: end };
      }
    }

    const bookings = await prisma.serviceBooking.findMany({
      where: whereClause,
      orderBy: { bookingDate: "desc" },
      take: 200,
      include: {
        marketplaceListing: {
          select: { id: true, name: true, finalPrice: true, images: true },
        },
        assignedStaff: {
          select: { id: true, jobTitle: true, user: { select: { name: true, phone: true } } },
        },
        jobCards: {
          select: { id: true, jobNumber: true, stage: true, finalAmount: true },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    const data = bookings.map((b: any) => ({ ...b, balance: getBookingBalance(b, b.jobCards?.[0]) }));
    // What this person may change, so screens do not offer buttons that PATCH refuses.
    const ownOnly = isOwnRecordsOnly(context.authContext);
    const access = { schedule: !ownOnly, payments: !ownOnly || hasAnyPermission(context.authContext, SERVICE_PAYMENTS) };
    return NextResponse.json({ success: true, data, access }, { status: 200 });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: SERVICE_VIEW,
  }
);

export const POST = withApiHandler(
  async (req: NextRequest) => {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const headerIdempotency =
      req.headers.get("idempotency-key") || req.headers.get("x-idempotency-key");

    const {
      companyId,
      marketplaceListingId,
      orderId,
      consumerId,
      customerName,
      customerPhone,
      customerEmail,
      assignedStaffId,
      vertical,
      pricingModel,
      bookingDate,
      startTime,
      endTime,
      durationMinutes,
      bufferTimeMinutes,
      basePrice,
      depositRequired,
      depositAmount,
      depositPaid,
      totalAmount,
      channel,
      isWalkIn,
      serviceLocationType,
      serviceAddress,
      propertyDetails,
      notes,
      customerInstructions,
      idempotencyKey,
      resourceId,
      items,
    } = body;

    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return NextResponse.json(
        { success: false, error: "Valid companyId is required" },
        { status: 400 }
      );
    }

    if (!customerName || !customerPhone || !bookingDate || !startTime) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing required booking fields (customerName, customerPhone, bookingDate, startTime)",
        },
        { status: 400 }
      );
    }

    // Guests may call this route, so the wrapper does not load the session.
    const staff = await resolveServiceStaff(req, companyId);
    const isAuthorizedStaff = Boolean(staff);
    let ownConsumerId: string | null = null;
    if (!staff) {
      const { user } = await verifyAuth(req).catch(() => ({ user: undefined }) as any);
      if (user?.id) {
        const own = await prisma.consumer.findFirst({ where: { userId: user.id }, select: { id: true } });
        ownConsumerId = own?.id || null;
      }
    }

    try {
      const { booking, alreadyExists } = await createAuthoritativeServiceBooking({
        companyId,
        marketplaceListingId,
        // Only staff may link a booking to an order or to a customer other than the caller.
        orderId: isAuthorizedStaff ? orderId : null,
        consumerId: isAuthorizedStaff ? consumerId : ownConsumerId,
        customerName: String(customerName).slice(0, 120),
        customerPhone: String(customerPhone).slice(0, 30),
        customerEmail,
        assignedStaffId,
        resourceId: isAuthorizedStaff ? resourceId : null,
        items: isAuthorizedStaff ? items : undefined,
        vertical,
        pricingModel: isAuthorizedStaff ? pricingModel : undefined,
        bookingDate,
        startTime,
        endTime: isAuthorizedStaff ? endTime : undefined,
        durationMinutes: isAuthorizedStaff ? durationMinutes : undefined,
        bufferTimeMinutes: isAuthorizedStaff ? bufferTimeMinutes : undefined,
        basePrice: isAuthorizedStaff ? basePrice : undefined,
        depositRequired: isAuthorizedStaff ? depositRequired : undefined,
        depositAmount: isAuthorizedStaff ? depositAmount : undefined,
        // Money is recorded as a payment, never as a flag on the request.
        depositPaid: false,
        totalAmount: isAuthorizedStaff ? totalAmount : undefined,
        channel: isAuthorizedStaff ? channel || "POS" : String(channel).toUpperCase() === "GHUBA" ? "GHUBA" : "WEBSITE",
        isWalkIn: isAuthorizedStaff ? isWalkIn : false,
        serviceLocationType,
        serviceAddress,
        propertyDetails,
        notes,
        customerInstructions,
        idempotencyKey: idempotencyKey || headerIdempotency || null,
        actorId: staff?.userId || "PUBLIC_GUEST",
        actorRole: staff?.role || "CUSTOMER",
      });

      return NextResponse.json(
        {
          success: true,
          data: staff ? booking : toPublicBooking(booking),
          trackingToken: booking.bookingReference ? buildSignedTrackingToken(companyId, booking.bookingReference) : null,
          alreadyExists,
        },
        { status: alreadyExists ? 200 : 201 }
      );
    } catch (error: any) {
      if (error instanceof SlotConflictError) {
        const conflictMsg = error?.message || "Time slot is unavailable";
        return NextResponse.json({ success: false, error: conflictMsg.replace(/^Slot conflict: /, "") }, { status: 409 });
      }
      if (error instanceof BookingInputError) {
        return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
      }
      console.error("[SERVICE_BOOKING_CREATE]", error);
      return NextResponse.json({ success: false, error: "Failed to create service booking" }, { status: 500 });
    }
  },
  {
    requireAuth: false,
    requireRateLimit: true,
  }
);

export const PATCH = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      id: rawId,
      bookingId,
      action,
      status,
      reason,
      assignedStaffId,
      newDate,
      newStartTime,
      paymentStatus,
      paymentMethod,
      tipAmount,
      cutNotes,
      beautyProfile,
      dispatchStatus,
      serviceLatitude,
      serviceLongitude,
      crewStaffIds,
    } = body;
    const id = rawId || bookingId;

    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      return NextResponse.json({ success: false, error: "Valid booking id is required" }, { status: 400 });
    }

    const auth = context.authContext;
    const ownOnly = isOwnRecordsOnly(auth);
    const mayTakePayment = !ownOnly || hasAnyPermission(auth, SERVICE_PAYMENTS);
    const isRescheduleRequest = Boolean(newDate || newStartTime || assignedStaffId !== undefined);
    const isReminderAction = action === "SEND_REMINDER";
    const hasMetaUpdate = tipAmount !== undefined || cutNotes !== undefined || beautyProfile !== undefined;
    // Refunds go through the order, where the money is. Setting a label here would only hide a debt.
    const ALLOWED_PAYMENT_STATUSES = new Set(["COMPLETED"]);

    // Before anything else: people limited to their own work must not reach a colleague's booking by any action.
    if (ownOnly) {
      const mine = await prisma.serviceBooking.findFirst({
        where: { id, companyId, ...bookingScope(auth) },
        select: { id: true },
      });
      if (!mine) return NextResponse.json({ success: false, error: "Booking not found" }, { status: 404 });
      if (isRescheduleRequest || action === "DECLINE_RESCHEDULE" || action === "SET_RETURN" || Array.isArray(crewStaffIds) || (status && !OWN_BOOKING_STATUSES.has(String(status)))) {
        return NextResponse.json(
          { success: false, error: "You can update progress on your own appointments. Ask a manager for other changes." },
          { status: 403 }
        );
      }
    }

    // When the clean clothes go back. Staff may choose any open day, sooner than the website would offer too.
    if (action === "SET_RETURN") {
      const booking = await prisma.serviceBooking.findFirst({ where: { id, companyId }, include: { company: { select: { serviceBookingPolicies: true } } } });
      if (!booking) return NextResponse.json({ success: false, error: "Booking not found" }, { status: 404 });
      if (["COMPLETED", "CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(booking.status)) {
        return NextResponse.json({ success: false, error: "This order is closed." }, { status: 409 });
      }
      const rules = normalizeBookingPolicies(booking.company?.serviceBookingPolicies);
      const wrong = returnProblem(body.returnDate, body.returnTime, booking.bookingDate.toISOString().slice(0, 10), rules);
      if (wrong) return NextResponse.json({ success: false, error: wrong }, { status: 400 });
      const visit = makeReturn(booking.serviceLocationType === "CUSTOMER_LOCATION" ? "DELIVER" : "PICK_UP", body.returnDate, body.returnTime, rules);
      await prisma.serviceBooking.update({
        where: { id },
        data: {
          propertyDetails: { ...((booking.propertyDetails as any) || {}), returnVisit: visit },
          auditHistory: [
            ...(Array.isArray(booking.auditHistory) ? (booking.auditHistory as any[]) : []),
            { actorId: context.user?.id || "STAFF", actorRole: context.user?.role || "ADMIN", fromStatus: booking.status, toStatus: booking.status, reason: `Return set to ${visit.date} ${visit.startTime}`, timestamp: new Date().toISOString() },
          ],
        } as any,
      });
      const cards = await prisma.serviceJobCard.findMany({ where: { bookingId: id, companyId, stage: { notIn: ["COMPLETED", "CANCELLED", "DELIVERED"] } }, select: { id: true } });
      for (const card of cards) await prisma.serviceJobCard.update({ where: { id: card.id }, data: { estimatedReadyDate: new Date(visit.at) } });
      // The customer hears about it the way they hear about everything else.
      const day = new Date(`${visit.date}T00:00:00.000Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
      await addBookingMessage({ bookingId: id, companyId, from: "BUSINESS", name: (context.user as any)?.name || "Team", text: visit.method === "DELIVER" ? `We will bring your clothes back on ${day} at ${visit.startTime}.` : `Your clothes will be ready to pick up on ${day} from ${visit.startTime}.` }).catch(() => {});
      return NextResponse.json({ success: true, data: { id, returnVisit: visit } });
    }

    if (action === "NOTE") {
      const text = String(body.note || "").trim().slice(0, 1000);
      if (!text) return NextResponse.json({ success: false, error: "Write a note first." }, { status: 400 });
      const booking = await prisma.serviceBooking.findFirst({ where: { id, companyId }, select: { status: true, propertyDetails: true, auditHistory: true } });
      if (!booking) return NextResponse.json({ success: false, error: "Booking not found" }, { status: 404 });
      const props = booking.propertyDetails && typeof booking.propertyDetails === "object" ? (booking.propertyDetails as any) : {};
      const at = new Date().toISOString();
      const saved = await prisma.serviceBooking.update({
        where: { id },
        data: {
          propertyDetails: { ...props, teamNotes: [...(Array.isArray(props.teamNotes) ? props.teamNotes : []), { by: (context.user as any)?.name || "Team", text, at }].slice(-50) },
          auditHistory: [
            ...(Array.isArray(booking.auditHistory) ? (booking.auditHistory as any[]) : []),
            { actorId: context.user?.id || "STAFF", actorRole: context.user?.role || "ADMIN", fromStatus: booking.status, toStatus: booking.status, reason: "Team note added", timestamp: at },
          ],
        },
      });
      return NextResponse.json({ success: true, data: { id: saved.id } }, { status: 200 });
    }

    if (action === "MESSAGE") {
      try {
        const sent = await addBookingMessage({
          bookingId: id,
          companyId,
          from: "BUSINESS",
          name: (context.user as any)?.name || "Team",
          text: body.message,
        });
        return NextResponse.json({ success: true, data: sent }, { status: 200 });
      } catch (error) {
        if (!(error instanceof BookingInputError)) throw error;
        return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
      }
    }

    if (action === "DECLINE_RESCHEDULE") {
      const asked = await prisma.serviceBooking.findFirst({
        where: { id, companyId, status: "RESCHEDULE_REQUESTED" },
        select: { propertyDetails: true },
      });
      const previous = (asked?.propertyDetails as any)?.previousSlot;
      if (!asked) {
        return NextResponse.json({ success: false, error: "There is no reschedule request to decline." }, { status: 409 });
      }
      try {
        const restored = await transitionServiceBookingStatus({
          bookingId: id,
          companyId,
          toStatus: "CONFIRMED",
          actorId: context.user?.id || "STAFF",
          actorRole: context.user?.role || "ADMIN",
          reason: reason || "New time declined, original time kept",
          newDate: previous?.date,
          newStartTime: previous?.startTime,
        });
        return NextResponse.json({ success: true, data: restored }, { status: 200 });
      } catch (error) {
        if (error instanceof SlotConflictError) {
          return NextResponse.json(
            { success: false, error: "The original time has since been taken. Pick another time with the customer." },
            { status: 409 }
          );
        }
        throw error;
      }
    }

    if (
      !status &&
      !isRescheduleRequest &&
      !isReminderAction &&
      !hasMetaUpdate &&
      !paymentStatus &&
      !dispatchStatus &&
      serviceLatitude === undefined &&
      !Array.isArray(crewStaffIds)
    ) {
      return NextResponse.json(
        { success: false, error: "Target status, reschedule, paymentStatus, reminder, or dispatch update is required" },
        { status: 400 }
      );
    }

    if ((paymentStatus || tipAmount !== undefined) && !mayTakePayment) {
      return NextResponse.json({ success: false, error: "You do not have permission to record payments." }, { status: 403 });
    }

    if (paymentStatus && !ALLOWED_PAYMENT_STATUSES.has(String(paymentStatus).toUpperCase())) {
      return NextResponse.json(
        { success: false, error: "Only a received payment can be recorded here. Refund from the order instead." },
        { status: 400 }
      );
    }

    try {
      let updated: any = null;
      if (status || isRescheduleRequest) {
        const currentServiceBooking = await prisma.serviceBooking.findFirst({
          where: { id, companyId },
          select: { status: true },
        });

        if (currentServiceBooking) {
          const targetStatus = status || currentServiceBooking.status;
          updated = await transitionServiceBookingStatus({
            bookingId: id,
            companyId,
            toStatus: targetStatus,
            actorId: context.user?.id || "STAFF",
            actorRole: context.user?.role || "ADMIN",
            reason,
            assignedStaffId,
            newDate,
            newStartTime,
          });
        } else if (status) {
          // Fallback for Appointment, Booking, and FinanceAppointment records shown in /appointments & /calendar
          const normStatus = String(status).toUpperCase();
          const apptStatus =
            normStatus === "COMPLETED"
              ? "COMPLETED"
              : normStatus === "NO_SHOW"
                ? "NO_SHOW"
                : ["CANCELLED", "REJECTED", "EXPIRED"].includes(normStatus)
                  ? "CANCELED"
                  : normStatus === "CONFIRMED"
                    ? "CONFIRMED"
                    : "SCHEDULED";

          const appt = await prisma.appointment.findFirst({
            where: { id, companyId },
            select: { id: true },
          });
          if (appt) {
            updated = await prisma.appointment.update({
              where: { id: appt.id },
              data: { status: apptStatus as any },
            });
            return NextResponse.json({ success: true, data: updated }, { status: 200 });
          }

          const bk = await prisma.booking.findFirst({
            where: { id, companyId },
            select: { id: true },
          });
          if (bk) {
            const bkStatus =
              normStatus === "COMPLETED"
                ? "COMPLETED"
                : ["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(normStatus)
                  ? "CANCELLED"
                  : "CONFIRMED";
            updated = await prisma.booking.update({
              where: { id: bk.id },
              data: { status: bkStatus as any },
            });
            return NextResponse.json({ success: true, data: updated }, { status: 200 });
          }

          const fa = await prisma.financeAppointment.findFirst({
            where: { id, companyId },
            select: { id: true },
          });
          if (fa) {
            updated = await prisma.financeAppointment.update({
              where: { id: fa.id },
              data: { status: apptStatus as any },
            });
            return NextResponse.json({ success: true, data: updated }, { status: 200 });
          }

          return NextResponse.json({ success: false, error: "Booking not found" }, { status: 404 });
        } else {
          return NextResponse.json({ success: false, error: "Booking not found" }, { status: 404 });
        }
      }

      if (
        paymentStatus ||
        hasMetaUpdate ||
        isReminderAction ||
        dispatchStatus ||
        serviceLatitude !== undefined ||
        serviceLongitude !== undefined ||
        Array.isArray(crewStaffIds)
      ) {
        const existing = await prisma.serviceBooking.findFirst({
          where: { id, companyId },
          include: {
            company: { select: { name: true, slug: true, ...SERVICE_BASE_SELECT } },
            marketplaceListing: { select: { name: true } },
            assignedStaff: { select: { jobTitle: true, user: { select: { name: true } } } },
          },
        });
        if (!existing) {
          return NextResponse.json({ success: false, error: "Booking not found" }, { status: 404 });
        }
        const prevProps =
          existing.propertyDetails && typeof existing.propertyDetails === "object"
            ? { ...(existing.propertyDetails as Record<string, any>) }
            : {};
        const prevHistory = Array.isArray(existing.auditHistory)
          ? [...(existing.auditHistory as any[])]
          : [];

        const crew = Array.isArray(crewStaffIds)
          ? (
              await prisma.staffProfile.findMany({
                where: { companyId, employmentStatus: "ACTIVE", id: { in: crewStaffIds.filter((v: any) => /^[0-9a-fA-F]{24}$/.test(String(v))) } },
                select: { id: true },
              })
            ).map((m: any) => m.id)
          : null;
        const updatePayload: any = {
          ...(dispatchStatus ? { dispatchStatus } : {}),
          ...(serviceLatitude !== undefined ? { serviceLatitude: Number(serviceLatitude) } : {}),
          ...(serviceLongitude !== undefined ? { serviceLongitude: Number(serviceLongitude) } : {}),
          ...(crew ? { crewStaffIds: crew } : {}),
        };

        if (tipAmount !== undefined) {
          prevProps.tipAmount = Math.max(0, Number(tipAmount) || 0);
          updatePayload.propertyDetails = prevProps;
        }
        if (cutNotes !== undefined) {
          prevProps.cutNotes = String(cutNotes || "").trim();
          updatePayload.propertyDetails = prevProps;
        }
        if (beautyProfile && typeof beautyProfile === "object") {
          prevProps.beautyProfile = {
            ...(prevProps.beautyProfile || {}),
            hairOrSkinType: beautyProfile.hairOrSkinType ? String(beautyProfile.hairOrSkinType).trim() : undefined,
            allergies: beautyProfile.allergies ? String(beautyProfile.allergies).trim() : undefined,
            formulaBrand: beautyProfile.formulaBrand ? String(beautyProfile.formulaBrand).trim() : undefined,
            formulaShade: beautyProfile.formulaShade ? String(beautyProfile.formulaShade).trim() : undefined,
            developerVolume: beautyProfile.developerVolume ? String(beautyProfile.developerVolume).trim() : undefined,
            processingMinutes: beautyProfile.processingMinutes ? Number(beautyProfile.processingMinutes) : undefined,
            beforePhotoUrl: beautyProfile.beforePhotoUrl ? String(beautyProfile.beforePhotoUrl).trim() : undefined,
            afterPhotoUrl: beautyProfile.afterPhotoUrl ? String(beautyProfile.afterPhotoUrl).trim() : undefined,
          };
          if (beautyProfile.formulaBrand || beautyProfile.formulaShade) {
            const history = Array.isArray(prevProps.formulaHistory) ? [...prevProps.formulaHistory] : [];
            history.unshift({
              date: existing.bookingDate.toISOString().slice(0, 10),
              serviceName: existing.marketplaceListing?.name || existing.notes || "Treatment",
              formulaBrand: prevProps.beautyProfile.formulaBrand || "",
              formulaShade: prevProps.beautyProfile.formulaShade || "",
              developerVolume: prevProps.beautyProfile.developerVolume || "",
              processingMinutes: prevProps.beautyProfile.processingMinutes || null,
              notes: prevProps.cutNotes || "",
            });
            prevProps.formulaHistory = history.slice(0, 10);
          }
          updatePayload.propertyDetails = prevProps;
        }

        if (isReminderAction) {
          const day = existing.bookingDate.toISOString().slice(0, 10);
          const service = existing.marketplaceListing?.name || "your appointment";
          const who = existing.assignedStaff?.user?.name || existing.assignedStaff?.jobTitle || "our team";
          const delivery = await deliverToCustomer({
            companyId,
            phone: existing.customerPhone,
            email: existing.customerEmail,
            name: existing.customerName,
            subject: `Appointment reminder: ${existing.bookingReference || ""}`,
            text: `Hi ${existing.customerName}, a reminder for ${service} at ${existing.company?.name || "our shop"} on ${day} at ${existing.startTime} with ${who}. Ref: ${existing.bookingReference || existing.id.slice(-6)}.`,
            actionUrl: bookingTrackingUrl({ ...existing.company, id: companyId }, existing.bookingReference),
          });
          if (delivery.status !== "SENT") {
            return NextResponse.json(
              {
                success: false,
                error:
                  delivery.status === "NO_CHANNEL"
                    ? "The reminder was not sent. Connect WhatsApp, SMS or email, or call the customer."
                    : "The reminder could not be delivered. Please call the customer.",
              },
              { status: 502 }
            );
          }

          prevProps.reminderSentAt = new Date().toISOString();
          prevProps.reminderChannel = delivery.channel;
          updatePayload.propertyDetails = prevProps;
          prevHistory.push({
            actorId: context.user?.id || "STAFF",
            actorRole: context.user?.role || "ADMIN",
            fromStatus: existing.status,
            toStatus: existing.status,
            reason: `Appointment reminder sent (${delivery.channel})`,
            timestamp: new Date().toISOString(),
          });
          updatePayload.auditHistory = prevHistory;
        }

        if (paymentStatus) {
          const jobCard = await prisma.serviceJobCard.findFirst({
            where: { bookingId: existing.id, companyId, stage: { not: "CANCELLED" } },
            orderBy: { createdAt: "desc" },
            select: { finalAmount: true, stage: true },
          });
          const { due } = getBookingBalance(existing, jobCard);
          if (due > 0) {
            // The business already holds counter money, so it must never be added to its payout balance.
            await recordBookingPayment({
              booking: existing,
              amount: due,
              tip: Number(tipAmount) || 0,
              provider: String(paymentMethod || "CASH").toUpperCase(),
              // The same for a double click, different for a later payment.
              transactionId: `BK-${existing.id}-${Math.round(due * 100)}-${prevHistory.length}`,
              ownership: "MERCHANT_MANAGED",
              source: "ADMIN_BOOKING_PAYMENT",
              metadata: { recordedBy: context.user?.id, paymentMethod: paymentMethod || "CASH" },
            });
          }
          const latest = await prisma.serviceBooking.findUnique({ where: { id }, select: { auditHistory: true } });
          updatePayload.auditHistory = [
            ...(Array.isArray(latest?.auditHistory) ? (latest!.auditHistory as any[]) : []),
            {
              actorId: context.user?.id || "STAFF",
              actorRole: context.user?.role || "ADMIN",
              fromStatus: existing.status,
              toStatus: existing.status,
              reason:
                due > 0
                  ? `Recorded payment of ${due}${paymentMethod ? ` (${paymentMethod})` : ""}${tipAmount ? ` + Tip ${tipAmount}` : ""}${reason ? `: ${reason}` : ""}`
                  : "Payment check: nothing was due",
              timestamp: new Date().toISOString(),
            },
          ];
        }
        updated = await prisma.serviceBooking.update({
          where: { id },
          data: updatePayload,
          include: {
            marketplaceListing: { select: { id: true, name: true, finalPrice: true, images: true } },
            assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true, phone: true } } } },
          },
        });
      }

      return NextResponse.json({ success: true, data: updated }, { status: 200 });
    } catch (error: any) {
      if (error instanceof SlotConflictError) {
        return NextResponse.json(
          { success: false, error: error?.message || "Time slot conflict" },
          { status: 409 }
        );
      }
      if (error instanceof StateTransitionError) {
        const transMsg = error?.message || "Invalid state transition";
        return NextResponse.json({ success: false, error: transMsg }, { status: 400 });
      }
      if (error instanceof BookingInputError) {
        return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
      }
      console.error("[SERVICE_BOOKING_UPDATE]", error);
      return NextResponse.json({ success: false, error: "Failed to update booking" }, { status: 500 });
    }
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["services.manage"],
  }
);
