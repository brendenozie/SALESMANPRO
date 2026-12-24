// app/api/patient/appointments/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { cacheGet, cacheSet } from "@/lib/cache";
import { authenticatePatientRequest } from "@/lib/healthcare/auth";
import { appointmentTime } from "@/lib/healthcare/appointments";

async function getHandler(request: Request) {
  const authCtx = await authenticatePatientRequest(request);
  if (authCtx.error) return authCtx.error;
  const patientId = authCtx.patientUserId;

  const { searchParams } = new URL(request.url);
  const startDateParam = searchParams.get("startDate") || "";
  const endDateParam = searchParams.get("endDate") || "";
  const status = searchParams.get("status") || "All"; // 'PENDING', 'CONFIRMED', 'CANCELED', 'COMPLETED', 'All'

  const cacheKey = `patient:appointments:${patientId}:${status}:${startDateParam}:${endDateParam}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  try {
    const whereClause: any = {
      userId: patientId,
    };

    if (startDateParam) {
      whereClause.date = { ...whereClause.date, gte: new Date(startDateParam) };
    }
    if (endDateParam) {
      whereClause.date = { ...whereClause.date, lte: new Date(`${endDateParam.slice(0, 10)}T23:59:59.999Z`) };
    }
    if (status && status !== "All") {
      whereClause.status = status;
    }

    const appointments = await prisma.appointment.findMany({
      where: whereClause,
      take: 100,
      include: {
        user: { select: { name: true } },
        company: { select: { name: true } },
        doctor: { include: { User: { select: { name: true } } } },
      },
      orderBy: { date: "desc" },
    });

    const formattedAppointments = appointments.map((appt) => ({
      id: appt.id,
      patientName: appt.contactName || appt.user?.name || "N/A",
      doctorName: appt.doctor?.User?.name || "N/A",
      service: appt.service || "N/A",
      date: appt.date
        ? new Date(appt.date).toISOString().split("T")[0]
        : "N/A",
      timeSlot: appointmentTime(appt.date),
      clinicName: appt.company?.name || "",
      status: appt.status,
      createdAt: appt.createdAt
        ? new Date(appt.createdAt).toLocaleDateString()
        : "N/A",
    }));

    try {
      await cacheSet(cacheKey, formattedAppointments, 60);
    } catch (e) {
      console.error("Failed to cache patient appointments data:", e);
    }

    return formatResponse(true, formattedAppointments);
  } catch (err: any) {
    console.error("GET /api/patient/appointments error:", err);
    return formatResponse(
      false,
      null,
      "Failed to fetch appointments",
      500
    );
  }
}

export const GET = withApiHandler(getHandler);
