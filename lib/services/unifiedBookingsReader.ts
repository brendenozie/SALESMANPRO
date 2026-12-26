import prisma from "@/server/db/prismadb";

export type UnifiedBookingSource =
  | "SERVICE_BOOKING"
  | "APPOINTMENT"
  | "BOOKING"
  | "FINANCE_APPOINTMENT";

export interface UnifiedBookingRecord {
  id: string;
  source: UnifiedBookingSource;
  bookingReference: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  consumerId: string | null;
  serviceName: string;
  vertical: string;
  pricingModel: string;
  customerPackageId: string | null;
  bookingDate: Date;
  dateStr: string;
  startTime: string;
  endTime: string | null;
  timeSlot: string;
  status: string;
  normalizedStatus: "Scheduled" | "Completed" | "Cancelled";
  paymentStatus: string;
  totalAmount: number;
  depositPaid: boolean;
  depositAmount: number;
  channel: string;
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  marketplaceListingId: string | null;
  marketplaceListingName: string | null;
  notes: string | null;
  jobCards: Array<{ id: string; jobNumber: string; stage: string }>;
}

function toDateStr(d: Date): string {
  return d.toISOString().split("T")[0];
}

function toTimeHHMM(d: Date): string {
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function normalizeBookingStatus(raw: string): "Scheduled" | "Completed" | "Cancelled" {
  const s = String(raw || "").toUpperCase();
  if (s === "COMPLETED") return "Completed";
  if (["CANCELLED", "CANCELED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(s)) return "Cancelled";
  return "Scheduled";
}

/**
 * Fetches bookings & appointments across ServiceBooking, Appointment, Booking,
 * and FinanceAppointment for a given companyId so /appointments, /calendar, and
 * /job-cards show all store bookings regardless of vertical or creation channel.
 */
export async function fetchUnifiedBookingsForCompany(
  companyId: string,
  options?: {
    limit?: number;
    excludeInactive?: boolean;
    /** Extra ServiceBooking filter, e.g. bookingScope() for staff limited to their own work. */
    bookingWhere?: Record<string, any>;
    /** Leave out the older appointment models, which have no staff assignment to filter on. */
    serviceBookingsOnly?: boolean;
  },
): Promise<UnifiedBookingRecord[]> {
  const limit = options?.limit ?? 100;
  const excludeInactive = options?.excludeInactive ?? false;
  const excludedStatuses = ["CANCELLED", "REJECTED", "EXPIRED", "NO_SHOW"];

  // One broken source must not blank the diary, but it must not fail silently either.
  const failed = (err: any) => {
    console.error("[UNIFIED_BOOKINGS]", companyId, err?.message || err);
    return [] as any[];
  };
  const legacy = <T>(rows: () => Promise<T[]>): Promise<T[]> => (options?.serviceBookingsOnly ? Promise.resolve([]) : rows());

  const [serviceBookings, appointments, bookings, financeAppointments] = await Promise.all([
    prisma.serviceBooking
      .findMany({
        where: {
          companyId,
          ...(options?.bookingWhere || {}),
          ...(excludeInactive ? { status: { notIn: excludedStatuses as any } } : {}),
        },
        orderBy: { bookingDate: "desc" },
        take: limit,
        include: {
          marketplaceListing: { select: { id: true, name: true } },
          assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
          items: { where: { marketplaceListingId: { not: null } }, select: { title: true, quantity: true }, orderBy: { createdAt: "asc" } },
          jobCards: {
            where: { stage: { not: "CANCELLED" } },
            select: { id: true, jobNumber: true, stage: true },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      })
      .catch(failed),

    legacy(() => prisma.appointment
      .findMany({
        where: {
          companyId,
          ...(excludeInactive ? { status: { notIn: ["CANCELED", "NO_SHOW"] as any } } : {}),
        },
        orderBy: { date: "desc" },
        take: limit,
        include: {
          user: { select: { name: true, email: true, phone: true } },
          Patient: { select: { user: { select: { name: true, phone: true, email: true } } } },
          doctor: { select: { id: true, User: { select: { name: true } } } },
        },
      })
      .catch(failed)),

    legacy(() => prisma.booking
      .findMany({
        where: {
          companyId,
          ...(excludeInactive ? { status: { notIn: ["CANCELLED", "NO_SHOW"] as any } } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        include: {
          client: { select: { user: { select: { name: true, email: true, phone: true } } } },
          educator: { select: { id: true, user: { select: { name: true } } } },
          tourPackage: { select: { name: true } },
        },
      })
      .catch(failed)),

    legacy(() => prisma.financeAppointment
      .findMany({
        where: {
          companyId,
          ...(excludeInactive ? { status: { notIn: ["CANCELED", "NO_SHOW"] as any } } : {}),
        },
        orderBy: { date: "desc" },
        take: limit,
        include: {
          client: { select: { user: { select: { name: true, email: true, phone: true } } } },
          expert: { select: { id: true, user: { select: { name: true } } } },
        },
      })
      .catch(failed)),
  ]);

  const unified: UnifiedBookingRecord[] = [];

  for (const b of serviceBookings as any[]) {
    const dt = b.bookingDate ? new Date(b.bookingDate) : new Date(b.createdAt || Date.now());
    const staffLabel = b.assignedStaff?.user?.name || b.assignedStaff?.jobTitle || null;
    unified.push({
      id: b.id,
      source: "SERVICE_BOOKING",
      bookingReference: b.bookingReference || null,
      customerName: b.customerName || "Customer",
      customerPhone: b.customerPhone || "",
      customerEmail: b.customerEmail || "",
      consumerId: b.consumerId || null,
      // A basket is named by everything in it, so staff see what to expect.
      serviceName: b.items?.length > 1 || b.items?.[0]?.quantity > 1 ? b.items.map((i: any) => `${i.quantity > 1 ? `${i.quantity} x ` : ""}${i.title}`).join(", ") : b.marketplaceListing?.name || b.notes || b.vertical || "Service Booking",
      vertical: b.vertical || "GENERAL_SERVICE",
      pricingModel: b.pricingModel || "FIXED",
      customerPackageId: b.customerPackageId || null,
      bookingDate: dt,
      dateStr: toDateStr(dt),
      startTime: b.startTime || "09:00",
      endTime: b.endTime || null,
      timeSlot: `${b.startTime || "09:00"}${b.endTime ? ` - ${b.endTime}` : ""}`,
      status: String(b.status || "CONFIRMED"),
      normalizedStatus: normalizeBookingStatus(b.status),
      paymentStatus: String(b.paymentStatus || "PENDING"),
      totalAmount: Number(b.totalAmount ?? b.basePrice ?? 0),
      depositPaid: Boolean(b.depositPaid),
      depositAmount: Number(b.depositAmount || 0),
      channel: String(b.channel || "WEBSITE"),
      assignedStaffId: b.assignedStaffId || null,
      assignedStaffName: staffLabel,
      marketplaceListingId: b.marketplaceListingId || null,
      marketplaceListingName: b.marketplaceListing?.name || null,
      notes: b.notes || null,
      jobCards: b.jobCards || [],
    });
  }

  for (const a of appointments as any[]) {
    const dt = a.date ? new Date(a.date) : new Date(a.createdAt || Date.now());
    const startTime = toTimeHHMM(dt);
    const patientName = a.Patient?.user?.name;
    unified.push({
      id: a.id,
      source: "APPOINTMENT",
      bookingReference: `APT-${String(a.id).slice(-6).toUpperCase()}`,
      customerName: patientName || a.user?.name || "Patient / Client",
      customerPhone: a.Patient?.user?.phone || a.user?.phone || "",
      customerEmail: a.Patient?.user?.email || a.user?.email || "",
      consumerId: null,
      serviceName: a.service || "Appointment",
      vertical: "GENERAL_SERVICE",
      pricingModel: "FIXED",
      customerPackageId: null,
      bookingDate: dt,
      dateStr: toDateStr(dt),
      startTime,
      endTime: null,
      timeSlot: startTime,
      status: String(a.status || "SCHEDULED"),
      normalizedStatus: normalizeBookingStatus(a.status),
      paymentStatus: "PENDING",
      totalAmount: 0,
      depositPaid: false,
      depositAmount: 0,
      channel: a.whatsappConversationId ? "WHATSAPP" : "WEBSITE",
      assignedStaffId: null,
      assignedStaffName: a.doctor?.User?.name || null,
      marketplaceListingId: null,
      marketplaceListingName: null,
      notes: a.service || null,
      jobCards: [],
    });
  }

  for (const bk of bookings as any[]) {
    const dt = bk.startTime
      ? new Date(bk.startTime)
      : bk.startDate
        ? new Date(bk.startDate)
        : new Date(bk.createdAt || Date.now());
    const startTime = bk.startTime ? toTimeHHMM(new Date(bk.startTime)) : "09:00";
    const endTime = bk.endTime ? toTimeHHMM(new Date(bk.endTime)) : null;
    unified.push({
      id: bk.id,
      source: "BOOKING",
      bookingReference: bk.bookingRef || `BK-${String(bk.id).slice(-6).toUpperCase()}`,
      customerName: bk.contactName || bk.client?.user?.name || "Customer",
      customerPhone: bk.contactPhone || bk.client?.user?.phone || "",
      customerEmail: bk.contactEmail || bk.client?.user?.email || "",
      consumerId: bk.consumerId || null,
      serviceName: bk.title || bk.tourPackage?.name || bk.bookingType || "Booking",
      vertical: "GENERAL_SERVICE",
      pricingModel: "FIXED",
      customerPackageId: null,
      bookingDate: dt,
      dateStr: toDateStr(dt),
      startTime,
      endTime,
      timeSlot: `${startTime}${endTime ? ` - ${endTime}` : ""}`,
      status: String(bk.status || "PENDING"),
      normalizedStatus: normalizeBookingStatus(bk.status),
      paymentStatus: String(bk.paymentStatus || "PENDING"),
      totalAmount: Number(bk.totalPrice || bk.price || 0),
      depositPaid: Number(bk.amountPaid || 0) > 0,
      depositAmount: Number(bk.depositAmount || 0),
      channel: "WEBSITE",
      assignedStaffId: null,
      assignedStaffName: bk.educator?.user?.name || null,
      marketplaceListingId: null,
      marketplaceListingName: null,
      notes: bk.notes || bk.description || bk.specialRequests || null,
      jobCards: [],
    });
  }

  for (const fa of financeAppointments as any[]) {
    const dt = fa.date ? new Date(fa.date) : new Date(fa.createdAt || Date.now());
    const startTime = toTimeHHMM(dt);
    unified.push({
      id: fa.id,
      source: "FINANCE_APPOINTMENT",
      bookingReference: `FIN-${String(fa.id).slice(-6).toUpperCase()}`,
      customerName: fa.client?.user?.name || "Advisory Client",
      customerPhone: fa.client?.user?.phone || "",
      customerEmail: fa.client?.user?.email || "",
      consumerId: fa.consumerId || null,
      serviceName: fa.notes || "Advisory Appointment",
      vertical: "CONSULTING_COACHING",
      pricingModel: "FIXED",
      customerPackageId: null,
      bookingDate: dt,
      dateStr: toDateStr(dt),
      startTime,
      endTime: null,
      timeSlot: startTime,
      status: String(fa.status || "SCHEDULED"),
      normalizedStatus: normalizeBookingStatus(fa.status),
      paymentStatus: "PENDING",
      totalAmount: 0,
      depositPaid: false,
      depositAmount: 0,
      channel: "WEBSITE",
      assignedStaffId: null,
      assignedStaffName: fa.expert?.user?.name || null,
      marketplaceListingId: null,
      marketplaceListingName: null,
      notes: fa.notes || null,
      jobCards: [],
    });
  }

  unified.sort((a, b) => b.bookingDate.getTime() - a.bookingDate.getTime());
  return unified.slice(0, limit);
}
