import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { getDistance } from "@/lib/geo-utils.ts";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const geofenceSchema = z.object({
  userId: objectIdSchema,
  userLat: z.number(),
  userLng: z.number(),
});

export const POST = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Company ID is required.", 400);
    }

    const parsed = await parseJsonBody(req, geofenceSchema);
    if (!parsed.success) {
      return parsed.response;
    }

    const { userId, userLat, userLng } = parsed.data;

    try {
      const targetUser = await prisma.user.findFirst({
        where: { id: userId, companyId },
        select: { id: true },
      });

      if (!targetUser) {
        return formatResponse(false, null, "User not found in company.", 404);
      }

      // OPTIMIZATION: Use findUnique with specific selects to minimize I/O.
      // We fetch this first to prevent unnecessary upserts if they are out of range.
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { lat: true, lng: true, radius: true },
      });

      if (!company?.lat || !company?.lng) {
        return formatResponse(false, null, "Company geofence not configured.", 400);
      }

      // 2. Geofence Calculation
      const distance = getDistance(userLat, userLng, company.lat, company.lng);

      if (distance > company.radius) {
        return formatResponse(false, { distance, radius: company.radius }, "Out of range.", 403);
      }

      // OPTIMIZATION: Date Normalization
      // Prisma's unique constraints on 'date' types usually expect the date at midnight.
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const attendance = await prisma.staffAttendanceRecord.upsert({
        where: {
          userId_date: {
            userId,
            date: today, // Normalized date
          },
        },
        update: {
          checkInTime: new Date(),
        },
        create: {
          userId,
          companyId,
          date: today,
          checkInTime: new Date(),
          method: "GEO_FENCE",
        },
        select: { id: true, checkInTime: true, status: true },
      });

      try {
        await cacheDel(`tenant:${companyId}:geofence:*`);
        await cacheDel(`admin:geofence:*`);
      } catch { }

      return formatResponse(true, attendance, "Clock-in successful.", 200);
    } catch (error) {
      console.error("[ATTENDANCE_GEOFENCE_ERROR]", error);
      return formatResponse(false, null, "Database sync error.", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
