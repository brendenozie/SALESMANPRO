import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// GET /api/admin/store-delivery-config: Get current company's delivery settings
    export const GET = withApiHandler(
      async (_req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;

          let config = await prisma.storeDeliveryConfig.findUnique({
            where: { companyId },
          });

          if (!config) {
            // Create sensible defaults
            config = await prisma.storeDeliveryConfig.create({
              data: {
                companyId,
                onDemandDeliveryEnabled: true,
                autoDispatchEnabled: false,
                biddingAllowed: true,
                defaultOfferedFee: 250.0,
                minRiderFee: 100.0,
                maxRiderFee: 3000.0,
                maxDeliveryRadiusKm: 25.0,
                allowedVehicleTypes: ["MOTORBIKE", "BICYCLE", "CAR", "VAN"],
                preferredDispatchMode: "SEQUENTIAL",
                responseTimeoutSeconds: 60,
              },
            });
          }

          return json({ success: true, config });
    } catch (error: any) {
    console.error("[STORE_DELIVERY_CONFIG_GET_ERROR]", error);
    return json({ success: false, message: "Failed to load delivery configuration" }, 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage"] }
);

// POST /api/admin/store-delivery-config: Update delivery settings
    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
          const {
            onDemandDeliveryEnabled,
            autoDispatchEnabled,
            biddingAllowed,
            defaultOfferedFee,
            minRiderFee,
            maxRiderFee,
            maxDeliveryRadiusKm,
            allowedVehicleTypes,
            preferredDispatchMode,
            responseTimeoutSeconds,
          } = body;

          // Numeric validation that treats 0 as a real value (old code ignored falsy zeros)
          const num = (v: unknown): number | undefined => {
            if (v === undefined || v === null || v === "") return undefined;
            const n = Number(v);
            return Number.isFinite(n) && n >= 0 ? n : NaN;
          };
          const fees = {
            defaultOfferedFee: num(defaultOfferedFee),
            minRiderFee: num(minRiderFee),
            maxRiderFee: num(maxRiderFee),
            maxDeliveryRadiusKm: num(maxDeliveryRadiusKm),
            responseTimeoutSeconds: num(responseTimeoutSeconds),
          };
          const invalidKey = Object.entries(fees).find(([, v]) => Number.isNaN(v))?.[0];
          if (invalidKey) {
            return json({ success: false, message: `${invalidKey} must be a non-negative number` }, 400);
          }

          const existingConfig = await prisma.storeDeliveryConfig.findUnique({ where: { companyId } });
          const effMin = fees.minRiderFee ?? existingConfig?.minRiderFee ?? 100;
          const effMax = fees.maxRiderFee ?? existingConfig?.maxRiderFee ?? 3000;
          const effDefault = fees.defaultOfferedFee ?? existingConfig?.defaultOfferedFee ?? 250;
          if (effMin > effMax) {
            return json({ success: false, message: "minRiderFee cannot exceed maxRiderFee" }, 400);
          }
          if (effDefault < effMin || effDefault > effMax) {
            return json(
              { success: false, message: "defaultOfferedFee must be between minRiderFee and maxRiderFee" },
              400
            );
          }

          const updated = await prisma.storeDeliveryConfig.upsert({
            where: { companyId },
            create: {
              companyId,
              onDemandDeliveryEnabled: onDemandDeliveryEnabled ?? true,
              autoDispatchEnabled: autoDispatchEnabled ?? false,
              biddingAllowed: biddingAllowed ?? true,
              defaultOfferedFee: fees.defaultOfferedFee ?? 250.0,
              minRiderFee: fees.minRiderFee ?? 100.0,
              maxRiderFee: fees.maxRiderFee ?? 3000.0,
              maxDeliveryRadiusKm: fees.maxDeliveryRadiusKm ?? 25.0,
              allowedVehicleTypes: Array.isArray(allowedVehicleTypes) ? allowedVehicleTypes : ["MOTORBIKE", "BICYCLE", "CAR", "VAN"],
              preferredDispatchMode: preferredDispatchMode || "SEQUENTIAL",
              responseTimeoutSeconds: fees.responseTimeoutSeconds ?? 60,
            },
            update: {
              onDemandDeliveryEnabled: typeof onDemandDeliveryEnabled === "boolean" ? onDemandDeliveryEnabled : undefined,
              autoDispatchEnabled: typeof autoDispatchEnabled === "boolean" ? autoDispatchEnabled : undefined,
              biddingAllowed: typeof biddingAllowed === "boolean" ? biddingAllowed : undefined,
              defaultOfferedFee: fees.defaultOfferedFee,
              minRiderFee: fees.minRiderFee,
              maxRiderFee: fees.maxRiderFee,
              maxDeliveryRadiusKm: fees.maxDeliveryRadiusKm,
              allowedVehicleTypes: Array.isArray(allowedVehicleTypes) ? allowedVehicleTypes : undefined,
              preferredDispatchMode: preferredDispatchMode || undefined,
              responseTimeoutSeconds: fees.responseTimeoutSeconds,
            },
          });

          return json({
            success: true,
            message: "Delivery settings updated successfully.",
            config: updated,
          });
    } catch (error: any) {
    console.error("[STORE_DELIVERY_CONFIG_POST_ERROR]", error);
    return json({ success: false, message: "Failed to save delivery configuration" }, 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage", "settings.store"] }
);
