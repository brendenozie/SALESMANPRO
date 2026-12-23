import { hasAnyPermission } from "@/lib/rbac";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { sendTravelBookingNotification } from "@/lib/travel/travelNotifications";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const formatDate = (date?: Date | string | null) =>
  date ? new Date(date).toISOString().split("T")[0] : "N/A";

  // PUT /api/admin/travel-bookings/[bookingId]
  async function handlePUT(request: Request, context: HandlerContext) {
    const companyId = context.companyId;
    const bookingId = context.params?.bookingId;
    if (!isValidObjectId(bookingId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    if (!companyId) return formatResponse(false, null, "Company context is required", 400);
    if (!bookingId) return formatResponse(false, null, "Booking ID is required", 400);

    try {
      const existingBooking = await prisma.booking.findFirst({
        where: { id: bookingId, companyId },
      });

        if (!existingBooking) {
          return formatResponse(false, null, "Booking not found or unauthorized", 404);
        }

        const parsed_body = await parseJsonBody(request, portalPayloadSchema);
        if (!parsed_body.success) return parsed_body.response;
        const body = parsed_body.data as any;
        const {
          title,
          description,
          bookingType,
          startDate,
          endDate,
          totalPrice,
          status,
          clientId,
          tourPackageId,
          destinationId,
          notes,
          recordPaymentAmount,
          paymentMethod,
          paymentReference,
          refundAmount,
          refundReference,
          cancellationReason,
        } = body;

        if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
          return formatResponse(false, null, "Start date cannot be after end date", 400);
        }

        const nextTotalPrice =
          totalPrice !== undefined ? parseFloat(totalPrice) : existingBooking.totalPrice ?? 0;

        if (Number(recordPaymentAmount) > 0 && !hasAnyPermission(context.authContext, ["finance.transactions", "pos.create_sale"])) {

          return formatResponse(false, null, "Recording a payment needs the finance or sales permission", 403);

        }

        if (Number(refundAmount) > 0) {

          if (!hasAnyPermission(context.authContext, ["orders.refund", "finance.transactions"])) {

            return formatResponse(false, null, "Recording a refund needs the refund permission", 403);

          }

          const refundable = (existingBooking.amountPaid ?? 0) - (existingBooking.refundAmount ?? 0);

          if (Number(refundAmount) > refundable) {

            return formatResponse(false, null, `Only ${refundable.toLocaleString()} can be refunded on this booking`, 400);

          }

        }

        let nextAmountPaid = existingBooking.amountPaid ?? 0;
        if (recordPaymentAmount !== undefined && Number(recordPaymentAmount) > 0) {
          nextAmountPaid += Number(recordPaymentAmount);
        }

          let nextRefundAmount = existingBooking.refundAmount ?? 0;
          if(refundAmount !== undefined && Number(refundAmount) > 0) {
            nextRefundAmount += Number(refundAmount);
      }

    const nextBalanceDue = Math.max(0, nextTotalPrice - nextAmountPaid);
      let nextPaymentStatus = existingBooking.paymentStatus || "UNPAID";

      if (nextRefundAmount > 0) {
        nextPaymentStatus =
          nextRefundAmount >= nextAmountPaid ? "REFUNDED" : "PARTIALLY_REFUNDED";
      } else if (nextAmountPaid >= nextTotalPrice && nextTotalPrice > 0) {
        nextPaymentStatus = "PAID";
      } else if (nextAmountPaid > 0) {
        nextPaymentStatus = "PARTIALLY_PAID";
      }

      const prevAudit = Array.isArray(existingBooking.auditLog)
        ? (existingBooking.auditLog as any[])
        : [];
      const newAuditEntries: any[] = [];

      if (status && status !== existingBooking.status) {
        newAuditEntries.push({
          timestamp: new Date().toISOString(),
          actorId: context.user?.id || "admin",
          actorName: context.user?.name || "Admin",
          action: "STATUS_CHANGED",
          fromStatus: existingBooking.status,
          toStatus: status,
          note: cancellationReason || undefined,
        });
      }
      if (recordPaymentAmount && Number(recordPaymentAmount) > 0) {
        newAuditEntries.push({
          timestamp: new Date().toISOString(),
          actorId: context.user?.id || "admin",
          actorName: context.user?.name || "Admin",
          action: "OFFLINE_PAYMENT_RECORDED",
          note: `Amount: ${recordPaymentAmount} (${paymentMethod || "MANUAL"}) Ref: ${paymentReference || "N/A"}`,
        });
      }
      if (refundAmount && Number(refundAmount) > 0) {
        newAuditEntries.push({
          timestamp: new Date().toISOString(),
          actorId: context.user?.id || "admin",
          actorName: context.user?.name || "Admin",
          action: "REFUND_RECORDED",
          note: `Refund: ${refundAmount} Ref: ${refundReference || "N/A"}`,
        });
      }

      const updatedBooking = await prisma.$transaction(async (tx) => {
        // Release departure seats if transitioning to CANCELLED, or re-allocate if restoring from CANCELLED
        if (
          status === "CANCELLED" &&
          existingBooking.status !== "CANCELLED" &&
          existingBooking.departureId
        ) {
          const seatsToRelease =
            (existingBooking.adultsCount ?? 1) + (existingBooking.childrenCount ?? 0);
          const dep = await tx.tourDeparture.findUnique({
            where: { id: existingBooking.departureId },
          });
          if (dep) {
            const nextBooked = Math.max(0, dep.bookedSeats - seatsToRelease);
            await tx.tourDeparture.update({
              where: { id: dep.id },
              data: {
                bookedSeats: nextBooked,
                status: dep.status === "FULL" && nextBooked < dep.totalCapacity ? "OPEN" : dep.status,
              },
            });
          }
        } else if (
          status &&
          status !== "CANCELLED" &&
          existingBooking.status === "CANCELLED" &&
          existingBooking.departureId
        ) {
          const seatsToAllocate =
            (existingBooking.adultsCount ?? 1) + (existingBooking.childrenCount ?? 0);
          const dep = await tx.tourDeparture.findUnique({
            where: { id: existingBooking.departureId },
          });
          if (dep) {
            const remaining = dep.totalCapacity - dep.bookedSeats;
            if (remaining < seatsToAllocate) {
              throw new Error(`INSUFFICIENT_CAPACITY:${remaining}`);
            }
            const nextBooked = dep.bookedSeats + seatsToAllocate;
            await tx.tourDeparture.update({
              where: { id: dep.id },
              data: {
                bookedSeats: nextBooked,
                status: nextBooked >= dep.totalCapacity ? "FULL" : dep.status,
              },
            });
          }
        }

        return tx.booking.update({
          where: { id: bookingId },
          data: {
            ...(title !== undefined && { title }),
            ...(description !== undefined && { description: description || null }),
            ...(bookingType !== undefined && { bookingType }),
            ...(startDate !== undefined && { startDate: new Date(startDate) }),
            ...(endDate !== undefined && { endDate: new Date(endDate) }),
            totalPrice: nextTotalPrice,
            ...(status !== undefined && { status }),
            ...(notes !== undefined && { notes: notes || null }),
            ...(clientId !== undefined && clientId && { clientId }),
            ...(tourPackageId !== undefined && { tourPackageId: tourPackageId || null }),
            ...(destinationId !== undefined && { destinationId: destinationId || null }),
            amountPaid: nextAmountPaid,
            balanceDue: nextBalanceDue,
            paymentStatus: nextPaymentStatus,
            ...(paymentMethod && { paymentMethod }),
            ...(paymentReference && { paymentReference }),
            ...(status === "CANCELLED" &&
              existingBooking.status !== "CANCELLED" && {
              cancelledAt: new Date(),
              cancellationReason: cancellationReason || null,
            }),
            ...(refundAmount &&
              Number(refundAmount) > 0 && {
              refundAmount: nextRefundAmount,
              refundedAt: new Date(),
              refundReference: refundReference || null,
            }),
            ...(newAuditEntries.length > 0 && {
              auditLog: [...prevAudit, ...newAuditEntries],
            }),
          },
          include: {
            client: { select: { user: { select: { name: true, email: true, phone: true } } } },
            consumer: { select: { user: { select: { name: true, email: true, phone: true } } } },
            tourPackage: { select: { name: true } },
            departure: { select: { departureDate: true } },
            destination: { select: { name: true } },
          },
        });
      });

        try {
          await cacheDel(`tenant:${companyId}:travel-bookings:*`);
          await cacheDel(`tenant:${companyId}:travel:*`);
          await cacheDel(`admin:travel-bookings:${companyId}:*`);
        } catch {}

    if (status === "CONFIRMED" && existingBooking.status !== "CONFIRMED") {
      sendTravelBookingNotification({ companyId, event: "BOOKING_CONFIRMED", booking: updatedBooking }).catch(() => {});
    } else if (status === "CANCELLED" && existingBooking.status !== "CANCELLED") {
      sendTravelBookingNotification({ companyId, event: "BOOKING_CANCELLED", booking: updatedBooking }).catch(() => {});
    } else if (recordPaymentAmount && Number(recordPaymentAmount) > 0) {
      sendTravelBookingNotification({ companyId, event: "PAYMENT_RECEIVED", booking: updatedBooking }).catch(() => {});
    }

    return formatResponse(true, {
          id: updatedBooking.id,
          bookingRef: updatedBooking.bookingRef || `TRV-${updatedBooking.id.slice(-6).toUpperCase()}`,
          title: updatedBooking.title,
          description: updatedBooking.description || "",
          bookingType: updatedBooking.bookingType,
          startDate: formatDate(updatedBooking.startDate),
          endDate: formatDate(updatedBooking.endDate),
          totalPrice: updatedBooking.totalPrice ?? 0,
          status: updatedBooking.status,
          notes: updatedBooking.notes || "",
          clientId: updatedBooking.clientId || null,
          customerName:
            updatedBooking.contactName ||
            updatedBooking.client?.user?.name ||
            updatedBooking.consumer?.user?.name ||
            "Guest Traveler",
          customerEmail:
            updatedBooking.contactEmail ||
            updatedBooking.client?.user?.email ||
            updatedBooking.consumer?.user?.email ||
            "N/A",
          tourPackageId: updatedBooking.tourPackageId || null,
          tourPackageName: updatedBooking.tourPackage?.name || "N/A",
          destinationId: updatedBooking.destinationId || null,
        destinationName: updatedBooking.destination?.name || "N/A",
        paymentStatus: updatedBooking.paymentStatus || "UNPAID",
        amountPaid: updatedBooking.amountPaid ?? 0,
        balanceDue: updatedBooking.balanceDue ?? 0,
        refundAmount: updatedBooking.refundAmount ?? 0,
      });
    } catch (error: any) {
      console.error(`Error updating travel booking ${bookingId}:`, error);
      return formatResponse(false, null, "Failed to update travel booking", 500);
    }
  }

    // DELETE /api/admin/travel-bookings/[bookingId]
    async function handleDELETE(_request: Request, context: HandlerContext) {
      const companyId = context.companyId;
      const bookingId = context.params?.bookingId;
    if (!isValidObjectId(bookingId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
      if (!companyId) return formatResponse(false, null, "Company context is required", 400);
      if (!bookingId) return formatResponse(false, null, "Booking ID is required", 400);

      try {
        const booking = await prisma.booking.findFirst({
          where: { id: bookingId, companyId },
          select: { id: true, departureId: true, status: true, adultsCount: true, childrenCount: true },
        });

        if (!booking) {
          return formatResponse(false, null, "Booking not found or unauthorized", 404);
        }

        await prisma.$transaction(async (tx) => {
          if (booking.departureId && booking.status !== "CANCELLED") {
            const seatsToRelease = (booking.adultsCount ?? 1) + (booking.childrenCount ?? 0);
            const dep = await tx.tourDeparture.findUnique({ where: { id: booking.departureId } });
            if (dep) {
              const nextBooked = Math.max(0, dep.bookedSeats - seatsToRelease);
              await tx.tourDeparture.update({
                where: { id: dep.id },
                data: {
                  bookedSeats: nextBooked,
                  status: dep.status === "FULL" && nextBooked < dep.totalCapacity ? "OPEN" : dep.status,
                },
              });
            }
          }
          await tx.booking.delete({ where: { id: bookingId } });
        });


        try {
          await cacheDel(`tenant:${companyId}:travel-bookings:*`);
          await cacheDel(`tenant:${companyId}:travel:*`);
          await cacheDel(`admin:travel-bookings:${companyId}:*`);
        } catch { }

      return formatResponse(true, { message: "Booking deleted successfully." });
    } catch (error: any) {
      console.error(`Error deleting travel booking ${bookingId}:`, error);
      return formatResponse(false, null, "Failed to delete travel booking", 500);
    }
  }

  export const PUT = withApiHandler(handlePUT, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { bookingId: "booking", clientId: "client", tourPackageId: "tourPackage", destinationId: "destination", departureId: "tourDeparture" },
  });

  export const DELETE = withApiHandler(handleDELETE, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { bookingId: "booking", clientId: "client", tourPackageId: "tourPackage", destinationId: "destination", departureId: "tourDeparture" },
  });
