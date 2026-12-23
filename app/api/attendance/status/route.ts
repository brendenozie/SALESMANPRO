import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

/** The signed-in person's own attendance today. */
export const GET = withApiHandler(async (_req, context) => {
  try {
    const userId = context.user!.id;

    // Normalize today's date to midnight
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const record = await prisma.staffAttendanceRecord.findUnique({
      where: {
        userId_date: {
          userId: userId,
          date: today,
        },
      },
      select: {
        checkInTime: true,
        checkOutTime: true,
        status: true,
      }
    });

    // Determine logical state
    let attendanceStatus = "NOT_STARTED"; // User hasn't clocked in
    if (record?.checkInTime && !record?.checkOutTime) {
      attendanceStatus = "CLOCKED_IN"; // Currently working
    } else if (record?.checkInTime && record?.checkOutTime) {
      attendanceStatus = "CLOCKED_OUT"; // Shift finished
    }

    return formatResponse(true, { 
      record, 
      attendanceStatus 
    }, "Status retrieved", 200);

  } catch (error: any) {
    return formatResponse(false, null, "Failed to fetch attendance status", 500);
  }
}, { requireAuth: true });
