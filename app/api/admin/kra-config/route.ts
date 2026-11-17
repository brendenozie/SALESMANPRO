import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";
import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { encryptKRA } from "@/lib/crypto/aes";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const kraPostSchema = z.object({
  etimsEnabled: z.boolean().optional(),
  environment: z.string().trim().optional(),
  kraPin: z.string().trim().min(1, "KRA PIN is required"),
  branchId: z.string().trim().min(1, "Branch ID is required"),
  deviceId: z.string().trim().min(1, "Device ID is required"),
  managerKey: z.string().optional().nullable(),
});

const kraPatchSchema = z.object({
  etimsEnabled: z.boolean().optional(),
  environment: z.string().trim().optional(),
});

/**
 * GET: Fetch the eTIMS configuration for a specific company
 * Route: /api/admin/kra-config
 */
  export const GET = withApiHandler(
    async (_req: NextRequest, context) => {
      const companyId = context.companyId!;
      const cacheKey = `admin:kra:${companyId}`;

      // 1. Attempt Cache Retrieval
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) {
          const response = formatResponse(true, cached, "Fetched eTIMS config (Cached)", 200);
          response.headers.set("Cache-Control", "private, s-maxage=60, stale-while-revalidate=120");
          return response;
        }
      } catch (e) { }

      // 2. Database Lookup
      try {
        const config = await prisma.kraConfiguration.findUnique({
          where: { companyId },
          select: {
            id: true,
            companyId: true,
            etimsEnabled: true,
            environment: true,
            kraPin: true,
            branchId: true,
            deviceId: true,
            cmcKey: true,
          },
        });

            const payload = { config: config || null };

            try {
              await cacheSet(cacheKey, payload, 300);
            } catch (e) { }

            const response = formatResponse(true, payload, "Fetched eTIMS config parameters successfully", 200);
            response.headers.set("Cache-Control", "private, s-maxage=60, stale-while-revalidate=120");
            return response;
          } catch (error) {
            return formatResponse(false, null, "Failed to fetch fiscal execution profile data", 500);
          }
      },
      { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

/**
 * POST: Initialize or completely upsert a company's eTIMS config profile
 */
    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed = await parseJsonBody(req, kraPostSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const { etimsEnabled, environment, kraPin, branchId, deviceId, managerKey } = parsed.data;
          const formattedPin = kraPin.toUpperCase().trim();
          const encryptedManagerKey = managerKey ? encryptKRA(managerKey) : null;

          const updatedConfig = await prisma.kraConfiguration.upsert({
            where: { companyId },
            update: {
              etimsEnabled: Boolean(etimsEnabled),
              environment: environment || "sandbox",
              kraPin: formattedPin,
              branchId: branchId.trim(),
              deviceId: deviceId.trim(),
              ...(managerKey ? { managerKey: encryptedManagerKey } : {}),
            },
            create: {
              companyId,
              etimsEnabled: Boolean(etimsEnabled),
              environment: environment || "sandbox",
              kraPin: formattedPin,
              branchId: branchId.trim(),
              deviceId: deviceId.trim(),
              managerKey: encryptedManagerKey,
            },
          });

          try {
            await cacheDel(`admin:kra:${companyId}`);
          } catch (e) { }

          return formatResponse(true, { config: updatedConfig }, "eTIMS profile saved securely", 201);
        } catch (error) {
          return formatResponse(false, null, "Failed to persist structural tax registry profile", 500);
        }
      },
      { requireAuth: true, requireTenant: true, requireRateLimit: true }
    );

/**
 * PATCH: Safely mutate fine-grained parameters without overriding execution access credentials
 */
    export const PATCH = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed = await parseJsonBody(req, kraPatchSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const { etimsEnabled, environment } = parsed.data;

          const updatedConfig = await prisma.kraConfiguration.update({
            where: { companyId },
            data: {
              ...(etimsEnabled !== undefined ? { etimsEnabled: Boolean(etimsEnabled) } : {}),
              ...(environment ? { environment } : {}),
            },
          });

          try {
            await cacheDel(`admin:kra:${companyId}`);
          } catch (e) { }

      return formatResponse(true, { config: updatedConfig }, "Fiscal settings patch applied cleanly", 200);
  } catch (error) {
    return formatResponse(false, null, "Selective profile state mutation failed", 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);

/**
 * DELETE: Wipe configuration details safely down to initial baseline registry conditions
 */
    export const DELETE = withApiHandler(
      async (_req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;

          const terminatedConfig = await prisma.kraConfiguration.delete({
            where: { companyId },
          });

          try {
            await cacheDel(`admin:kra:${companyId}`);
          } catch (e) { }

      return formatResponse(true, terminatedConfig, "Fiscal data mapping parameters purged successfully", 200);
  } catch (error) {
    return formatResponse(false, null, "Taxation profiling clear lifecycle process failed", 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);
