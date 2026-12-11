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
  createAuthoritativeServiceBooking,
  transitionServiceBookingStatus,
  SlotConflictError,
  StateTransitionError,
} from "@/lib/services/serviceLifecycle";
import { MetaWhatsAppClient } from "@/lib/whatsapp/metaClient";
import { decryptWhatsAppAccessToken } from "@/lib/whatsapp/credentials";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";
import { syncAuthoritativePayment } from "@/lib/payments/syncPayment";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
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

    const whereClause: any = { companyId };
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
          select: { id: true, jobNumber: true, stage: true },
        },
      },
    });

    return NextResponse.json({ success: true, data: bookings }, { status: 200 });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
  }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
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

    const isAuthorizedStaff =
      Boolean(context.user) &&
      (context.companyId === companyId ||
        context.user?.role === "SUPER_ADMIN" ||
        context.user?.role === "GHUBA_ADMIN") &&
      context.user?.role !== "CUSTOMER" &&
      context.user?.role !== "CONSUMER" &&
      context.user?.role !== "CLIENT";

    try {
      const { booking, alreadyExists } = await createAuthoritativeServiceBooking({
        companyId,
        marketplaceListingId,
        orderId,
        consumerId,
        customerName,
        customerPhone,
        customerEmail,
        assignedStaffId,
        resourceId,
        items: isAuthorizedStaff ? items : undefined,
        vertical,
        pricingModel,
        bookingDate,
        startTime,
        endTime,
        durationMinutes,
        bufferTimeMinutes,
        basePrice: isAuthorizedStaff ? basePrice : undefined,
        depositRequired: isAuthorizedStaff ? depositRequired : undefined,
        depositAmount: isAuthorizedStaff ? depositAmount : undefined,
        depositPaid: isAuthorizedStaff ? depositPaid : false,
        totalAmount: isAuthorizedStaff ? totalAmount : undefined,
        channel: channel || (isWalkIn ? "POS" : "WEBSITE"),
        isWalkIn: isAuthorizedStaff ? isWalkIn : false,
        serviceLocationType,
        serviceAddress,
        propertyDetails,
        notes,
        customerInstructions,
        idempotencyKey: idempotencyKey || headerIdempotency || null,
        actorId: context.user?.id || "PUBLIC_GUEST",
        actorRole: context.user?.role || "CUSTOMER",
      });

      return NextResponse.json(
        { success: true, data: booking, alreadyExists },
        { status: alreadyExists ? 200 : 201 }
      );
    } catch (error: any) {
      if (error instanceof SlotConflictError) {
        const conflictMsg = error?.message || "Time slot is unavailable";
        return NextResponse.json({ success: false, error: conflictMsg }, { status: 409 });
      }
      return NextResponse.json(
        { success: false, error: "Failed to create service booking" },
        { status: 400 }
      );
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

    const isRescheduleRequest = Boolean(newDate || newStartTime || assignedStaffId !== undefined);
    const isReminderAction = action === "SEND_REMINDER";
    const hasMetaUpdate = tipAmount !== undefined || cutNotes !== undefined || beautyProfile !== undefined;
    const ALLOWED_PAYMENT_STATUSES = new Set([
      "PENDING",
      "COMPLETED",
      "REFUNDED",
      "PARTIALLY_REFUNDED",
    ]);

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

    if (paymentStatus && !ALLOWED_PAYMENT_STATUSES.has(String(paymentStatus).toUpperCase())) {
      return NextResponse.json(
        { success: false, error: "Invalid paymentStatus value" },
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
              : ["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(normStatus)
                ? "CANCELLED"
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
            company: { select: { name: true, slug: true } },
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

        const updatePayload: any = {
          ...(dispatchStatus ? { dispatchStatus } : {}),
          ...(serviceLatitude !== undefined ? { serviceLatitude: Number(serviceLatitude) } : {}),
          ...(serviceLongitude !== undefined ? { serviceLongitude: Number(serviceLongitude) } : {}),
          ...(Array.isArray(crewStaffIds) ? { crewStaffIds } : {}),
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
          let whatsappSent = false;
          try {
            const normalized = normalizePhoneNumber(existing.customerPhone);
            if (normalized && normalized.replace(/\D/g, "").length >= 7) {
              const account = await prisma.whatsAppAccount.findFirst({
                where: { companyId, status: "CONNECTED" } as any,
              });
              if (account && account.phoneNumberId) {
                const accessToken = decryptWhatsAppAccessToken(account);
                if (accessToken) {
                  const client = new MetaWhatsAppClient({
                    accessToken,
                    phoneNumberId: account.phoneNumberId,
                  });
                  const dateLabel = existing.bookingDate.toISOString().slice(0, 10);
                  const serviceLabel = existing.marketplaceListing?.name || existing.notes || "Appointment";
                  const staffLabel = existing.assignedStaff?.user?.name || existing.assignedStaff?.jobTitle || "our team";
                  const token = existing.bookingReference
                    ? buildSignedTrackingToken(companyId, existing.bookingReference)
                    : "";
                  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || "";
                  const trackUrl =
                    baseUrl && existing.company?.slug && existing.bookingReference
                      ? `\nManage / Reschedule: ${baseUrl}/site/${existing.company.slug}/bookings?ref=${encodeURIComponent(existing.bookingReference)}${token ? `&token=${encodeURIComponent(token)}` : ""}`
                      : "";
                  await client.sendTextMessage({
                    to: normalized,
                    body: `Hi ${existing.customerName}, reminder for your ${serviceLabel} at ${existing.company?.name || "our shop"} on ${dateLabel} at ${existing.startTime} with ${staffLabel}. Ref: ${existing.bookingReference || existing.id.slice(-6)}.${trackUrl}`,
                  });
                  whatsappSent = true;
                }
              }
            }
          } catch (waErr) {
            console.warn("[Booking WhatsApp Reminder] skipped:", waErr);
          }

          prevProps.reminderSentAt = new Date().toISOString();
          prevProps.reminderChannel = whatsappSent ? "WHATSAPP" : "LOGGED";
          updatePayload.propertyDetails = prevProps;
          prevHistory.push({
            actorId: context.user?.id || "STAFF",
            actorRole: context.user?.role || "ADMIN",
            fromStatus: existing.status,
            toStatus: existing.status,
            reason: whatsappSent
              ? "WhatsApp appointment reminder sent"
              : "Reminder logged (WhatsApp account not connected)",
            timestamp: new Date().toISOString(),
          });
          updatePayload.auditHistory = prevHistory;
        }

        if (paymentStatus) {
          const normalizedPay = String(paymentStatus).toUpperCase();
          updatePayload.paymentStatus = normalizedPay;
          if (normalizedPay === "COMPLETED") {
            updatePayload.depositPaid = true;

            // Synchronize CustomerOrder + Payment so payment method breakdowns & financial reports reconcile
            try {
              const serviceTotal = Number(existing.totalAmount || existing.basePrice || 0);
              const tipVal = Math.max(0, Number(tipAmount ?? prevProps.tipAmount ?? 0) || 0);
              const grossPaid = Math.max(0, serviceTotal + tipVal);
              const methodNorm = String(paymentMethod || "CASH").toUpperCase();

              let targetOrderId = existing.orderId;
              if (!targetOrderId) {
                const createdOrder = await prisma.customerOrder.create({
                  data: {
                    companyId,
                    consumerId: existing.consumerId || null,
                    name: existing.customerName,
                    email: existing.customerEmail || null,
                    phone: existing.customerPhone,
                    orderType: "SERVICE",
                    channel: (existing.channel as any) || "POS",
                    paymentStatus: "COMPLETED",
                    paymentMethod: (["MPESA", "CASH", "CARD", "BANK_TRANSFER", "PAYSTACK", "STRIPE", "PAYPAL"].includes(methodNorm)
                      ? methodNorm
                      : "CASH") as any,
                    totalPrice: serviceTotal,
                    totalFinalPrice: grossPaid,
                    status: "COMPLETED",
                    notes: `Appointment ${existing.bookingReference || existing.id.slice(-6)}`,
                    items: existing.marketplaceListingId
                      ? {
                          create: [
                            {
                              marketplaceListingId: existing.marketplaceListingId,
                              companyId,
                              quantity: 1,
                              price: serviceTotal,
                              totalPrice: serviceTotal,
                              name: existing.marketplaceListing?.name || "Service Appointment",
                            },
                          ],
                        }
                      : undefined,
                  } as any,
                });
                targetOrderId = createdOrder.id;
                updatePayload.orderId = targetOrderId;
              } else {
                await prisma.customerOrder.update({
                  where: { id: targetOrderId },
                  data: {
                    paymentStatus: "COMPLETED",
                    paymentMethod: (["MPESA", "CASH", "CARD", "BANK_TRANSFER", "PAYSTACK", "STRIPE", "PAYPAL"].includes(methodNorm)
                      ? methodNorm
                      : "CASH") as any,
                  },
                });
              }

              await syncAuthoritativePayment({
                orderId: targetOrderId,
                companyId,
                transactionId: `BK-${existing.id}-${Date.now()}`,
                amount: grossPaid,
                provider: methodNorm,
                channel: (existing.channel as any) || "POS",
                status: "COMPLETED",
                paidAt: new Date(),
                metadata: {
                  bookingId: existing.id,
                  bookingReference: existing.bookingReference,
                  tipAmount: tipVal,
                  source: "ADMIN_BOOKING_PAYMENT",
                },
              });
            } catch (syncErr) {
              console.warn("[BOOKING_PAYMENT_SYNC_WARN]", syncErr);
            }
          }
          prevHistory.push({
            actorId: context.user?.id || "STAFF",
            actorRole: context.user?.role || "ADMIN",
            fromStatus: existing.status,
            toStatus: existing.status,
            reason: `Payment ${normalizedPay}${paymentMethod ? ` (${paymentMethod})` : ""}${tipAmount ? ` + Tip ${tipAmount}` : ""}${reason ? `: ${reason}` : ""}`,
            timestamp: new Date().toISOString(),
          });
          updatePayload.auditHistory = prevHistory;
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
      return NextResponse.json(
        { success: false, error: error?.message || "Failed to update booking" },
        { status: 404 }
      );
    }
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
  }
);
