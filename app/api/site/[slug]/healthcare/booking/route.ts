/**
 * app/api/site/[slug]/healthcare/booking/route.ts
 *
 * What a clinic's website offers, and appointment requests from it. Public.
 */
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { findCompanyCached } from "@/lib/company-fetcher";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { parseJsonBody } from "@/lib/api/parseBody";
import { verifyAuth } from "@/lib/verifyAuth";
import { AppointmentError, appointmentDay, appointmentTime, bookFromWebsite, getClinicSlots } from "@/lib/healthcare/appointments";
import { getPublicClinic } from "@/lib/healthcare/publicClinic";

const bookingSchema = z.object({
  name: z.string().trim().min(2, "Please enter the patient's name").max(120),
  email: z.string().trim().email("Please enter a valid email address").max(254),
  phone: z.string().trim().max(30).optional().nullable(),
  service: z.string().trim().max(200).optional().nullable(),
  serviceId: z.string().trim().max(40).optional().nullable(),
  doctorId: z.string().trim().max(40).optional().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please choose a date"),
  timeSlot: z.string().regex(/^\d{2}:\d{2}$/, "Please choose a time"),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const PATIENT_ROLES = new Set(["PATIENT", "USER", "CONSUMER", "CLIENT"]);
const ipOf = (request: Request) => (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
const tooMany = () => formatResponse(false, null, "Too many requests. Please try again shortly.", 429);

type Context = { params: Promise<{ slug: string }> };

/** The doctor must be this clinic's and taking patients. */
async function knownDoctor(companyId: string, doctorId?: string | null): Promise<string | null> {
  if (!doctorId) return null;
  const doctor = /^[0-9a-f]{24}$/i.test(doctorId)
    ? await prisma.doctor.findFirst({ where: { id: doctorId, companyId, status: "ACTIVE" }, select: { id: true } })
    : null;
  if (!doctor) throw new AppointmentError("The selected doctor is not available.");
  return doctor.id;
}

export async function GET(request: Request, { params }: Context) {
  if (!rateLimit(ipOf(request), TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) return tooMany();
  try {
    const { slug } = await params;
    const company = await findCompanyCached(slug);
    if (!company) return formatResponse(false, null, "Clinic not found", 404);

    const query = new URL(request.url).searchParams;
    const date = query.get("date");
    const [clinic, day] = await Promise.all([
      getPublicClinic(company.id),
      date
        ? knownDoctor(company.id, query.get("doctorId")).then((doctorId) =>
            getClinicSlots({ companyId: company.id, date, doctorId, serviceId: query.get("serviceId"), service: query.get("service") }),
          )
        : null,
    ]);
    return formatResponse(
      true,
      { ...clinic, availableSlots: day?.slots ?? [], closedReason: day?.closedReason ?? null },
      "Booking options fetched",
      200,
    );
  } catch (err) {
    if (err instanceof AppointmentError) return formatResponse(false, null, err.message, err.status);
    console.error("GET /api/site/[slug]/healthcare/booking error:", err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}

export async function POST(request: Request, { params }: Context) {
  // Each request can hold a slot and send a message, so this is tighter than reading.
  if (!rateLimit(`clinic-booking:${ipOf(request)}`, 10, 10 * 60_000)) return tooMany();
  try {
    const { slug } = await params;
    const company = await findCompanyCached(slug);
    if (!company) return formatResponse(false, null, "Clinic not found", 404);

    const parsed = await parseJsonBody(request, bookingSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;

    // Staff booking for someone else at the website are not the patient.
    const auth = await verifyAuth(request);
    const role = String(auth.user?.role || "").toUpperCase();
    const appointment = await bookFromWebsite({
      companyId: company.id,
      contact: { name: body.name, email: body.email, phone: body.phone },
      sessionUserId: auth.success && PATIENT_ROLES.has(role) ? auth.user!.id : null,
      serviceId: body.serviceId,
      service: body.service,
      doctorId: await knownDoctor(company.id, body.doctorId),
      date: body.date,
      time: body.timeSlot,
      notes: body.notes,
    });
    const confirmed = appointment.status === "CONFIRMED";
    return formatResponse(
      true,
      {
        appointment: {
          id: appointment.id,
          reference: appointment.id.slice(-8).toUpperCase(),
          service: appointment.service,
          doctorName: appointment.doctor?.User?.name || null,
          date: appointmentDay(appointment.date),
          time: appointmentTime(appointment.date),
          status: appointment.status,
        },
      },
      confirmed ? "Your appointment is confirmed" : "Appointment request submitted and pending clinic confirmation",
      201,
    );
  } catch (err) {
    if (err instanceof AppointmentError) return formatResponse(false, null, err.message, err.status);
    console.error("POST /api/site/[slug]/healthcare/booking error:", err);
    return formatResponse(false, null, "Internal server error", 500);
  }
}
