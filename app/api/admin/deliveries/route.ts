// ==========================================================
// FILE: /app/api/admin/deliveries/route.ts
// NEXT.JS APP ROUTER API
// ENTERPRISE DELIVERY API — SalesmanPro Logistics OS
// ==========================================================

import { randomInt } from "crypto";
import { mayBypassHandoverPin, visibleDeliveries, withoutPin } from "@/lib/logistics/staffAccess";
import { isShipment, notifyShipmentDriver, queueShipmentUpdate, sendSoon } from "@/lib/logistics/shipmentNotifier";
import { isRealProof, PIN_PENDING } from "@/lib/logistics/shipmentView";
import { NextResponse } from "next/server";
import type { DeliveryStatus } from "@prisma/client";
import { AWAITING_ASSIGNMENT, AWAITING_PICKUP, CANCELLED, DELIVERED, FAILED, IN_TRANSIT } from "@/lib/logistics/deliveryStatusGroups";
import { retryOnConflict } from "@/lib/retryOnConflict";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { calculateDeliveryQuote, type LogisticsServiceType, type PricingParams } from "@/lib/logistics-pricing";
import { sendCustomerDispatchNotification } from "@/lib/notifications/deliveryDispatchNotifier";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { assertTenantAssignees, invalidateLogisticsDashboardCache } from "@/lib/logistics/tenantGuards";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

function createTrackingNumber() {
  return `VH-${Date.now().toString().slice(-6)}-${Math.random()
    .toString(36)
    .substring(2, 6)
    .toUpperCase()}`;
}

const STATUSES_IN: Record<string, DeliveryStatus[]> = {
  awaiting_assignment: AWAITING_ASSIGNMENT, awaiting_pickup: AWAITING_PICKUP, in_transit: IN_TRANSIT, delivered: DELIVERED, failed: FAILED, cancelled: CANCELLED,
};

function parseNumber(v: any, fallback = 0) {
  const n = Number(v);
  return isNaN(n) ? fallback : n;
}

