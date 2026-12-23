import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

// GET /api/admin/travel-departures/[departureId]/manifest
async function handleGET(_request: Request, context: HandlerContext) {
  const companyId = context.companyId;
  const departureId = context.params?.departureId;

  if (!companyId) return formatResponse(false, null, "Company context is required", 400);
  if (!isValidObjectId(departureId)) {
    return formatResponse(false, null, "Invalid departure ID format", 400);
  }

  try {
    const departure = await prisma.tourDeparture.findFirst({
      where: { id: departureId, companyId },
      include: {
        tourPackage: {
          select: {
            id: true,
            name: true,
            duration: true,
            departureLocation: true,
            returnLocation: true,
            currency: true,
          },
        },
        bookings: {
          where: { status: { not: "CANCELLED" } },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            bookingRef: true,
            status: true,
            paymentStatus: true,
            totalPrice: true,
            amountPaid: true,
            balanceDue: true,
            adultsCount: true,
            childrenCount: true,
            travelers: true,
            contactName: true,
            contactEmail: true,
            contactPhone: true,
            specialRequests: true,
            client: { select: { user: { select: { name: true, email: true, phone: true } } } },
            consumer: { select: { user: { select: { name: true, email: true, phone: true } } } },
          },
        },
      },
    });

    if (!departure) {
      return formatResponse(false, null, "Departure not found or unauthorized", 404);
    }

    const bookings = departure.bookings.map((b) => {
      const leadName =
        b.contactName || b.client?.user?.name || b.consumer?.user?.name || "Guest Traveler";
      const leadEmail =
        b.contactEmail || b.client?.user?.email || b.consumer?.user?.email || "N/A";
      const leadPhone =
        b.contactPhone || b.client?.user?.phone || b.consumer?.user?.phone || "N/A";

      const rawTravelers = Array.isArray(b.travelers) ? (b.travelers as any[]) : [];
      const travelers =
        rawTravelers.length > 0
          ? rawTravelers.map((t) => ({
              fullName: t?.fullName || leadName,
              type: t?.type || "ADULT",
              email: t?.email || leadEmail,
              phone: t?.phone || leadPhone,
              dietaryOrAccessibility: t?.dietaryOrAccessibility || "",
            }))
          : [
              {
                fullName: leadName,
                type: "LEAD",
                email: leadEmail,
                phone: leadPhone,
                dietaryOrAccessibility: b.specialRequests || "",
              },
            ];

      return {
        id: b.id,
        bookingRef: b.bookingRef || `TRV-${b.id.slice(-6).toUpperCase()}`,
        status: b.status,
        paymentStatus: b.paymentStatus || "UNPAID",
        totalPrice: Number(b.totalPrice || 0),
        amountPaid: Number(b.amountPaid || 0),
        balanceDue:
          b.balanceDue !== null && b.balanceDue !== undefined
            ? Number(b.balanceDue)
            : Math.max(0, Number(b.totalPrice || 0) - Number(b.amountPaid || 0)),
        adultsCount: b.adultsCount ?? 1,
        childrenCount: b.childrenCount ?? 0,
        leadName,
        leadEmail,
        leadPhone,
        specialRequests: b.specialRequests || "",
        travelers,
      };
    });

    return formatResponse(true, {
      departure: {
        id: departure.id,
        packageName: departure.tourPackage?.name || "Tour Package",
        duration: departure.tourPackage?.duration || "",
        departureLocation: departure.tourPackage?.departureLocation || "",
        returnLocation: departure.tourPackage?.returnLocation || "",
        currency: departure.tourPackage?.currency || "KES",
        departureDate: departure.departureDate.toISOString(),
        returnDate: departure.returnDate ? departure.returnDate.toISOString() : null,
        totalCapacity: departure.totalCapacity,
        bookedSeats: departure.bookedSeats,
        remainingSeats: Math.max(0, departure.totalCapacity - departure.bookedSeats),
        status: departure.status,
        guideName: departure.guideName || null,
        notes: departure.notes || null,
      },
      bookings,
    });
  } catch (error) {
    console.error(`Error fetching manifest for departure ${departureId}:`, error);
    return formatResponse(false, null, "Failed to load departure manifest", 500);
  }
}

export const GET = withApiHandler(handleGET, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { departureId: "tourDeparture" },
});
