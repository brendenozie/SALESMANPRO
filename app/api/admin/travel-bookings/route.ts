import { hasAnyPermission } from "@/lib/rbac";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import crypto from "crypto";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const formatDate = (date?: Date | string | null) =>
  date ? new Date(date).toISOString().split("T")[0] : "N/A";

  function formatBookingRecord(booking: any) {
    return {
      id: booking.id,
      bookingRef: booking.bookingRef || `TRV-${booking.id.slice(-6).toUpperCase()}`,
      title: booking.title || booking.tourPackage?.name || "Travel Booking",
      description: booking.description || "",
      bookingType: booking.bookingType,
      startDate: formatDate(booking.startDate),
      endDate: formatDate(booking.endDate),
      totalPrice: booking.totalPrice ?? 0,
      status: booking.status,
      notes: booking.notes || "",
      clientId: booking.clientId || null,
      customerName:
        booking.contactName ||
        booking.client?.user?.name ||
        booking.consumer?.user?.name ||
        "Guest Traveler",
      customerEmail:
        booking.contactEmail ||
        booking.client?.user?.email ||
        booking.consumer?.user?.email ||
        "N/A",
      customerPhone:
        booking.contactPhone ||
        booking.client?.user?.phone ||
        booking.consumer?.user?.phone ||
        "",
      tourPackageId: booking.tourPackageId || null,
      tourPackageName: booking.tourPackage?.name || "N/A",
      departureId: booking.departureId || null,
      departureDate: booking.departure?.departureDate
        ? formatDate(booking.departure.departureDate)
        : null,
      destinationId: booking.destinationId || null,
      destinationName: booking.destination?.name || "N/A",
      adultsCount: booking.adultsCount ?? 1,
      childrenCount: booking.childrenCount ?? 0,
      travelers: Array.isArray(booking.travelers) ? booking.travelers : [],
      specialRequests: booking.specialRequests || "",
      paymentStatus: booking.paymentStatus || "UNPAID",
      amountPaid: booking.amountPaid ?? 0,
      balanceDue:
        booking.balanceDue ??
        Math.max(0, (booking.totalPrice ?? 0) - (booking.amountPaid ?? 0)),
      depositAmount: booking.depositAmount ?? 0,
      currency: booking.currency || "KES",
      paymentMethod: booking.paymentMethod || null,
      paymentReference: booking.paymentReference || null,
      refundAmount: booking.refundAmount ?? 0,
      cancellationReason: booking.cancellationReason || null,
      auditLog: Array.isArray(booking.auditLog) ? booking.auditLog : [],
      createdAt: booking.createdAt,
    };
  }

  // GET /api/admin/travel-bookings
  async function handleGET(_request: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Company context is required", 400);

    try {

      const cacheKey = buildTenantCacheKey(companyId, "travel-bookings", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch { }

      const bookings = await prisma.booking.findMany({
        take: 200,
        where: {
          companyId,
          bookingType: {
            in: [
              "TOUR_PACKAGE_BOOKING",
              "CUSTOM_TRIP_BOOKING",
              "ACCOMMODATION_BOOKING",
              "FLIGHT_BOOKING",
              "OTHER_TRAVEL_SERVICE",
            ],
          },
        },
        include: {
          client: { select: { user: { select: { name: true, email: true, phone: true } } } },
          consumer: { select: { user: { select: { name: true, email: true, phone: true } } } },
          tourPackage: { select: { name: true } },
          departure: { select: { departureDate: true } },
          destination: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      const formatted = bookings.map(formatBookingRecord);

      try {
        await cacheSet(cacheKey, formatted, 60);
      } catch { }

      return formatResponse(true, formatted);
    } catch (error: any) {
      console.error("Error fetching travel bookings:", error);
      return formatResponse(false, null, "Failed to fetch travel bookings", 500);
    }
  }

    // POST /api/admin/travel-bookings
    async function handlePOST(request: Request, context: HandlerContext) {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Company context is required", 400);

      try {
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
          departureId,
          destinationId,
          notes,
          adultsCount,
          childrenCount,
          travelers,
          contactName,
          contactEmail,
          contactPhone,
          specialRequests,
          currency,
          amountPaid,
          paymentMethod,
          paymentReference,
        } = body;

        if (!title || !bookingType || !startDate || !endDate || totalPrice === undefined) {
          return formatResponse(
            false,
            null,
            "Title, booking type, start date, end date, and total price are required",
            400,
          );
        }

        if (new Date(startDate) > new Date(endDate)) {
          return formatResponse(false, null, "Start date cannot be after end date", 400);
        }

        const parsedTotal = parseFloat(totalPrice);
        const parsedPaid = amountPaid ? parseFloat(amountPaid) : 0;
        if (Number.isNaN(parsedTotal) || parsedTotal < 0) {
          return formatResponse(false, null, "Total price must be a valid non-negative number", 400);
        }
        if (Number.isNaN(parsedPaid) || parsedPaid < 0) {
          return formatResponse(false, null, "Amount paid must be a valid non-negative number", 400);
        }

        if (parsedPaid > 0 && !hasAnyPermission(context.authContext, ["finance.transactions", "pos.create_sale"])) {

          return formatResponse(false, null, "Recording a payment needs the finance or sales permission", 403);

        }

        

        const parsedAdults = adultsCount ? Math.max(1, parseInt(adultsCount, 10)) : 1;
        const parsedChildren = childrenCount ? Math.max(0, parseInt(childrenCount, 10)) : 0;
        const seatsNeeded = parsedAdults + parsedChildren;

        const balanceDue = Math.max(0, parsedTotal - parsedPaid);
        const paymentStatus =
          parsedPaid >= parsedTotal && parsedTotal > 0
            ? "PAID"
            : parsedPaid > 0
              ? "PARTIALLY_PAID"
              : "UNPAID";

        const bookingRef = `TRV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

        const auditEntry = {
          timestamp: new Date().toISOString(),
          actorId: context.user?.id || "admin",
          actorName: context.user?.name || "Admin",
          action: "MANUAL_BOOKING_CREATED",
          toStatus: status || "PENDING",
        };

        const newBooking = await prisma.$transaction(async (tx) => {
          if (departureId && status !== "CANCELLED") {
            const dep = await tx.tourDeparture.findFirst({
              where: { id: departureId, companyId },
            });
            if (!dep) {
              throw new Error("DEPARTURE_NOT_FOUND");
            }
            if (dep.status === "CANCELLED" || dep.status === "CLOSED" || dep.status === "COMPLETED") {
              throw new Error("DEPARTURE_UNAVAILABLE");
            }
            const remaining = dep.totalCapacity - dep.bookedSeats;
            if (remaining < seatsNeeded) {
              throw new Error(`INSUFFICIENT_CAPACITY:${remaining}`);
            }
            const nextBooked = dep.bookedSeats + seatsNeeded;
            await tx.tourDeparture.update({
              where: { id: dep.id },
              data: {
                bookedSeats: nextBooked,
                status: nextBooked >= dep.totalCapacity ? "FULL" : dep.status,
              },
            });
          }

          return tx.booking.create({
            data: {
              bookingRef,
              title,
              description: description || null,
              bookingType,
              startDate: new Date(startDate),
              endDate: new Date(endDate),
              totalPrice: parsedTotal,
              status: status || "PENDING",
              notes: notes || null,
              adultsCount: parsedAdults,
              childrenCount: parsedChildren,
              travelers: Array.isArray(travelers) ? travelers : undefined,
              contactName: contactName || null,
              contactEmail: contactEmail || null,
              contactPhone: contactPhone || null,
              specialRequests: specialRequests || null,
              currency: currency || "KES",
              amountPaid: parsedPaid,
              balanceDue,
              paymentStatus,
              paymentMethod: paymentMethod || null,
              paymentReference: paymentReference || null,
              auditLog: [auditEntry],
              company: { connect: { id: companyId } },
              ...(clientId && { client: { connect: { id: clientId } } }),
              ...(tourPackageId && { tourPackage: { connect: { id: tourPackageId } } }),
              ...(departureId && { departure: { connect: { id: departureId } } }),
              ...(destinationId && { destination: { connect: { id: destinationId } } }),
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

      return formatResponse(true, formatBookingRecord(newBooking), "Booking created successfully", 201);
    } catch (error: any) {
      if (error?.message === "DEPARTURE_NOT_FOUND") {
        return formatResponse(false, null, "Selected departure not found", 404);
      }
      if (error?.message === "DEPARTURE_UNAVAILABLE") {
        return formatResponse(false, null, "Selected departure is closed or cancelled", 400);
      }
      if (typeof error?.message === "string" && error.message.startsWith("INSUFFICIENT_CAPACITY:")) {
        const rem = error.message.split(":")[1];
        return formatResponse(false, null, `Insufficient departure capacity (${rem} seats remaining)`, 409);
      }
      console.error("Error creating travel booking:", error);
      return formatResponse(false, null, "Failed to create travel booking", 500);
    }
  }

  export const GET = withApiHandler(handleGET, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { clientId: "client", tourPackageId: "tourPackage", departureId: "tourDeparture", destinationId: "destination" },
  });

  export const POST = withApiHandler(handlePOST, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { clientId: "client", tourPackageId: "tourPackage", departureId: "tourDeparture", destinationId: "destination" },
  });
