import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { DispatchEngine } from "@/lib/dispatch/dispatchEngine";
import { enqueueDispatchJob } from "@/lib/dispatch/dispatchQueue";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

const createDeliveryRequestSchema = z.object({
  orderId: objectIdSchema.optional().nullable(),
  pickupAddress: z.string().trim().min(1, "Pickup and dropoff addresses are required."),
  pickupLat: z.number().optional(),
  pickupLng: z.number().optional(),
  pickupContactName: z.string().trim().optional(),
  pickupContactPhone: z.string().trim().optional(),
  pickupInstructions: z.string().trim().optional(),
  dropoffAddress: z.string().trim().min(1, "Pickup and dropoff addresses are required."),
  dropoffLat: z.number().optional(),
  dropoffLng: z.number().optional(),
  dropoffContactName: z.string().trim().optional(),
  dropoffContactPhone: z.string().trim().optional(),
  dropoffInstructions: z.string().trim().optional(),
  packageDescription: z.string().trim().optional(),
  packageWeightKg: z.union([z.number(), z.string()]).optional(),
  packageDimensions: z.string().trim().optional(),
  vehicleTypeRequired: z.string().trim().optional(),
  deliveryPriority: z.string().trim().optional(),
  offeredRiderFee: z.union([z.number(), z.string()]),
  customerDeliveryCharge: z.union([z.number(), z.string()]).optional(),
  paymentType: z.string().trim().optional(),
  biddingEnabled: z.boolean().optional(),
  minBidFee: z.union([z.number(), z.string()]).optional(),
  maxBidFee: z.union([z.number(), z.string()]).optional(),
  dispatchRadiusKm: z.union([z.number(), z.string()]).optional(),
  idempotencyKey: z.string().trim().optional(),
});

// GET /api/admin/delivery-requests: List delivery requests for a store
export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "Company ID is required" }, 400);
      }

      const { searchParams } = new URL(req.url);
      const statusFilter = searchParams.get("status");

      const requests = await prisma.deliveryRequest.findMany({
        where: {
          companyId,
          ...(statusFilter ? { status: statusFilter as any } : {}),
        },
        include: {
          bids: {
            include: {
              riderProfile: {
                select: { fullName: true, phone: true, rating: true, profilePhoto: true, riderType: true },
              },
            },
            orderBy: { proposedFee: "asc" },
          },
          assignment: {
            include: {
              riderProfile: {
                select: {
                  fullName: true,
                  phone: true,
                  profilePhoto: true,
                  rating: true,
                  currentLat: true,
                  currentLng: true,
                  locationUpdatedAt: true,
                },
              },
            },
          },
          order: {
            select: { id: true, totalPrice: true, totalFinalPrice: true, name: true, phone: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      });

      return json({ success: true, count: requests.length, requests, data: requests });
    } catch (error) {
      console.error("[ADMIN_DELIVERY_REQUESTS_GET_ERROR]", error);
      return json({ success: false, message: "Failed to load delivery requests" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage"], companyRecords: { orderId: "customerOrder" } }
);

// POST /api/admin/delivery-requests: Create an on-demand external rider delivery request
export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "Company ID is required." }, 400);
      }

      const parsed = await parseJsonBody(req, createDeliveryRequestSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const {
        orderId,
        pickupAddress,
        pickupLat,
        pickupLng,
        pickupContactName,
        pickupContactPhone,
        pickupInstructions,
        dropoffAddress,
        dropoffLat,
        dropoffLng,
        dropoffContactName,
        dropoffContactPhone,
        dropoffInstructions,
        packageDescription,
        packageWeightKg,
        packageDimensions,
        vehicleTypeRequired = "ANY",
        deliveryPriority = "STANDARD",
        offeredRiderFee,
        customerDeliveryCharge = 0,
        paymentType = "GHUBA_ESCROW",
        biddingEnabled = true,
        minBidFee,
        maxBidFee,
        dispatchRadiusKm = 5.0,
        idempotencyKey,
      } = parsed.data;

      if (!offeredRiderFee || Number(offeredRiderFee) <= 0) {
        return json({ success: false, message: "Valid positive offered rider fee is required." }, 400);
      }

      // Default GPS coordinates if geocoding wasn't provided by client (e.g. Nairobi center coords)
      const finalPickupLat = typeof pickupLat === "number" ? pickupLat : -1.286389;
      const finalPickupLng = typeof pickupLng === "number" ? pickupLng : 36.817223;
      const finalDropoffLat = typeof dropoffLat === "number" ? dropoffLat : -1.292066;
      const finalDropoffLng = typeof dropoffLng === "number" ? dropoffLng : 36.821946;

      // Create delivery request in DB
      const { request, isDuplicate } = await DispatchEngine.createDeliveryRequest({
        companyId,
        orderId: orderId || undefined,
        pickupAddress,
        pickupLat: finalPickupLat,
        pickupLng: finalPickupLng,
        pickupContactName: pickupContactName || "Store Dispatcher",
        pickupContactPhone: pickupContactPhone || "",
        pickupInstructions,
        dropoffAddress,
        dropoffLat: finalDropoffLat,
        dropoffLng: finalDropoffLng,
        dropoffContactName: dropoffContactName || "Customer",
        dropoffContactPhone: dropoffContactPhone || "",
        dropoffInstructions,
        packageDescription,
        packageWeightKg: packageWeightKg ? Number(packageWeightKg) : undefined,
        packageDimensions,
        vehicleTypeRequired,
        deliveryPriority,
        customerDeliveryCharge: Number(customerDeliveryCharge),
        offeredRiderFee: Number(offeredRiderFee),
        paymentType: paymentType as any,
        biddingEnabled,
        minBidFee: minBidFee ? Number(minBidFee) : undefined,
        maxBidFee: maxBidFee ? Number(maxBidFee) : undefined,
        dispatchRadiusKm: Number(dispatchRadiusKm),
        idempotencyKey,
      });

      // Enqueue background dispatch expansion job
      if (!isDuplicate) {
        await enqueueDispatchJob(request.id, 90 * 1000); // Check expiry and expand after 90s
      }

      return json({
        success: true,
        message: isDuplicate
          ? "Existing delivery request retrieved."
          : "External rider request created. Searching for nearby riders...",
        request,
      });
    } catch (error) {
      console.error("[ADMIN_DELIVERY_REQUEST_CREATE_ERROR]", error);
      return json({ success: false, message: "Failed to create delivery request" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage"], companyRecords: { orderId: "customerOrder" } }
);
