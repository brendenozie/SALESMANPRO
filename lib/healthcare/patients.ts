/**
 * lib/healthcare/patients.ts
 *
 * Who counts as a clinic's patient, and which record an appointment is filed under.
 */
import { randomBytes } from "crypto";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";

type Client = any;

/** Registered at the clinic, or has an appointment there. Appointments are only ever linked to an account
 *  the clinic already holds or whose owner booked while signed in, so this cannot reach a stranger. */
export const clinicPatientWhere = (companyId: string) => ({
  OR: [{ user: { companyId } }, { appointments: { some: { companyId } } }],
});

export async function findClinicPatient(
  companyId: string,
  ids: { patientId?: string | null; patientUserId?: string | null },
  client: Client = prisma,
): Promise<{ id: string; userId: string; name: string | null } | null> {
  const key = isValidObjectId(ids.patientId)
    ? { id: ids.patientId }
    : isValidObjectId(ids.patientUserId)
      ? { userId: ids.patientUserId }
      : null;
  if (!key) return null;
  const patient = await client.patient.findFirst({
    where: { AND: [key, clinicPatientWhere(companyId)] },
    select: { id: true, userId: true, user: { select: { name: true } } },
  });
  return patient ? { id: patient.id, userId: patient.userId, name: patient.user?.name ?? null } : null;
}

/** As above, and opens a patient file for someone registered at the clinic who has none yet. */
export async function ensureClinicPatient(
  companyId: string,
  ids: { patientId?: string | null; patientUserId?: string | null },
  client: Client = prisma,
) {
  const found = await findClinicPatient(companyId, ids, client);
  if (found || !isValidObjectId(ids.patientUserId)) return found;
  const user = await client.user.findFirst({ where: { id: ids.patientUserId, companyId }, select: { id: true, name: true } });
  if (!user) return null;
  const created = await client.patient.create({ data: { userId: user.id }, select: { id: true } });
  return { id: created.id, userId: user.id, name: user.name as string | null };
}

const MEMBER_ROLES = new Set(["PATIENT", "USER", "CONSUMER", "CLIENT"]);

export interface BookingContact {
  name: string;
  email: string;
  phone?: string | null;
}

/**
 * The account a website booking is filed under.
 *
 * Signed in: that account. Not signed in: anyone can type any email, so the booking joins an existing
 * account only when it is already this clinic's own patient. Another store's customer, or a member of
 * staff, is never linked or revealed; the visit gets its own file holding just what was typed.
 */
export async function resolveBookingPatient(
  tx: Client,
  input: { companyId: string; contact: BookingContact; sessionUserId?: string | null },
): Promise<{ userId: string; patientId: string }> {
  const { companyId, contact, sessionUserId } = input;
  const email = contact.email.trim().toLowerCase();

  const fileFor = async (userId: string) => {
    const existing = await tx.patient.findUnique({ where: { userId }, select: { id: true } });
    if (existing) return { userId, patientId: existing.id };
    const created = await tx.patient.create({
      data: { userId, contactInfo: { email, ...(contact.phone ? { phone: contact.phone } : {}) } },
      select: { id: true },
    });
    return { userId, patientId: created.id };
  };

  if (sessionUserId) {
    const user = await tx.user.findUnique({ where: { id: sessionUserId }, select: { id: true } });
    if (user) return fileFor(user.id);
  }

  const account = await tx.user.findUnique({ where: { email }, select: { id: true, role: true, companyId: true } });
  if (account && account.companyId === companyId && MEMBER_ROLES.has(String(account.role || "").toUpperCase())) {
    return fileFor(account.id);
  }

  const earlier = await tx.appointment.findFirst({
    where: { companyId, contactEmail: email, user: { email: { endsWith: GUEST_EMAIL_DOMAIN } } },
    orderBy: { createdAt: "desc" },
    select: { userId: true },
  });
  if (earlier) return fileFor(earlier.userId);

  const user = await tx.user.create({
    data: {
      name: contact.name.trim(),
      // `email` is unique across the platform, so a taken address cannot be repeated here.
      email: account ? guestEmail() : email,
      phone: contact.phone || null,
      role: "PATIENT",
      companyId,
    },
    select: { id: true },
  });
  return fileFor(user.id);
}

/** Placeholder addresses on files whose real address is in the contact details. Never mailed. */
export const GUEST_EMAIL_DOMAIN = "@guest.invalid";
export const guestEmail = () => `patient-${randomBytes(10).toString("hex")}${GUEST_EMAIL_DOMAIN}`;
export const isGuestEmail = (email?: string | null) => Boolean(email && email.endsWith(GUEST_EMAIL_DOMAIN));
