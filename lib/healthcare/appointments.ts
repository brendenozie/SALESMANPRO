/**
 * lib/healthcare/appointments.ts
 *
 * The one place clinic appointments are offered, booked, moved and changed. The website, reception,
 * the queue, the doctor portal and the patient portal all go through here, so they share the same
 * opening hours, conflict checks, status rules and notifications.
 *
 * Appointment.date is the clinic's wall-clock time written as UTC: 09:00 at the clinic is T09:00Z.
 */
import type { AppointmentStatus } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { withBookingDays } from "@/lib/services/dayGuard";
import { businessNow, normalizeBookingPolicies, ServiceBookingPolicies } from "@/lib/services/bookingPolicies";
import {
  minutesToTimeString,
  NON_BLOCKING_STATUSES,
  parseDateBoundsUTC,
  parseDurationStringToMinutes,
  timeStringToMinutes,
} from "@/lib/services/availabilityEngine";
import { hasOpeningHours, readOpeningHours, WEEK } from "@/lib/healthcare/openingHours";
import { BookingContact, resolveBookingPatient } from "@/lib/healthcare/patients";
import { AppointmentEvent, notifyAppointmentChange, queueAppointmentUpdate } from "@/lib/healthcare/appointmentNotifier";

type Client = any;

export class AppointmentError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const DEFAULT_SERVICE = "General Consultation";
const DEFAULT_MINUTES = 30;
const FREE_STATUSES = ["CANCELED", "NO_SHOW"] as AppointmentStatus[];

export const APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  PENDING: ["SCHEDULED", "CONFIRMED", "CHECKED_IN", "CANCELED", "NO_SHOW"],
  SCHEDULED: ["CONFIRMED", "CHECKED_IN", "WAITING", "IN_CONSULTATION", "COMPLETED", "CANCELED", "NO_SHOW"],
  CONFIRMED: ["CHECKED_IN", "WAITING", "IN_CONSULTATION", "COMPLETED", "CANCELED", "NO_SHOW"],
  CHECKED_IN: ["WAITING", "IN_CONSULTATION", "COMPLETED", "CANCELED", "NO_SHOW"],
  WAITING: ["IN_CONSULTATION", "COMPLETED", "CANCELED", "NO_SHOW"],
  IN_CONSULTATION: ["WAITING", "COMPLETED"],
  COMPLETED: [],
  CANCELED: [],
  NO_SHOW: ["CONFIRMED", "CHECKED_IN"], // arrived late after all
};
const MOVABLE: AppointmentStatus[] = ["PENDING", "SCHEDULED", "CONFIRMED"];
export const isAppointmentStatus = (s: unknown): s is AppointmentStatus =>
  typeof s === "string" && Object.prototype.hasOwnProperty.call(APPOINTMENT_TRANSITIONS, s);

/** Clinics confirm requests by hand unless they have chosen otherwise. */
export const clinicPolicies = (raw: unknown): ServiceBookingPolicies =>
  normalizeBookingPolicies({ confirmationMode: "MANUAL", ...((raw && typeof raw === "object" ? raw : {}) as object) });

const wallTime = (d: Date) => new Date(d).toISOString().slice(11, 16);
const wallDay = (d: Date) => new Date(d).toISOString().slice(0, 10);
export const appointmentTime = (d: Date | string) => wallTime(new Date(d));
export const appointmentDay = (d: Date | string) => wallDay(new Date(d));

interface Busy { doctorId: string | null; start: number; end: number }

interface ClinicDay {
  date: string;
  policies: ServiceBookingPolicies;
  open: number;
  close: number;
  closedReason: string | null;
  hasDoctors: boolean;
  doctors: Array<{ id: string; shift: any | null }>;
  busy: Busy[];
}

