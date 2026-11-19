import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { findCompanyCached } from "@/lib/company-fetcher";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
const DEFAULT_SLOTS = [
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
];

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const company = await findCompanyCached(slug);
    if (!company) {
      return formatResponse(false, null, "Clinic not found", 404);
    }

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date");
    const doctorId = searchParams.get("doctorId");

    const [services, doctors] = await Promise.all([
      prisma.service.findMany({
        take: 200,
        where: { companyId: company.id, status: "ACTIVE" },
        orderBy: { name: "asc" },
        select: { id: true, name: true, description: true, price: true, duration: true },
      }),
      prisma.doctor.findMany({
        take: 200,
        where: { companyId: company.id, status: "ACTIVE" },
        include: { User: { select: { name: true, profilePicture: true } } },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    let bookedSlots: string[] = [];
    if (dateParam) {
      const dayStart = new Date(`${dateParam}T00:00:00.000Z`);
      const dayEnd = new Date(`${dateParam}T23:59:59.999Z`);
      if (!Number.isNaN(dayStart.getTime())) {
        const existingAppointments = await prisma.appointment.findMany({
          take: 200,
          where: {
            companyId: company.id,
            ...(doctorId ? { doctorId } : {}),
            status: { not: "CANCELED" },
            date: { gte: dayStart, lte: dayEnd },
          },
          select: { date: true },
        });
        bookedSlots = existingAppointments.map((a) => {
          const d = new Date(a.date);
          return `${String(d.getUTCHours()).padStart(2, "0")}:${String(
            d.getUTCMinutes(),
          ).padStart(2, "0")}`;
        });
      }
    }

    return formatResponse(
      true,
      {
        services,
        doctors: doctors.map((d) => ({
          id: d.id,
          name: d.User?.name || "Doctor",
          specialty: d.specialty || "General Practice",
          profilePicture: d.User?.profilePicture || d.profilePicture || null,
        })),
        availableSlots: DEFAULT_SLOTS.filter((slot) => !bookedSlots.includes(slot)),
        bookedSlots,
      },
      "Booking options fetched",
      200,
    );
  } catch (err: any) {
    console.error("GET /api/site/[slug]/healthcare/booking error:", err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const company = await findCompanyCached(slug);
    if (!company) {
      return formatResponse(false, null, "Clinic not found", 404);
    }

    const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { name, email, phone, service, doctorId, date, timeSlot } = body;

    if (!name?.trim() || !email?.trim() || !date || !timeSlot || !service?.trim()) {
      return formatResponse(
        false,
        null,
        "Please provide name, email, service, date, and time slot.",
        400,
      );
    }

    const appointmentDate = new Date(`${date}T${timeSlot}:00.000Z`);
    if (Number.isNaN(appointmentDate.getTime())) {
      return formatResponse(false, null, "Invalid appointment date or time.", 400);
    }

    if (doctorId) {
      const doctor = await prisma.doctor.findFirst({
        where: { id: doctorId, companyId: company.id, status: "ACTIVE" },
        select: { id: true },
      });
      if (!doctor) {
        return formatResponse(false, null, "Selected doctor is not available.", 400);
      }

      const conflict = await prisma.appointment.findFirst({
        where: {
          companyId: company.id,
          doctorId,
          date: appointmentDate,
          status: { not: "CANCELED" },
        },
        select: { id: true },
      });
      if (conflict) {
        return formatResponse(
          false,
          null,
          "This time slot is already booked. Please choose another time.",
          409,
        );
      }
    }

    let user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone?.trim() || null,
          role: "PATIENT",
          companyId: company.id,
        },
      });
    }

    let patient = await prisma.patient.findUnique({ where: { userId: user.id } });
    if (!patient) {
      patient = await prisma.patient.create({
        data: {
          userId: user.id,
          contactInfo: phone ? { phone: phone.trim() } : undefined,
        },
      });
    }

    const appointment = await prisma.appointment.create({
      data: {
        userId: user.id,
        patientId: patient.id,
        companyId: company.id,
        doctorId: doctorId || null,
        service: service.trim(),
        date: appointmentDate,
        status: "PENDING",
      },
      select: {
        id: true,
        service: true,
        date: true,
        status: true,
      },
    });

    return formatResponse(
      true,
      {
        appointment,
        message: "Appointment request submitted and pending clinic confirmation.",
      },
      "Appointment request submitted",
      201,
    );
  } catch (err: any) {
    console.error("POST /api/site/[slug]/healthcare/booking error:", err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}
