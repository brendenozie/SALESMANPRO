import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { calculateDeliveryQuote, estimateDistanceKm } from "@/lib/logistics-pricing";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
function createTrackingNumber(): string {
  const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `TRK-${Date.now().toString().slice(-4)}${randomPart}`;
}

function createOrderNumber(): string {
  const randomPart = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `ORD-LOG-${Date.now().toString().slice(-4)}${randomPart}`;
}

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    const {
      companySlug,
      companyId: inputCompanyId,
      customer = {},
      pickup = {},
      dropoff = {},
      packageInfo = {},
      movingDetails = null,
      serviceType = "STANDARD",
      paymentMethod = "CASH_ON_DELIVERY",
      idempotencyKey,
    } = body;

    // 1. Resolve Company
    let targetCompanyId = inputCompanyId;
    let companyCurrency = "KES";
    let companySlugResolved = companySlug;

    if (!targetCompanyId && companySlug) {
      const company = await prisma.company.findFirst({
        where: {
          OR: [{ slug: companySlug }, { domain: companySlug }],
        },
        select: { id: true, currency: true, slug: true },
      });
      if (company) {
        targetCompanyId = company.id;
        companyCurrency = company.currency || "KES";
        companySlugResolved = company.slug;
      }
    }

    if (!targetCompanyId) {
      return NextResponse.json(
        { error: "Valid company slug or companyId is required" },
        { status: 400 }
      );
    }

    // 2. Validate Addresses
    const pickupAddress = pickup.address?.trim();
    const dropoffAddress = dropoff.address?.trim();

    if (!pickupAddress || !dropoffAddress) {
      return NextResponse.json(
        { error: "Both pickup address and delivery destination address are required" },
        { status: 400 }
      );
    }

    // 3. Server-side quote calculation (Guarantees pricing integrity)
    const weightKg = Number(packageInfo.weightKg) || 1;
    const isFragile = Boolean(packageInfo.isFragile);
    const requiresColdChain = Boolean(packageInfo.requiresColdChain);
    const declaredValue = packageInfo.declaredValue ? Number(packageInfo.declaredValue) : 0;
    const isMoving = serviceType === "RESIDENTIAL_MOVING" || serviceType === "OFFICE_RELOCATION";

    const quote = calculateDeliveryQuote({
      pickupAddress,
      deliveryAddress: dropoffAddress,
      pickupCoords: pickup.coords,
      dropoffCoords: dropoff.coords,
      weightKg,
      packageType: packageInfo.packageType,
      serviceType,
      isFragile,
      requiresColdChain,
      packageValue: declaredValue,
      isInsured: Boolean(packageInfo.isInsured) || declaredValue > 0,
      currency: companyCurrency,
      movingDetails: isMoving ? movingDetails : undefined,
    });

    // 4. Resolve or create Consumer
    const customerEmail = customer.email || session?.user?.email || null;
    const customerPhone = customer.phone || pickup.contactPhone || null;
    const customerName = customer.name || session?.user?.name || "Guest Customer";
    const loggedInUserId = session?.user?.id || null;

    // Duplicate booking guard (within 30 seconds for same tenant, addresses & contact)
    if (idempotencyKey || customerPhone || customerEmail) {
      const thirtySecondsAgo = new Date(Date.now() - 30_000);
      const duplicate = await prisma.delivery.findFirst({
        where: {
          companyId: targetCompanyId,
          pickupAddress,
          deliveryAddress: dropoffAddress,
          createdAt: { gte: thirtySecondsAgo },
          ...(customerPhone ? { customerContact: customerPhone } : {}),
        },
        select: { id: true, trackingNumber: true, totalAmount: true },
      });
      if (duplicate) {
        return NextResponse.json({
          success: true,
          duplicate: true,
          message: "Booking already received",
          trackingNumber: duplicate.trackingNumber,
          deliveryId: duplicate.id,
          quote,
          currency: companyCurrency,
          companySlug: companySlugResolved,
        });
      }
    }

    let consumerId: string | null = null;
    if (customerEmail || customerPhone || loggedInUserId) {
      const existingConsumer = await prisma.consumer.findFirst({
        where: {
          companyId: targetCompanyId,
          OR: [
            ...(loggedInUserId ? [{ userId: loggedInUserId }] : []),
            ...(customerEmail ? [{ email: customerEmail }] : []),
            ...(customerPhone ? [{ phone: customerPhone }] : []),
          ],
        },
      });

      if (existingConsumer) {
        consumerId = existingConsumer.id;
      } else {
        const newConsumer = await prisma.consumer.create({
          data: {
            companyId: targetCompanyId,
            userId: loggedInUserId,
            name: customerName,
            email: customerEmail,
            phone: customerPhone,
            address: dropoffAddress,
          },
        });
        consumerId = newConsumer.id;
      }
    }

    const trackingNumber = createTrackingNumber();
    const orderNumber = createOrderNumber();
    const isCOD = paymentMethod === "CASH_ON_DELIVERY";
    const movingSummary = isMoving && movingDetails
      ? `Moving (${movingDetails.propertyType || "RESIDENTIAL"}, ${movingDetails.roomsCount || 2} rooms, crew: ${movingDetails.crewSize || 2}, items: ${Array.isArray(movingDetails.inventory) ? movingDetails.inventory.length : 0})`
      : null;

    // 5. Database transaction: Create CustomerOrder + Delivery + Invoice + Initial Tracking Event
    const result = await prisma.$transaction(async (tx) => {
      // Create CustomerOrder
      const order = await tx.customerOrder.create({
        data: {
          Company: { connect: { id: targetCompanyId } },
          consumerId,
          name: customerName,
          email: customerEmail || "guest@delivery.com",
          phone: customerPhone || "N/A",
          shippingAddress: { address: dropoffAddress },
          orderSource: "WEBSITE",
          status: isCOD ? "PROCESSING" : "PENDING",
          paymentOption: paymentMethod,
          totalPrice: quote.total,
          totalFinalPrice: quote.total,
          delivery: true,
          trackingNumber,
          deliveryStatus: isCOD ? "CONFIRMED" : "PENDING_PAYMENT",
          notes: `${movingSummary ? movingSummary : `Delivery booking: ${serviceType}`} from ${pickupAddress} to ${dropoffAddress}. Notes: ${dropoff.notes || "None"}`,
        },
      });

      // Create Delivery
      const delivery = await tx.delivery.create({
        data: {
          companyId: targetCompanyId,
          trackingNumber,
          status: (isCOD ? "CONFIRMED" : "PENDING_PAYMENT") as any,
          consumerId,
          customerName,
          customerContact: customerPhone,
          customerEmail,
          pickupAddress,
          deliveryAddress: dropoffAddress,
          latlngPickup: pickup.coords ? `${pickup.coords.lat},${pickup.coords.lng}` : null,
          latlngDelivery: dropoff.coords ? `${dropoff.coords.lat},${dropoff.coords.lng}` : null,
          deliveryInstructions: dropoff.notes || pickup.notes || null,
          packageDescription: movingSummary || packageInfo.description || "Package Delivery",
          packageValue: declaredValue,
          packageInsurance: quote.insuranceFee,
          packageType: isMoving ? "moving" : packageInfo.packageType || "parcel",
          packageDimensions: packageInfo.dimensionsCm || null,
          packageQuantity: Number(packageInfo.quantity) || 1,
          packageWeightKg: weightKg,
          weightKg,
          deliveryFee: quote.total,
          totalAmount: quote.total,
          totalDistanceKm: quote.estimatedDistanceKm,
          estimatedTravelTime: quote.estimatedTimeMins,
          scheduledFor: dropoff.scheduledAt ? new Date(dropoff.scheduledAt) : new Date(),
          notes: isMoving && movingDetails
            ? JSON.stringify({ serviceType, movingDetails, notes: packageInfo.notes || "" })
            : packageInfo.notes || null,
          CustomerOrders: {
            connect: [{ id: order.id }],
          },
        },
      });

      // Create linked Invoice for financial reconciliation
      const invoice = await tx.invoice.create({
        data: {
          companyId: targetCompanyId,
          orderId: order.id,
          consumerId,
          invoiceNumber: `INV-${trackingNumber}`,
          customerName,
          customerEmail,
          amount: quote.total,
          taxAmount: quote.tax,
          status: "PENDING",
          dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          notes: `${isMoving ? "Moving" : "Last Mile"} - ${trackingNumber}`,
        },
      });

      // Initial tracking audit entry
      await tx.deliveryTracking.create({
        data: {
          deliveryId: delivery.id,
          lat: pickup.coords?.lat || 0,
          lng: pickup.coords?.lng || 0,
          status: isCOD ? "CONFIRMED" : "REQUESTED",
          locationName: pickupAddress,
          note: isCOD
            ? "Order placed and confirmed. Awaiting driver assignment."
            : "Booking request received. Awaiting payment confirmation.",
        },
      });

      return { order, delivery, invoice };
    });

    return NextResponse.json({
      success: true,
      message: "Delivery booked successfully",
      trackingNumber,
      orderNumber: result.order.id,
      deliveryId: result.delivery.id,
      orderId: result.order.id,
      invoiceNumber: result.invoice.invoiceNumber,
      quote,
      currency: companyCurrency,
      companySlug: companySlugResolved,
      paymentStatus: isCOD ? "PAY_ON_DELIVERY" : "PENDING_PAYMENT",
      checkoutUrl: isCOD
        ? `/site/${companySlugResolved}/logistics/trackorder?tracking=${trackingNumber}`
        : `/site/${companySlugResolved}/logistics/checkout?tracking=${trackingNumber}`,
    });
  } catch (error: any) {
    console.error("Error booking delivery:", error);
    return NextResponse.json(
      { error: "Failed to process delivery booking" },
      { status: 500 }
    );
  }
}