async function loadDay(companyId: string, date: string, client: Client = prisma, excludeId?: string): Promise<ClinicDay | null> {
  const { valid, dayStart, dayEnd, dayOfWeek, normalizedDate } = parseDateBoundsUTC(date);
  // Rejects 31 February, which Date.UTC would silently roll into March.
  if (!valid || wallDay(dayStart) !== normalizedDate) return null;

  // A failed lookup must fail the request: treating it as "no leave" would offer time that does not exist.
  const [company, doctors, schedules, leaves, leaveRequests, appointments, services, bookings] = await Promise.all([
    client.company.findUnique({ where: { id: companyId }, select: { openingHours: true, serviceBookingPolicies: true } }),
    client.doctor.findMany({
      where: { companyId, status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
      select: { id: true, userId: true, StaffProfile: { select: { id: true, employmentStatus: true } } },
    }),
    client.staffSchedule.findMany({ where: { companyId, dayOfWeek } }),
    client.staffLeave.findMany({
      where: { companyId, status: "APPROVED", startDate: { lte: dayEnd }, endDate: { gte: dayStart } },
      select: { userId: true },
    }),
    client.leaveRequest.findMany({
      where: { companyId, status: "APPROVED", startDate: { lte: dayEnd }, endDate: { gte: dayStart } },
      select: { userId: true },
    }),
    client.appointment.findMany({
      where: { companyId, date: { gte: dayStart, lte: dayEnd }, status: { notIn: FREE_STATUSES }, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { doctorId: true, date: true, durationMinutes: true, service: true },
    }),
    client.service.findMany({ where: { companyId }, select: { name: true, duration: true } }),
    client.serviceBooking.findMany({
      where: { companyId, bookingDate: { gte: dayStart, lte: dayEnd }, status: { notIn: NON_BLOCKING_STATUSES }, assignedStaffId: { not: null } },
      select: { assignedStaffId: true, startTime: true, endTime: true },
    }),
  ]);
  if (!company) return null;

  const policies = clinicPolicies(company.serviceBookingPolicies);
  const hours = readOpeningHours(company.openingHours);
  const today = hours[WEEK[dayOfWeek]];
  const closed =
    policies.closedDays.includes(dayOfWeek) || today === "closed" || (today === null && hasOpeningHours(hours))
      ? "The clinic is closed on this day."
      : policies.closedDates.includes(normalizedDate)
        ? "The clinic is closed on this date."
        : null;

  const away = new Set([...leaves, ...leaveRequests].map((l: any) => l.userId));
  const lengths = new Map(services.map((s: any) => [s.name, serviceMinutes(s.duration)]));
  const doctorOfStaff = new Map<string, string>();
  for (const d of doctors) for (const s of d.StaffProfile) doctorOfStaff.set(s.id, d.id);

  return {
    date: normalizedDate,
    policies,
    open: timeStringToMinutes(today && today !== "closed" ? today.open : policies.openTime),
    close: timeStringToMinutes(today && today !== "closed" ? today.close : policies.closeTime),
    closedReason: closed,
    hasDoctors: doctors.length > 0,
    doctors: doctors
      .filter((d: any) => !(d.userId && away.has(d.userId)) && !d.StaffProfile.some((s: any) => s.employmentStatus !== "ACTIVE"))
      .map((d: any) => ({ id: d.id, shift: schedules.find((s: any) => d.StaffProfile.some((p: any) => p.id === s.staffId)) || null })),
    busy: [
      ...appointments.map((a: any) => {
        const start = timeStringToMinutes(wallTime(a.date));
        return { doctorId: a.doctorId, start, end: start + (a.durationMinutes || lengths.get(a.service) || DEFAULT_MINUTES) };
      }),
      ...bookings
        .filter((b: any) => doctorOfStaff.has(b.assignedStaffId))
        .map((b: any) => ({ doctorId: doctorOfStaff.get(b.assignedStaffId)!, start: timeStringToMinutes(b.startTime), end: timeStringToMinutes(b.endTime) })),
    ],
  };
}

export function serviceMinutes(duration?: string | null): number {
  const minutes = parseDurationStringToMinutes(duration) || DEFAULT_MINUTES;
  return minutes < 24 * 60 ? Math.max(5, minutes) : DEFAULT_MINUTES;
}

function tooSoon(day: ClinicDay, start: number): boolean {
  const now = businessNow(day.policies);
  const away = Math.round((Date.parse(day.date) - Date.parse(now.date)) / 86_400_000) * 1440 + start - now.minutes;
  return away < day.policies.minNoticeMinutes || away < 0;
}

/** Null when the time can be booked, otherwise why not. `asPatient` also applies hours, shifts and notice. */
function whyNot(day: ClinicDay, start: number, minutes: number, doctorId: string | null, asPatient: boolean): string | null {
  const end = start + minutes;
  const overlapping = day.busy.filter((b) => start < b.end && end > b.start);
  if (asPatient) {
    if (day.closedReason) return day.closedReason;
    if (start < day.open || end > day.close) return `Outside opening hours (${minutesToTimeString(day.open)} to ${minutesToTimeString(day.close)}).`;
    if (tooSoon(day, start)) return "This time has passed or is too soon. Please choose a later time.";
  }
  const onShift = (shift: any) => {
    if (!shift || !asPatient) return true;
    if (!shift.isWorking || start < timeStringToMinutes(shift.startTime) || end > timeStringToMinutes(shift.endTime)) return false;
    return !(shift.breakStart && shift.breakEnd && start < timeStringToMinutes(shift.breakEnd) && end > timeStringToMinutes(shift.breakStart));
  };
  const free = day.doctors.filter((d) => onShift(d.shift) && !overlapping.some((b) => b.doctorId === d.id));

  if (doctorId) {
    if (overlapping.some((b) => b.doctorId === doctorId)) return "This time slot is already booked. Please choose another time.";
    if (!day.doctors.some((d) => d.id === doctorId)) return "The selected doctor is not available on this date.";
    if (!free.some((d) => d.id === doctorId)) return "The selected doctor is not working at this time.";
  }
  if (!asPatient) return null; // Reception may take a walk-in on top of a full hour.
  // Each request nobody has been given yet will need one of the free doctors.
  const waiting = overlapping.filter((b) => !b.doctorId).length;
  return (day.hasDoctors ? free.length : 1) - waiting > 0 ? null : "This time slot is fully booked. Please choose another time.";
}

/** A service by id or name. Listed services must be active; a clinic that lists none offers a consultation. */
async function bookableService(companyId: string, input: { serviceId?: string | null; service?: string | null }, client: Client = prisma) {
  const service = isValidObjectId(input.serviceId)
    ? await client.service.findFirst({ where: { id: input.serviceId, companyId, status: "ACTIVE" } })
    : input.service
      ? await client.service.findFirst({ where: { name: input.service.trim(), companyId, status: "ACTIVE" } })
      : null;
  if (service) return { id: service.id as string, name: service.name as string, minutes: serviceMinutes(service.duration) };
  if ((await client.service.count({ where: { companyId, status: "ACTIVE" } })) === 0) {
    return { id: null, name: DEFAULT_SERVICE, minutes: DEFAULT_MINUTES };
  }
  return null;
}

export async function getClinicSlots(input: {
  companyId: string;
  date: string;
  doctorId?: string | null;
  serviceId?: string | null;
  service?: string | null;
  excludeId?: string;
}): Promise<{ slots: string[]; closedReason: string | null }> {
  const day = await loadDay(input.companyId, input.date, prisma, input.excludeId);
  if (!day) throw new AppointmentError("Please choose a valid date.");
  if (day.closedReason) return { slots: [], closedReason: day.closedReason };
  const service = await bookableService(input.companyId, input);
  const minutes = service?.minutes || DEFAULT_MINUTES;
  const slots: string[] = [];
  for (let at = day.open; at + minutes <= day.close; at += day.policies.slotIntervalMinutes) {
    if (!whyNot(day, at, minutes, input.doctorId || null, true)) slots.push(minutesToTimeString(at));
  }
  return { slots, closedReason: null };
}

const parseTime = (value: unknown): number => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value ?? ""))) throw new AppointmentError("Please choose a valid time.");
  return timeStringToMinutes(String(value));
};
const at = (date: string, minute: number) => new Date(`${date}T${minutesToTimeString(minute)}:00.000Z`);

