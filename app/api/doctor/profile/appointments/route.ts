import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb"; // Adjust path as needed

import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authenticateDoctorRequest } from "@/lib/healthcare/auth";
import { appointmentTime } from "@/lib/healthcare/appointments";
import { isGuestEmail } from "@/lib/healthcare/patients";

/**
 * Handler to fetch a list of appointments for a specific doctor,
 * with optional filtering by date range and status.
 */
async function getDoctorAppointments(request: Request) {
  // 1. Authentication & Ownership Check
  const authCtx = await authenticateDoctorRequest(request);
  if (authCtx.error) return authCtx.error;
  const doctorId = authCtx.doctor.id;

  // 2. Extract and Validate Parameters
  const { searchParams } = new URL(request.url);
  const startDateParam = searchParams.get("startDate");
  const endDateParam = searchParams.get("endDate");
  const status = searchParams.get("status"); // 'PENDING', 'CONFIRMED', 'CANCELED', 'COMPLETED', 'All'

  try {
    const whereClause: any = {
      doctorId,
    };

    // Build Date Range Filter
    if (startDateParam || endDateParam) {
      whereClause.date = {};
      if (startDateParam) {
        whereClause.date.gte = new Date(startDateParam);
      }
      if (endDateParam) {
        const endDate = new Date(endDateParam);
        endDate.setUTCHours(23, 59, 59, 999);
        whereClause.date.lte = endDate;
      }
    }

    // Status Filter
    if (status && status !== "All") {
      whereClause.status = status;
    }

    // 3. Fetch Appointments
    const appointments = await prisma.appointment.findMany({
      take: 500,
      where: whereClause,
      include: {
        user: { select: { name: true, email: true, phone: true } },
        doctor: { include: { User: { select: { name: true } } } },
      },
      orderBy: { date: "desc" },
    });

    // 4. Format the Data
    const formattedAppointments = appointments.map((appt) => ({
      id: appt.id,
      patientName: appt.contactName || appt.user?.name || "N/A",
      patientEmail: appt.contactEmail || (isGuestEmail(appt.user?.email) ? "N/A" : appt.user?.email) || "N/A",
      patientPhone: appt.contactPhone || appt.user?.phone || "N/A",
      doctorName: appt.doctor?.User?.name || "N/A",
      service: appt.service || "N/A",
      date: appt.date ? new Date(appt.date).toISOString().split("T")[0] : "N/A",
      timeSlot: appointmentTime(appt.date),
      status: appt.status,
      notes: appt.notes || "",
      createdAt: appt.createdAt
        ? new Date(appt.createdAt).toLocaleDateString()
        : "N/A",
    }));

    return formatResponse(
      true,
      formattedAppointments,
      "Doctor appointments fetched successfully.",
      200
    );
  } catch (err: any) {
    console.error("GET /api/doctor/appointments error:", err);
    return formatResponse(
      false,
      null,
      "Internal server error.",
      500
    );
  }
}

// Export wrapped handler
export const GET = withApiHandler(getDoctorAppointments);
