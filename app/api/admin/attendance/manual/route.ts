import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const manualAttendanceSchema = z.object({
  userId: objectIdSchema,
  time: z.string().trim().min(1, "Time is required"),
  type: z.enum(["IN", "OUT"]),
  date: z.string().trim().min(1, "Date is required"),
  note: z.string().trim().optional().nullable(),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, manualAttendanceSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { userId, time, type, date, note } = parsed.data;

      const targetUser = await prisma.user.findFirst({
        where: { id: userId, companyId },
        select: { id: true },
      });

      if (!targetUser) {
        return formatResponse(false, null, "User not found in company", 404);
      }

      // 2. Precise Date/Time Construction
      // Normalizing the reference date (midnight) and the specific timestamp
      const attendanceDate = new Date(date);
      attendanceDate.setHours(0, 0, 0, 0);

      const combinedDateTime = new Date(`${date}T${time}:00`);
      if (Number.isNaN(attendanceDate.getTime()) || Number.isNaN(combinedDateTime.getTime())) {
        return formatResponse(false, null, "Invalid date or time format", 400);
      }

      // 3. Dynamic Payload Assignment
      const fieldToUpdate = type === "IN" ? "checkInTime" : "checkOutTime";

      // OPTIMIZATION: Single DB hit using Upsert
      const attendance = await prisma.staffAttendanceRecord.upsert({
        where: {
          userId_date: {
            userId,
            date: attendanceDate,
          },
        },
        update: {
          [fieldToUpdate]: combinedDateTime,
          isManual: true,
          adminNote: note,
          method: "MANUAL_OVERRIDE",
        },
        create: {
          userId,
          companyId,
          date: attendanceDate,
          [fieldToUpdate]: combinedDateTime,
          isManual: true,
          adminNote: note,
          method: "MANUAL_OVERRIDE",
          status: "PRESENT",
        },
        select: { id: true, checkInTime: true, checkOutTime: true, status: true },
      });

      try {
        await cacheDel(`tenant:${companyId}:manual:*`);
        await cacheDel(`admin:manual:*`);
      } catch {}

      return formatResponse(true, attendance, "Manual override successful", 200);
    } catch (error) {
      console.error("Manual Override Error:", error);
      return formatResponse(false, null, "Internal Server Error", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.edit"] }
);
