/**
 * app/api/site/[slug]/me/healthcare/route.ts
 *
 * The signed-in patient's own care at this clinic: appointments, prescriptions, verified lab results and bills.
 */
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { findCompanyCached } from "@/lib/company-fetcher";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { AppointmentError, appointmentDay, appointmentTime, changeAppointment } from "@/lib/healthcare/appointments";

/** The caller's appointments here, including ones booked before signing in with an address they have proved is theirs. */
async function mine(slug: string, userId: string) {
  const [company, user] = await Promise.all([
    findCompanyCached(slug, "lean"),
    prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true } }),
  ]);
  if (!company) return null;
  const own: any[] = [{ userId }];
  if (user?.email && user.emailVerified) own.push({ contactEmail: user.email.toLowerCase() });
  return { company, scope: { companyId: company.id as string, OR: own } };
}

export const GET = withApiHandler(
  async (_req, context) => {
    const { slug } = await context.params;
    const userId = context.user!.id;
    const own = await mine(slug, userId);
    if (!own) return formatResponse(false, null, "Clinic not found", 404);
    const companyId = own.company.id;
    const patient = await prisma.patient.findUnique({ where: { userId }, select: { id: true } });

    const [appointments, prescriptions, results, invoices, clinic] = await Promise.all([
      prisma.appointment.findMany({
        where: own.scope,
        orderBy: { date: "desc" },
        take: 50,
        select: {
          id: true, date: true, status: true, service: true, contactName: true,
          doctorId: true, doctor: { select: { User: { select: { name: true } } } },
        },
      }),
      patient
        ? prisma.prescription.findMany({
            where: { companyId, patientId: patient.id },
            orderBy: { issuedDate: "desc" },
            take: 50,
            select: { id: true, medication: true, dosage: true, instructions: true, status: true, issuedDate: true, expiryDate: true },
          })
        : [],
      patient
        ? prisma.labOrder.findMany({
            where: { companyId, patientId: patient.id, status: "VERIFIED" },
            orderBy: { verifiedAt: "desc" },
            take: 50,
            select: { id: true, testName: true, results: true, resultNotes: true, verifiedAt: true },
          })
        : [],
      prisma.patientInvoices.findMany({
        where: { companyId, patientId: userId, status: { not: "DRAFT" } },
        orderBy: { invoiceDate: "desc" },
        take: 50,
        select: { id: true, amount: true, amountPaid: true, status: true, invoiceDate: true, dueDate: true },
      }),
      prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }),
    ]);

    return formatResponse(true, {
      currency: clinic?.currency || "KES",
      appointments: appointments.map((a) => ({
        id: a.id,
        date: appointmentDay(a.date),
        time: appointmentTime(a.date),
        status: a.status,
        service: a.service,
        patientName: a.contactName,
        doctorId: a.doctorId,
        doctorName: a.doctor?.User?.name || null,
      })),
      prescriptions,
      results,
      invoices: invoices.map(({ amountPaid, ...i }) => ({
        ...i,
        balance: ["PAID", "CANCELED", "CANCELLED"].includes(i.status) ? 0 : Math.max(0, i.amount - (amountPaid || 0)),
      })),
    });
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true },
);

const changeSchema = z.object({
  id: z.string(),
  action: z.enum(["cancel", "reschedule"]),
  date: z.string().optional(),
  time: z.string().optional(),
  reason: z.string().trim().max(500).optional(),
});

export const PATCH = withApiHandler(
  async (req, context) => {
    const { slug } = await context.params;
    const parsed = await parseJsonBody(req, changeSchema);
    if (!parsed.success) return parsed.response;
    const { id, action, date, time, reason } = parsed.data;
    if (!isValidObjectId(id)) return formatResponse(false, null, "Appointment not found", 404);
    if (action === "reschedule" && (!date || !time)) return formatResponse(false, null, "Please choose a new date and time", 400);
    const own = await mine(slug, context.user!.id);
    if (!own) return formatResponse(false, null, "Clinic not found", 404);
    try {
      const a = await changeAppointment({
        id,
        scope: own.scope,
        by: "PATIENT",
        ...(action === "cancel" ? { status: "CANCELED", reason } : { date, time }),
      });
      return formatResponse(true, { id: a.id, status: a.status, date: appointmentDay(a.date), time: appointmentTime(a.date) }, "Appointment updated", 200);
    } catch (error) {
      if (error instanceof AppointmentError) return formatResponse(false, null, error.message, error.status);
      throw error;
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true },
);