export const APPOINTMENT_INCLUDE = {
  user: { select: { id: true, name: true, email: true, phone: true } },
  doctor: { select: { id: true, userId: true, User: { select: { name: true } } } },
  company: { select: { id: true, name: true, slug: true, serviceBookingPolicies: true } },
};

async function forgetLists(companyId: string, userId?: string | null) {
  await Promise.all([
    cacheDel(`admin:appointments:${companyId}:*`),
    cacheDel(`tenant:${companyId}:health-appointemnts:*`),
    cacheDel(`tenant:${companyId}:patients:*`),
    ...(userId ? [cacheDel(`patient:appointments:${userId}:*`)] : []),
  ]).catch(() => {});
}

/** A request from the website, checked against live availability in the same transaction that saves it. */
export async function bookFromWebsite(input: {
  companyId: string;
  contact: BookingContact;
  sessionUserId?: string | null;
  serviceId?: string | null;
  service?: string | null;
  doctorId?: string | null;
  date: string;
  time: string;
  notes?: string | null;
}) {
  const start = parseTime(input.time);
  const { normalizedDate } = parseDateBoundsUTC(input.date);
  const appointment = await withBookingDays(input.companyId, [normalizedDate], async (tx) => {
    const day = await loadDay(input.companyId, input.date, tx);
    if (!day) throw new AppointmentError("Please choose a valid date.");
    const service = await bookableService(input.companyId, input, tx);
    if (!service) throw new AppointmentError("This service is not available for booking.");
    const problem = whyNot(day, start, service.minutes, input.doctorId || null, true);
    if (problem) throw new AppointmentError(problem, 409);

    const email = input.contact.email.trim().toLowerCase();
    const person = await resolveBookingPatient(tx, input);
    const twice = await tx.appointment.findFirst({
      where: { companyId: input.companyId, contactEmail: email, contactName: input.contact.name.trim(), date: at(day.date, start), status: { notIn: FREE_STATUSES } },
      select: { id: true },
    });
    if (twice) throw new AppointmentError("You already have an appointment at this time.", 409);

    // With automatic confirmation somebody must be expecting the patient.
    const auto = day.policies.confirmationMode === "AUTO";
    const doctorId =
      input.doctorId || (auto ? day.doctors.find((d) => !whyNot(day, start, service.minutes, d.id, true))?.id : null) || null;
    const created = await tx.appointment.create({
      data: {
        companyId: input.companyId,
        userId: person.userId,
        patientId: person.patientId,
        doctorId,
        service: service.name,
        serviceId: service.id,
        durationMinutes: service.minutes,
        date: at(day.date, start),
        status: auto ? "CONFIRMED" : "PENDING",
        contactName: input.contact.name.trim(),
        contactEmail: email,
        contactPhone: input.contact.phone?.trim() || null,
        notes: input.notes?.trim() || null,
      },
      include: APPOINTMENT_INCLUDE,
    });
    return tx.appointment.update({
      where: { id: created.id },
      data: queueAppointmentUpdate(created, auto ? "CONFIRMED" : "RECEIVED"),
      include: APPOINTMENT_INCLUDE,
    });
  });
  await forgetLists(input.companyId, appointment.userId);
  notifyAppointmentChange({ before: null, after: appointment, by: "PATIENT" });
  return appointment;
}

