import { NextResponse } from "next/server";
import { z } from "zod";
import { cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

  const availabilitySchema = z.object({
    startTime: z.string().min(1, "startTime is required"),
    endTime: z.string().min(1, "endTime is required"),
    driverId: objectIdSchema.optional().nullable(),
    vehicleId: objectIdSchema.optional().nullable(),
  });

export const POST = withApiHandler(
        async (req, context) => {
          try {
            const companyId = context.companyId;
            if (!companyId) {
              return NextResponse.json({ error: "Company ID is required" }, { status: 400 });
            }

            const parsed = await parseJsonBody(req, availabilitySchema);
            if ("error" in parsed) {
              return parsed.error;
            }

            const { startTime, endTime, driverId, vehicleId } = parsed.data;
            if (!driverId && !vehicleId) {
              return NextResponse.json(
                { error: "driverId or vehicleId is required" },
                { status: 400 }
              );
            }

            const conflict = await prisma.transportShift.findFirst({
              where: {
                companyId,
                OR: [...(driverId ? [{ driverId }] : []), ...(vehicleId ? [{ vehicleId }] : [])],
                startTime: { lt: new Date(endTime) },
                endTime: { gt: new Date(startTime) },
                status: { not: "COMPLETED" },
              },
            });

            try {
              await cacheSet(
                `admin:shifts:availability:${companyId}:${driverId || vehicleId}`,
                !conflict,
                60
              );
            } catch { }

            return NextResponse.json({ available: !conflict });
          } catch (error) {
            console.error("[TRANSPORT_SHIFT_AVAILABILITY_ERROR]", error);
            return NextResponse.json({ error: "Failed to check availability" }, { status: 500 });
          }
  },
    { requireAuth: true, requireTenant: true, requireRateLimit: true }
  );