const createDeliverySchema = z.object({
  orderIds: z.array(objectIdSchema).optional().default([]),
  riderId: objectIdSchema.optional().nullable(),
  vehicleId: objectIdSchema.optional().nullable(),
  routeId: objectIdSchema.optional().nullable(),
  driverProfileId: objectIdSchema.optional().nullable(),
  consumerId: objectIdSchema.optional().nullable(),
  pickupAddress: z.string().trim().min(1, "Pickup and delivery addresses are required"),
  deliveryAddress: z.string().trim().min(1, "Pickup and delivery addresses are required"),
  customerName: z.string().trim().optional().nullable(),
  customerContact: z.string().trim().optional().nullable(),
  customerEmail: z.string().trim().optional().nullable(),
  packageDescription: z.string().trim().optional().nullable(),
  packageValue: z.union([z.number(), z.string()]).optional().nullable(),
  packageType: z.string().trim().optional().nullable(),
  packageWeightKg: z.union([z.number(), z.string()]).optional().nullable(),
  serviceType: z.string().trim().optional().nullable(),
  deliveryFee: z.union([z.number(), z.string()]).optional().nullable(),
  weightKg: z.union([z.number(), z.string()]).optional().nullable(),
  scheduledFor: z.string().optional().nullable(),
  trackingNumber: z.string().trim().optional().nullable(),
  deliveryInstructions: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

// ==========================================================
// GET /api/admin/deliveries
// ==========================================================
export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "companyId required" }, 400);
      }

      const { searchParams } = new URL(req.url);
      const status = searchParams.get("status");
      const search = searchParams.get("search");
      const bucket = STATUSES_IN[searchParams.get("bucket") || ""];
      const riderId = searchParams.get("riderId");
      const vehicleId = searchParams.get("vehicleId");

      const where: any = { companyId, AND: [visibleDeliveries(context)] };

      if (status && status !== "ALL") {
        where.status = status;
      }

      if (bucket) where.status = { in: bucket };

      if (riderId) where.riderId = riderId;
      if (vehicleId) where.vehicleId = vehicleId;

      if (search) {
        where.OR = [
          { trackingNumber: { contains: search, mode: "insensitive" } },
          { customerName: { contains: search, mode: "insensitive" } },
          { customerContact: { contains: search, mode: "insensitive" } },
          { riderName: { contains: search, mode: "insensitive" } },
          { pickupAddress: { contains: search, mode: "insensitive" } },
          { deliveryAddress: { contains: search, mode: "insensitive" } },
        ];
      }

      const deliveries = await prisma.delivery.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 200,
        include: {
          rider: { select: { id: true, name: true, email: true, phone: true } },
          vehicle: { select: { id: true, registration: true, make: true, model: true, type: true, status: true } },
          route: { select: { id: true, name: true, startPoint: true, endPoint: true } },
          CustomerOrders: {
            select: {
              id: true,
              name: true,
              phone: true,
              totalFinalPrice: true,
              status: true,
              deliveryStatus: true,
              items: {
                select: {
                  id: true,
                  price: true,
                  quantity: true,
                  marketplaceListing: { select: { name: true } },
                },
              },
            },
          },
          stops: { orderBy: { sequence: "asc" } },
          tracking: { orderBy: { recordedAt: "desc" }, take: 5 },
          proofs: { take: 5, orderBy: { createdAt: "desc" } },
        } as any,
      });

      const mapped = deliveries.map((row: any) => {
        const item: any = withoutPin(context, row);
        const otpRecord = item.proofs?.find((p: any) => p.otpCode);
        const verifiedProof = item.proofs?.find((p: any) => isRealProof(p));

        return {
          ...item,
          orderIds: item.CustomerOrders ? item.CustomerOrders.map((x: any) => x.id) : [],
          orderCount: item.CustomerOrders ? item.CustomerOrders.length : 0,
          proof: verifiedProof || null,
          handoverOtp: mayBypassHandoverPin(context) ? otpRecord?.otpCode || null : null,
          latestTracking: item.tracking?.[0] || null,
        };
      });

      return json({
        success: true,
        count: mapped.length,
        data: mapped,
      });
    } catch (error) {
      console.error("GET DELIVERIES ERROR:", error);
      return json({ success: false, message: "Failed to fetch deliveries" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage"], companyRecords: { orderIds: "customerOrder", vehicleId: "transportVehicle", routeId: "transportRoute", driverProfileId: "transportDriver", consumerId: "consumer", deliveryId: "delivery", orderId: "customerOrder" } }
);

// ==========================================================
// POST /api/admin/deliveries
// Supports BOTH order-linked dispatch and direct customer delivery creation
// ==========================================================
export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "companyId required" }, 400);
      }

      const parsed = await parseJsonBody(req, createDeliverySchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const {
        orderIds = [],
        riderId,
        vehicleId,
        routeId,
        driverProfileId,
        consumerId,
        pickupAddress,
        deliveryAddress,
        customerName,
        customerContact,
        customerEmail,
        packageDescription,
        packageValue,
        packageType,
        packageWeightKg,
        serviceType,
        deliveryFee,
        weightKg,
        scheduledFor,
        trackingNumber,
        deliveryInstructions,
        notes,
      } = parsed.data;

      // Auto-calculate server-side pricing if not explicitly provided
      const quote = calculateDeliveryQuote({
        pickupAddress,
        deliveryAddress,
        weightKg: parseNumber(weightKg || packageWeightKg || 1),
        packageType: (packageType || "medium") as PricingParams["packageType"],
        serviceType: (serviceType || "STANDARD") as LogisticsServiceType,
        packageValue: parseNumber(packageValue),
      });

      const calculatedFee =
        deliveryFee !== undefined && deliveryFee !== null
          ? parseNumber(deliveryFee)
          : quote.total;

      if (!Number.isFinite(calculatedFee) || calculatedFee < 0) {
        return json({ success: false, message: "deliveryFee must be a non-negative number" }, 400);
      }

      let scheduledDate = new Date();
      if (scheduledFor) {
        scheduledDate = new Date(scheduledFor);
        if (Number.isNaN(scheduledDate.getTime())) {
          return json({ success: false, message: "Invalid scheduledFor date" }, 400);
        }
      }

      // Tenant isolation for every attachable foreign key
      const guard = await assertTenantAssignees(companyId, {
        driverProfileId,
        vehicleId,
        routeId,
        consumerId,
      });
      if (!guard.ok) {
        return json({ success: false, message: guard.message }, guard.status);
      }

      // Resolve rider / driver name
      let resolvedRiderName: string | null = null;
      let resolvedRiderId = riderId || null;

      if (resolvedRiderId) {
        let riderUser = await prisma.user.findUnique({
          where: { id: resolvedRiderId },
          select: { id: true, name: true },
        });

        if (riderUser) {
          // A raw user id must belong to this tenant, or be a verified marketplace rider
          const tenantCheck = await assertTenantAssignees(companyId, { riderId: riderUser.id });
          if (!tenantCheck.ok) {
            const marketplaceRider = await prisma.riderProfile.findFirst({
              where: { userId: riderUser.id, verificationStatus: "APPROVED" as any },
              select: { id: true },
            });
            if (!marketplaceRider) {
              return json({ success: false, message: "Rider not found for this company" }, 404);
            }
          }
        }

        if (!riderUser) {
          const driverRecord = await prisma.transportDriver.findFirst({
            where: { id: resolvedRiderId, companyId },
            include: { user: { select: { id: true, name: true } } },
          });
          if (driverRecord) {
            riderUser = driverRecord.user;
            resolvedRiderId = driverRecord.user.id;
          }
        }

        if (!riderUser) {
          // Ghuba marketplace riders are platform-wide, but only verified riders may be attached
          const riderProfile = await prisma.riderProfile.findFirst({
            where: { id: resolvedRiderId, verificationStatus: "APPROVED" as any },
            include: { user: { select: { id: true, name: true } } },
          });
          if (riderProfile) {
            riderUser = riderProfile.user;
            resolvedRiderId = riderProfile.user.id;
          }
        }

        if (!riderUser) {
          return json({ success: false, message: "Rider not found for this company" }, 404);
        }

        resolvedRiderName = riderUser?.name || null;
      } else if (driverProfileId) {
        const driverRecord = await prisma.transportDriver.findFirst({
          where: { id: driverProfileId, companyId },
          include: { user: { select: { id: true, name: true } } },
        });
        if (driverRecord) {
          resolvedRiderId = driverRecord.user.id;
          resolvedRiderName = driverRecord.user.name;
        }
      }

      const generatedTracking = trackingNumber || createTrackingNumber();
      const initialStatus = resolvedRiderId ? "DRIVER_ASSIGNED" : "CONFIRMED";
      const generatedOtp = String(randomInt(1000, 10_000));

      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true, slug: true, category: true, variant: true, currency: true },
      });
      const shipment = isShipment({}, company);

      const validOrders =
        orderIds.length > 0
          ? await prisma.customerOrder.findMany({
              where: { id: { in: orderIds }, companyId },
              take: 200,
            })
          : [];
      const validOrderIds = validOrders.map((o) => o.id);

      // Create delivery record atomically
      const delivery = await retryOnConflict(() => prisma.$transaction(async (tx) => {
        const newDel = await tx.delivery.create({
          data: {
            companyId,
            trackingNumber: generatedTracking,
            status: initialStatus as any,
            riderId: resolvedRiderId,
            riderName: resolvedRiderName,
            vehicleId: vehicleId || null,
            routeId: routeId || null,
            driverProfileId: driverProfileId || null,
            consumerId: consumerId || null,
            customerName: customerName || "Customer",
            customerContact: customerContact || null,
            customerEmail: customerEmail || null,
            pickupAddress,
            deliveryAddress,
            deliveryInstructions: deliveryInstructions || null,
            packageDescription: packageDescription || "Package Delivery",
            packageValue: parseNumber(packageValue),
            packageType: packageType || "medium",
            packageWeightKg: parseNumber(packageWeightKg || weightKg || 1),
            weightKg: parseNumber(weightKg || packageWeightKg || 1),
            deliveryFee: calculatedFee,
            totalAmount: calculatedFee,
            notes: notes || null,
            scheduledFor: scheduledDate,
            totalDistanceKm: quote.distanceSource === "UNKNOWN" ? null : quote.estimatedDistanceKm,
            estimatedTravelTime: quote.distanceSource === "UNKNOWN" ? null : quote.estimatedTimeMins,
            ...(validOrderIds.length > 0
              ? {
                  CustomerOrders: {
                    connect: validOrderIds.map((id: string) => ({ id })),
                  },
                }
              : {}),
          },
        });

        await tx.deliveryTracking.create({
          data: {
            deliveryId: newDel.id,
            riderId: resolvedRiderId,
            lat: 0,
            lng: 0,
            status: initialStatus,
            locationName: pickupAddress,
            note: `Delivery created with tracking ${generatedTracking}`,
          },
        });

        await tx.deliveryProof.create({
          data: {
            deliveryId: newDel.id,
            type: "OTP",
            otpCode: generatedOtp,
            recipientName: customerName || "Customer",
            recipientPhone: customerContact || null,
            notes: PIN_PENDING,
          },
        });

        if (validOrderIds.length > 0) {
          await tx.customerOrder.updateMany({
            where: { id: { in: validOrderIds }, companyId },
            data: {
              // The order keeps its own tracking number: the customer already has it.
              deliveryId: newDel.id,
              deliveryStatus: resolvedRiderId ? "Assigned" : "Scheduled",
              delivery: true,
            },
          });

          let seq = 1;
          for (const ord of validOrders) {
            const shipping: any = ord.shippingAddress || {};
            await tx.deliveryStop.create({
              data: {
                deliveryId: newDel.id,
                orderId: ord.id,
                sequence: seq++,
                customerName: ord.name || customerName,
                phone: ord.phone || customerContact,
                address: shipping.display_name || ord.name || deliveryAddress,
                lat: shipping.lat ? Number(shipping.lat) : null,
                lng: shipping.lng ? Number(shipping.lng) : null,
                status: "PENDING",
              },
            });
          }
        }

        if (shipment && company) await tx.delivery.update({ where: { id: newDel.id }, data: queueShipmentUpdate(newDel, initialStatus, company) });
        return newDel;
      }, { maxWait: 10_000, timeout: 20_000 }));

      // Automatically notify customer via SMS/WhatsApp with live tracking link and handover PIN
      if (shipment) {
        sendSoon(delivery.id);
        void notifyShipmentDriver(delivery, company, { key: `assigned-${delivery.id}`, title: `New delivery: ${generatedTracking}`, message: `${pickupAddress} to ${deliveryAddress}` });
      } else try {
        sendCustomerDispatchNotification({
          deliveryId: delivery.id,
          trackingNumber: generatedTracking,
          handoverOtp: generatedOtp,
          customerPhone: customerContact || undefined,
          customerName: customerName || undefined,
          dropoffAddress: deliveryAddress,
          storeName: company?.name,
        }).catch((notifErr) => console.warn("[DELIVERY_CREATE_NOTIF_ASYNC_WARN]", notifErr?.message));
      } catch (e: any) {
        console.warn("[DELIVERY_CREATE_NOTIF_WARN]", e?.message);
      }

      await invalidateLogisticsDashboardCache(companyId);

      return json(
        {
          success: true,
          message: "Delivery created successfully",
          data: delivery,
        },
        201
      );
    } catch (error) {
      console.error("POST DELIVERY ERROR:", error);
      return json({ success: false, message: "Failed to create delivery" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage"], companyRecords: { orderIds: "customerOrder", vehicleId: "transportVehicle", routeId: "transportRoute", driverProfileId: "transportDriver", consumerId: "consumer", deliveryId: "delivery", orderId: "customerOrder" } }
);