/** An appointment made by reception. Hours and notice do not apply; a doctor still cannot be double-booked. */
export async function bookFromReception(input: {
  companyId: string;
  person: { id: string; userId: string; name: string | null };
  service?: string | null;
  serviceId?: string | null;
  doctorId?: string | null;
  date: string;
  time: string;
  status?: AppointmentStatus;
  notes?: string | null;
}) {
  const start = parseTime(input.time);
  const status = input.status || "CONFIRMED";
  if (!["PENDING", "SCHEDULED", "CONFIRMED", "CHECKED_IN"].includes(status)) {
    throw new AppointmentError("A new appointment can only be pending, scheduled, confirmed or checked in.");
  }
  const { normalizedDate } = parseDateBoundsUTC(input.date);
  const appointment = await withBookingDays(input.companyId, [normalizedDate], async (tx) => {
    const day = await loadDay(input.companyId, input.date, tx);
    if (!day) throw new AppointmentError("Please choose a valid date.");
    const listed = await tx.service.findFirst({
      where: { companyId: input.companyId, ...(isValidObjectId(input.serviceId) ? { id: input.serviceId! } : { name: input.service?.trim() || DEFAULT_SERVICE }) },
    });
    const minutes = serviceMinutes(listed?.duration);
    const problem = whyNot(day, start, minutes, input.doctorId || null, false);
    if (problem) throw new AppointmentError(problem, 409);
    const created = await tx.appointment.create({
      data: {
        companyId: input.companyId,
        userId: input.person.userId,
        patientId: input.person.id,
        doctorId: input.doctorId || null,
        service: listed?.name || input.service?.trim() || DEFAULT_SERVICE,
        serviceId: listed?.id || null,
        durationMinutes: minutes,
        date: at(day.date, start),
        status,
        contactName: input.person.name,
        notes: input.notes?.trim() || null,
      },
      include: APPOINTMENT_INCLUDE,
    });
    if (status === "CHECKED_IN") return created; // They are standing at the desk.
    return tx.appointment.update({
      where: { id: created.id },
      data: queueAppointmentUpdate(created, status === "PENDING" ? "RECEIVED" : "CONFIRMED"),
      include: APPOINTMENT_INCLUDE,
    });
  });
  await forgetLists(input.companyId, appointment.userId);
  notifyAppointmentChange({ before: null, after: appointment, by: "STAFF" });
  return appointment;
}

