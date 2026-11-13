/**
 * app/api/services/bookings/public/route.ts
 *
 * Customer Self-Service Booking & Quote Lookup, Rescheduling, Cancellation, and Quote Approval.
 * Protected by rate limiting + bookingReference/jobNumber + phone verification.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import {
  calculateServiceAvailability,
  minutesToTimeString,
  timeStringToMinutes,
} from "@/lib/services/availabilityEngine";
import { transitionServiceBookingStatus } from "@/lib/services/serviceLifecycle";
import { getStkTransactionStatus } from "@/lib/pos/mpesaService";

function normalizePhoneDigits(phone?: string | null): string {
  return String(phone || "").replace(/\D/g, "");
}

function phonesMatch(stored?: string | null, provided?: string | null): boolean {
  const a = normalizePhoneDigits(stored);
  const b = normalizePhoneDigits(provided);
  if (!a || !b || b.length < 6) return false;
  const suffixA = a.slice(-Math.min(9, a.length));
  const suffixB = b.slice(-Math.min(9, b.length));
  return a === b || suffixA === suffixB || a.endsWith(b) || b.endsWith(a);
}

async function resolveBookingAndJobCard(params: {
  reference: string;
  phone: string;
  companyId?: string | null;
  slug?: string | null;
}) {
  const ref = params.reference.trim().toUpperCase();
  let resolvedCompanyId = params.companyId || null;

  if (!resolvedCompanyId && params.slug) {
    const company = await prisma.company.findFirst({
      where: { slug: params.slug },
      select: { id: true },
    });
    if (company) resolvedCompanyId = company.id;
  }

  const bookingWhere: any = { bookingReference: ref };
  if (resolvedCompanyId) bookingWhere.companyId = resolvedCompanyId;

  let booking = await prisma.serviceBooking.findFirst({
    where: bookingWhere,
    include: {
      marketplaceListing: { select: { id: true, title: true, name: true, price: true } },
      company: { select: { id: true, name: true, slug: true, serviceBookingPolicies: true } },
    },
  });

  let jobCard: any = null;
  if (booking) {
    jobCard = await prisma.serviceJobCard.findFirst({
      where: { bookingId: booking.id, companyId: booking.companyId },
      orderBy: { createdAt: "desc" },
    });
  } else {
    const jobWhere: any = { jobNumber: ref };
    if (resolvedCompanyId) jobWhere.companyId = resolvedCompanyId;
    jobCard = await prisma.serviceJobCard.findFirst({
      where: jobWhere,
      include: {
        marketplaceListing: { select: { id: true, title: true, name: true, price: true } },
        company: { select: { id: true, name: true, slug: true, serviceBookingPolicies: true } },
      },
    });
    if (jobCard?.bookingId) {
      booking = await prisma.serviceBooking.findFirst({
        where: { id: jobCard.bookingId, companyId: jobCard.companyId },
        include: {
          marketplaceListing: { select: { id: true, title: true, name: true, price: true } },
          company: { select: { id: true, name: true, slug: true, serviceBookingPolicies: true } },
        },
      });
    }
  }

  if (!booking && !jobCard) {
    return { error: "No booking or job card found with that reference.", status: 404 as const };
  }

  const storedPhone = booking?.customerPhone || jobCard?.customerPhone;
  if (!phonesMatch(storedPhone, params.phone)) {
    return { error: "Phone number does not match this booking reference.", status: 403 as const };
  }

  return { booking, jobCard };
}

function serializeLookup(booking: any, jobCard: any) {
  const company = booking?.company || jobCard?.company;
  const policies = (company?.serviceBookingPolicies as any) || {};
  const allowCustomerReschedule = policies.allowCustomerReschedule !== false;
  const allowCustomerCancel = policies.allowCustomerCancel !== false;

  return {
    companyId: booking?.companyId || jobCard?.companyId,
    companyName: company?.name || "",
    booking: booking
      ? {
          id: booking.id,
          bookingReference: booking.bookingReference,
          status: booking.status,
          vertical: booking.vertical,
          bookingDate: booking.bookingDate instanceof Date ? booking.bookingDate.toISOString().split("T")[0] : booking.bookingDate,
          startTime: booking.startTime,
          endTime: booking.endTime,
          durationMinutes: booking.durationMinutes,
          customerName: booking.customerName,
          serviceName: booking.marketplaceListing?.title || booking.marketplaceListing?.name || booking.notes || "Service Booking",
          marketplaceListingId: booking.marketplaceListingId,
          assignedStaffId: booking.assignedStaffId,
          depositRequired: Boolean(booking.depositRequired),
          depositAmount: Number(booking.depositAmount || 0),
          depositPaid: Boolean(booking.depositPaid),
          totalPrice: Number(booking.totalAmount || booking.marketplaceListing?.price || 0),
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
          serviceName: jobCard.marketplaceListing?.title || jobCard.marketplaceListing?.name || "Service Work Order",
        }
      : null,
    policies: {
      allowCustomerReschedule,
      allowCustomerCancel,
    },
  };
}

export const GET = withApiHandler(
  async (req: NextRequest) => {
    const { searchParams } = new URL(req.url);
    const reference = searchParams.get("bookingReference") || searchParams.get("ref") || "";
    const phone = searchParams.get("phone") || "";
    const companyId = searchParams.get("companyId");
    const slug = searchParams.get("slug");

    if (!reference.trim() || !phone.trim()) {
      return NextResponse.json(
        { success: false, error: "bookingReference and phone are required" },
        { status: 400 }
      );
    }

    const resolved = await resolveBookingAndJobCard({ reference, phone, companyId, slug });
    if ("error" in resolved) {
      return NextResponse.json({ success: false, error: resolved.error }, { status: resolved.status });
    }

    return NextResponse.json({
      success: true,
      data: serializeLookup(resolved.booking, resolved.jobCard),
    });
  },
  {
    requireAuth: false,
    requireTenant: false,
    requireRateLimit: true,
  }
);

export const PATCH = withApiHandler(
  async (req: NextRequest) => {
    const body = await req.json();
    const {
      bookingReference,
      ref,
      phone,
      companyId,
      slug,
      action,
      newDate,
      newStartTime,
      reason,
    } = body;

    const reference = String(bookingReference || ref || "").trim();
    if (!reference || !phone || !action) {
      return NextResponse.json(
        { success: false, error: "bookingReference, phone, and action are required" },
        { status: 400 }
      );
    }

    const resolved = await resolveBookingAndJobCard({
      reference,
      phone: String(phone),
      companyId,
      slug,
    });
    if ("error" in resolved) {
      return NextResponse.json({ success: false, error: resolved.error }, { status: resolved.status });
    }

    const { booking, jobCard } = resolved;
    const company = booking?.company || jobCard?.company;
    const policies = (company?.serviceBookingPolicies as any) || {};

    if (action === "CANCEL") {
      if (!booking) {
        return NextResponse.json({ success: false, error: "No booking associated with this reference" }, { status: 400 });
      }
      if (policies.allowCustomerCancel === false) {
        return NextResponse.json(
          { success: false, error: "Self-service cancellation is disabled by this business" },
          { status: 403 }
        );
      }

      const updated = await transitionServiceBookingStatus({
        bookingId: booking.id,
        companyId: booking.companyId,
        toStatus: "CANCELLED",
        actorId: booking.customerName || "CUSTOMER",
        actorRole: "CUSTOMER",
        reason: reason || "Cancelled by customer via self-service portal",
      });

      return NextResponse.json({
        success: true,
        data: serializeLookup({ ...booking, status: updated.status }, jobCard),
      });
    }

    if (action === "RESCHEDULE") {
      if (!booking) {
        return NextResponse.json({ success: false, error: "No booking associated with this reference" }, { status: 400 });
      }
      if (policies.allowCustomerReschedule === false) {
        return NextResponse.json(
          { success: false, error: "Self-service rescheduling is disabled by this business" },
          { status: 403 }
        );
      }
      if (!newDate || !newStartTime) {
        return NextResponse.json(
          { success: false, error: "newDate (YYYY-MM-DD) and newStartTime (HH:MM) are required" },
          { status: 400 }
        );
      }

      const reschedulable = [
        "REQUESTED",
        "PENDING_APPROVAL",
        "CONFIRMED",
        "AWAITING_DEPOSIT",
        "RESCHEDULE_REQUESTED",
      ];
      if (!reschedulable.includes(booking.status)) {
        return NextResponse.json(
          { success: false, error: `Booking in status ${booking.status} cannot be rescheduled` },
          { status: 409 }
        );
      }

      const availability = await calculateServiceAvailability({
        companyId: booking.companyId,
        serviceId: booking.marketplaceListingId || undefined,
        staffId: booking.assignedStaffId || undefined,
        date: newDate,
        durationMinutes: booking.durationMinutes || 60,
      });

      const slotMatch = availability.slots.find(
        (s) => s.startTime === newStartTime && s.available
      );
      if (!slotMatch) {
        return NextResponse.json(
          { success: false, error: "Selected time slot is no longer available. Please pick another slot." },
          { status: 409 }
        );
      }

      const startMin = timeStringToMinutes(newStartTime);
      const endTime = minutesToTimeString(startMin + (booking.durationMinutes || 60));
      const targetBookingDate = new Date(`${newDate}T00:00:00.000Z`);
      const nextStatus = policies.confirmationMode === "MANUAL" ? "RESCHEDULE_REQUESTED" : "CONFIRMED";
      const prevBookingHistory = Array.isArray(booking.auditHistory) ? (booking.auditHistory as any[]) : [];

      const updated = await prisma.serviceBooking.update({
        where: { id: booking.id },
        data: {
          bookingDate: targetBookingDate,
          startTime: newStartTime,
          endTime,
          status: nextStatus,
          auditHistory: [
            ...prevBookingHistory,
            {
              actorId: booking.customerName || "CUSTOMER",
              actorRole: "CUSTOMER",
              fromStatus: booking.status,
              toStatus: nextStatus,
              reason: `Rescheduled by customer to ${newDate} ${newStartTime}`,
              timestamp: new Date().toISOString(),
            },
          ],
        },
      });

      return NextResponse.json({
        success: true,
        data: serializeLookup({ ...booking, ...updated }, jobCard),
      });
    }

    if (action === "APPROVE_QUOTE") {
      if (!jobCard) {
        return NextResponse.json({ success: false, error: "No quote/job card found for this reference" }, { status: 404 });
      }

      const approvedStage =
        jobCard.vertical === "DRYCLEANING_LAUNDRY"
          ? "WASHING"
          : jobCard.vertical === "CLEANING_MAINTENANCE"
          ? "CLEANING_IN_PROGRESS"
          : "IN_REPAIR";

      const prevHistory = Array.isArray(jobCard.auditHistory) ? (jobCard.auditHistory as any[]) : [];
      const updatedJobCard = await prisma.serviceJobCard.update({
        where: { id: jobCard.id },
        data: {
          stage: approvedStage,
          isApprovedByCustomer: true,
          auditHistory: [
            ...prevHistory,
            {
              actorId: "CUSTOMER",
              actorRole: "CUSTOMER",
              fromStage: jobCard.stage,
              toStage: approvedStage,
              timestamp: new Date().toISOString(),
            },
          ],
        },
      });

      let updatedBooking = booking;
      if (booking && ["AWAITING_QUOTE", "QUOTE_SENT", "AWAITING_CUSTOMER_ACCEPTANCE"].includes(booking.status)) {
        const nextBookingStatus = booking.depositRequired && !booking.depositPaid ? "AWAITING_DEPOSIT" : "CONFIRMED";
        const b = await transitionServiceBookingStatus({
          bookingId: booking.id,
          companyId: booking.companyId,
          toStatus: nextBookingStatus,
          actorId: booking.customerName || "CUSTOMER",
          actorRole: "CUSTOMER",
          reason: "Customer approved service quote",
        });
        updatedBooking = { ...booking, status: b.status };
      }

      return NextResponse.json({
        success: true,
        data: serializeLookup(updatedBooking, updatedJobCard),
      });
    }

    if (action === "SETTLE_BALANCE") {
      if (!booking) {
        return NextResponse.json({ success: false, error: "No booking associated with this reference" }, { status: 400 });
      }
      const checkoutRequestId = String(body.checkoutRequestId || "").trim();
      if (!checkoutRequestId) {
        return NextResponse.json({ success: false, error: "checkoutRequestId is required" }, { status: 400 });
      }

      const txn = getStkTransactionStatus(checkoutRequestId);
      if (!txn || txn.companyId !== booking.companyId || txn.status !== "COMPLETED") {
        return NextResponse.json(
          { success: false, error: "M-Pesa payment has not completed yet" },
          { status: 402 }
        );
      }

      const settledTotal = Number(
        (jobCard?.finalAmount || 0) > 0
          ? jobCard.finalAmount
          : booking.totalAmount || txn.amount || 0
      );

      const nextStatus =
        booking.status === "AWAITING_DEPOSIT" ? "CONFIRMED" : booking.status;
      const prevBookingHistory = Array.isArray(booking.auditHistory) ? (booking.auditHistory as any[]) : [];

      const updatedBooking = await prisma.serviceBooking.update({
        where: { id: booking.id },
        data: {
          depositPaid: true,
          depositAmount: settledTotal,
          totalAmount: settledTotal,
          paymentStatus: "COMPLETED",
          status: nextStatus,
          auditHistory: [
            ...prevBookingHistory,
            {
              actorId: booking.customerName || "CUSTOMER",
              actorRole: "CUSTOMER",
              fromStatus: booking.status,
              toStatus: nextStatus,
              reason: `Online M-Pesa balance settled (Receipt: ${txn.mpesaReceiptNumber || checkoutRequestId}, KES ${txn.amount})`,
              timestamp: new Date().toISOString(),
            },
          ],
        },
      });

      return NextResponse.json({
        success: true,
        data: serializeLookup({ ...booking, ...updatedBooking }, jobCard),
      });
    }

    return NextResponse.json({ success: false, error: `Unsupported action: ${action}` }, { status: 400 });
  },
  {
    requireAuth: false,
    requireTenant: false,
    requireRateLimit: true,
  }
);

