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
      status,
      reason,
      assignedStaffId,
      newDate,
      newStartTime,
      paymentStatus,
      paymentMethod,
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
    const ALLOWED_PAYMENT_STATUSES = new Set([
      "PENDING",
      "COMPLETED",
      "REFUNDED",
      "PARTIALLY_REFUNDED",
    ]);

    if (
      !status &&
      !isRescheduleRequest &&
      !paymentStatus &&
      !dispatchStatus &&
      serviceLatitude === undefined &&
      !Array.isArray(crewStaffIds)
    ) {
      return NextResponse.json(
        { success: false, error: "Target status, reschedule, paymentStatus, or dispatch update is required" },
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
        let targetStatus = status;
        if (!targetStatus) {
          const current = await prisma.serviceBooking.findFirst({
            where: { id, companyId },
            select: { status: true },
          });
          if (!current) {
            return NextResponse.json({ success: false, error: "Booking not found" }, { status: 404 });
          }
          targetStatus = current.status;
        }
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
      }

      if (
        paymentStatus ||
        dispatchStatus ||
        serviceLatitude !== undefined ||
        serviceLongitude !== undefined ||
        Array.isArray(crewStaffIds)
      ) {
        const existing = await prisma.serviceBooking.findFirst({
          where: { id, companyId },
          select: { id: true, status: true, paymentStatus: true, auditHistory: true, notes: true },
        });
        if (!existing) {
          return NextResponse.json({ success: false, error: "Booking not found" }, { status: 404 });
        }
        const updatePayload: any = {
          ...(dispatchStatus ? { dispatchStatus } : {}),
          ...(serviceLatitude !== undefined ? { serviceLatitude: Number(serviceLatitude) } : {}),
          ...(serviceLongitude !== undefined ? { serviceLongitude: Number(serviceLongitude) } : {}),
          ...(Array.isArray(crewStaffIds) ? { crewStaffIds } : {}),
        };
        if (paymentStatus) {
          const normalizedPay = String(paymentStatus).toUpperCase();
          updatePayload.paymentStatus = normalizedPay;
          if (normalizedPay === "COMPLETED") {
            updatePayload.depositPaid = true;
          }
          const prevHistory = Array.isArray(existing.auditHistory)
            ? (existing.auditHistory as any[])
            : [];
          updatePayload.auditHistory = [
            ...prevHistory,
            {
              actorId: context.user?.id || "STAFF",
              actorRole: context.user?.role || "ADMIN",
              fromStatus: existing.status,
              toStatus: existing.status,
              reason: `Payment ${normalizedPay}${paymentMethod ? ` (${paymentMethod})` : ""}${reason ? `: ${reason}` : ""}`,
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