/** Every change to an existing appointment: status, time, doctor, service or notes. */
export async function changeAppointment(input: {
  id: string;
  /** What the caller may touch, e.g. { companyId } or { doctorId } or { userId }. */
  scope: Record<string, unknown>;
  by: "STAFF" | "PATIENT";
  status?: string;
  date?: string;
  time?: string;
  doctorId?: string | null;
  service?: string;
  notes?: string | null;
  reason?: string | null;
}) {
  const current = await prisma.appointment.findFirst({ where: { AND: [{ id: input.id }, input.scope as any] }, select: { companyId: true, date: true } });
  if (!current?.companyId) throw new AppointmentError("Appointment not found.", 404);
  const companyId = current.companyId;
  if (input.status !== undefined && !isAppointmentStatus(input.status)) throw new AppointmentError("Unknown appointment status.");
  const newDate = input.date ? parseDateBoundsUTC(input.date) : null;
  if (newDate && !newDate.valid) throw new AppointmentError("Please choose a valid date.");
  const patient = input.by === "PATIENT";

  const { before, after } = await withBookingDays(
    companyId,
    [wallDay(current.date), ...(newDate ? [newDate.normalizedDate] : [])],
    async (tx) => {
      const before = await tx.appointment.findFirst({ where: { AND: [{ id: input.id, companyId }, input.scope as any] }, include: APPOINTMENT_INCLUDE });
      if (!before) throw new AppointmentError("Appointment not found.", 404);
      const data: Record<string, any> = {};

      const targetDay = newDate?.normalizedDate || wallDay(before.date);
      const minute = input.time ? parseTime(input.time) : timeStringToMinutes(wallTime(before.date));
      const doctorId = input.doctorId !== undefined ? input.doctorId || null : before.doctorId;
      const moved = targetDay !== wallDay(before.date) || minute !== timeStringToMinutes(wallTime(before.date));
      const reassigned = doctorId !== before.doctorId;
      let status = (input.status as AppointmentStatus | undefined) || before.status;

      if (patient) {
        const policies = clinicPolicies(before.company?.serviceBookingPolicies);
        const now = businessNow(policies);
        const left = (Date.parse(before.date.toISOString()) - Date.parse(`${now.date}T${now.time}:00.000Z`)) / 60_000;
        if (!MOVABLE.includes(before.status)) throw new AppointmentError("This appointment can no longer be changed online.", 409);
        if (left <= 0) throw new AppointmentError("This appointment time has already passed. Please contact the clinic.", 409);
        if (policies.changeCutoffHours > 0 && left < policies.changeCutoffHours * 60) {
          throw new AppointmentError(`Changes close ${policies.changeCutoffHours} hour(s) before the appointment. Please call the clinic.`, 409);
        }
        if (status !== before.status && status !== "CANCELED") throw new AppointmentError("Patients can only cancel or move an appointment.", 403);
        if (status === "CANCELED" && !policies.allowCustomerCancel) throw new AppointmentError("Please call the clinic to cancel.", 403);
        if (moved && !policies.allowCustomerReschedule) throw new AppointmentError("Please call the clinic to change the time.", 403);
        if (reassigned) throw new AppointmentError("Please call the clinic to change doctor.", 403);
        if (moved && status !== "CANCELED") status = policies.confirmationMode === "AUTO" ? "CONFIRMED" : "PENDING";
      } else if (status !== before.status && !APPOINTMENT_TRANSITIONS[before.status].includes(status)) {
        const words = (s: string) => s.toLowerCase().replace(/_/g, " ");
        throw new AppointmentError(`An appointment that is ${words(before.status)} cannot become ${words(status)}.`, 409);
      }

      if (moved && !MOVABLE.includes(before.status)) throw new AppointmentError("Only an upcoming appointment can be moved.", 409);
      const reopened = before.status === "NO_SHOW" && status !== "NO_SHOW";
      if ((moved || reassigned || reopened) && status !== "CANCELED") {
        const day = await loadDay(companyId, targetDay, tx, before.id);
        if (!day) throw new AppointmentError("Please choose a valid date.");
        const problem = whyNot(day, minute, before.durationMinutes || DEFAULT_MINUTES, doctorId, patient);
        if (problem) throw new AppointmentError(problem, 409);
      }

      if (moved) Object.assign(data, { date: at(targetDay, minute), remindersSent: { set: [] } });
      if (reassigned) data.doctorId = doctorId;
      if (status !== before.status) data.status = status;
      if (input.service !== undefined && input.service.trim() && input.service !== before.service) {
        const listed = await tx.service.findFirst({ where: { companyId, name: input.service.trim() } });
        Object.assign(data, { service: input.service.trim(), serviceId: listed?.id || null, ...(listed ? { durationMinutes: serviceMinutes(listed.duration) } : {}) });
      }
      if (input.notes !== undefined && !patient) data.notes = input.notes?.trim() || null;
      if (status === "CANCELED" && before.status !== "CANCELED") data.cancellationReason = input.reason?.trim() || null;
      if (Object.keys(data).length === 0) return { before, after: before };

      let after = await tx.appointment.update({ where: { id: before.id }, data, include: APPOINTMENT_INCLUDE });
      const event: AppointmentEvent | null =
        after.status === "CANCELED" && before.status !== "CANCELED" ? "CANCELLED"
          : moved ? (patient && after.status === "PENDING" ? "RESCHEDULE_RECEIVED" : "RESCHEDULED")
            : (after.status === "CONFIRMED" || after.status === "SCHEDULED") && before.status === "PENDING" ? "CONFIRMED"
              : null;
      if (event) after = await tx.appointment.update({ where: { id: before.id }, data: queueAppointmentUpdate(after, event), include: APPOINTMENT_INCLUDE });
      return { before, after };
    },
  );
  await forgetLists(companyId, after.userId);
  if (after !== before) notifyAppointmentChange({ before, after, by: input.by });
  return after;
}
