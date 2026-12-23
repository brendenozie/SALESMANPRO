import prisma from "@/server/db/prismadb";
import { NotificationService } from "@/lib/notifications/notificationService";
import { DEFAULT_ORDER_POLICIES } from "@/lib/restaurant/orderPolicies";
import { deliverToCustomer } from "@/lib/services/bookingNotifier";

/** A booking the restaurant cannot take. The message is safe to show staff. */
export class ReservationError extends Error {}

const when = (d: Date) =>
  new Date(d.getTime() + DEFAULT_ORDER_POLICIES.timezoneOffsetMinutes * 60_000).toLocaleString("en-GB", {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  });

/** Tells the guest what happened to their booking, and staff that one has come in. Never blocks the booking. */
async function announce(r: any, event: "RECEIVED" | "CONFIRMED" | "CANCELLED") {
  const company = await prisma.company.findUnique({ where: { id: r.companyId }, select: { name: true } });
  const line = {
    RECEIVED: "we have received your table request",
    CONFIRMED: "your table is confirmed",
    CANCELLED: "your table booking has been cancelled",
  }[event];
  if (event === "RECEIVED") {
    await NotificationService.publishEvent({
      companyId: r.companyId, eventType: "ORDER_CREATED", severity: "INFO", title: "New table request",
      message: `${r.customerName}, ${r.partySize} guests, ${when(r.startTime)}.`, resourceType: "customer", resourceId: r.id,
      actionUrl: "/admin/reservations", recipientPolicy: { type: "STORE_STAFF" }, channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
      idempotencyKey: `reservation_${r.id}_received`,
    });
  }
  await deliverToCustomer({
    companyId: r.companyId, phone: r.customerPhone, email: r.customerEmail, name: r.customerName, subject: `${company?.name || "Restaurant"}: table booking`,
    text: `Hello ${r.customerName}, ${line} for ${r.partySize} on ${when(r.startTime)}.\n\n${company?.name || ""}`.trim(),
    idempotencyKey: `reservation-${r.id}-${event}`,
  });
}
const tell = (r: any, event: "RECEIVED" | "CONFIRMED" | "CANCELLED") =>
  void announce(r, event).catch((e) => console.warn("[reservation] Notice not sent:", e?.message || e));

export const RESERVATION_ACTIVE_STATUSES = ["PENDING", "CONFIRMED", "SEATED"] as const;
export const RESERVATION_VALID_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "SEATED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const;

export type ReservationStatus = (typeof RESERVATION_VALID_STATUSES)[number];

export function hasTimeOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date
): boolean {
  return aStart.getTime() < bEnd.getTime() && aEnd.getTime() > bStart.getTime();
}

export async function listReservations(
  companyId: string,
  filters?: { date?: string; status?: string; tableId?: string; branchId?: string }
) {
  const where: any = { companyId };
  if (filters?.branchId) {
    where.branchId = filters.branchId;
  }
  if (filters?.status && filters.status !== "ALL") {
    where.status = filters.status;
  }
  if (filters?.tableId) {
    where.tableId = filters.tableId;
  }
  if (filters?.date) {
    // The restaurant's own day, not the UTC one.
    const shift = DEFAULT_ORDER_POLICIES.timezoneOffsetMinutes * 60_000;
    const dayStart = new Date(new Date(`${filters.date}T00:00:00.000Z`).getTime() - shift);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60_000 - 1);
    if (!Number.isNaN(dayStart.getTime())) {
      where.startTime = { gte: dayStart, lte: dayEnd };
    }
  }

  return prisma.restaurantReservation.findMany({
    where,
    include: {
      table: {
        select: {
          id: true,
          tableNumber: true,
          name: true,
          capacity: true,
          status: true,
        },
      },
    },
    orderBy: { startTime: "asc" },
    take: 200,
  });
}

async function assertNoTableConflict(
  companyId: string,
  tableId: string,
  startTime: Date,
  endTime: Date,
  excludeReservationId?: string
) {
  const overlapping = await prisma.restaurantReservation.findFirst({
    where: {
      companyId,
      tableId,
      status: { in: [...RESERVATION_ACTIVE_STATUSES] },
      ...(excludeReservationId ? { id: { not: excludeReservationId } } : {}),
      startTime: { lt: endTime },
      endTime: { gt: startTime },
    },
    select: { id: true, customerName: true, startTime: true, endTime: true },
  });

  if (overlapping) {
    throw new ReservationError(
      `Table is already reserved for ${overlapping.customerName} during that time window.`
    );
  }
}

export async function createReservation(
  companyId: string,
  input: {
    branchId?: string | null;
    tableId?: string | null;
    customerName: string;
    customerPhone: string;
    customerEmail?: string | null;
    partySize: number;
    startTime: string | Date;
    durationMinutes?: number;
    status?: ReservationStatus;
    specialRequests?: string | null;
    notes?: string | null;
    createdBy?: string | null;
    autoAssignTable?: boolean;
  }
) {
  const partySize = Math.max(1, Number(input.partySize) || 1);
  const durationMinutes = Math.max(30, Math.min(480, Number(input.durationMinutes) || 90));
  const startTime = new Date(input.startTime);

  if (Number.isNaN(startTime.getTime())) {
    throw new ReservationError("Invalid reservation startTime");
  }

  const endTime = new Date(startTime.getTime() + durationMinutes * 60_000);
  let assignedTableId: string | null = input.tableId || null;

  if (assignedTableId) {
    const table = await prisma.restaurantTable.findFirst({
      where: { id: assignedTableId, companyId, isActive: true },
      select: { id: true, capacity: true, tableNumber: true },
    });
    if (!table) {
      throw new ReservationError("Selected table not found for this restaurant");
    }
    if (table.capacity < partySize) {
      throw new ReservationError(
        `Table ${table.tableNumber} capacity (${table.capacity}) is smaller than party size (${partySize})`
      );
    }
    await assertNoTableConflict(companyId, assignedTableId, startTime, endTime);
  } else if (input.autoAssignTable) {
    const candidateTables = await prisma.restaurantTable.findMany({
      where: { companyId, isActive: true, capacity: { gte: partySize } },
      orderBy: { capacity: "asc" },
      select: { id: true },
    });
    for (const candidate of candidateTables) {
      const conflict = await prisma.restaurantReservation.findFirst({
        where: {
          companyId,
          tableId: candidate.id,
          status: { in: [...RESERVATION_ACTIVE_STATUSES] },
          startTime: { lt: endTime },
          endTime: { gt: startTime },
        },
        select: { id: true },
      });
      if (!conflict) {
        assignedTableId = candidate.id;
        break;
      }
    }
  }

  const status: ReservationStatus =
    input.status && RESERVATION_VALID_STATUSES.includes(input.status)
      ? input.status
      : "PENDING";

  const created = await prisma.restaurantReservation.create({
    data: {
      companyId,
      branchId: input.branchId || null,
      tableId: assignedTableId,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      customerEmail: input.customerEmail?.trim() || null,
      partySize,
      startTime,
      endTime,
      durationMinutes,
      status,
      specialRequests: input.specialRequests?.trim() || null,
      notes: input.notes?.trim() || null,
      createdBy: input.createdBy || "SYSTEM",
    },
    include: {
      table: {
        select: { id: true, tableNumber: true, name: true, capacity: true, status: true },
      },
    },
  });
  tell(created, status === "CONFIRMED" ? "CONFIRMED" : "RECEIVED");
  return created;
}

export async function updateReservation(
  companyId: string,
  reservationId: string,
  patch: {
    status?: ReservationStatus;
    tableId?: string | null;
    notes?: string | null;
    partySize?: number;
  }
) {
  const existing = await prisma.restaurantReservation.findFirst({
    where: { id: reservationId, companyId },
  });
  if (!existing) {
    throw new ReservationError("Reservation not found for this restaurant");
  }

  if (patch.status && !RESERVATION_VALID_STATUSES.includes(patch.status)) {
    throw new ReservationError(`Invalid reservation status: ${patch.status}`);
  }

  const nextPartySize = patch.partySize ? Math.max(1, Number(patch.partySize)) : existing.partySize;
  const nextTableId = patch.tableId !== undefined ? patch.tableId : existing.tableId;
  const nextStatus = (patch.status || existing.status) as ReservationStatus;

  if (nextTableId && RESERVATION_ACTIVE_STATUSES.includes(nextStatus as any)) {
    const table = await prisma.restaurantTable.findFirst({
      where: { id: nextTableId, companyId, isActive: true },
      select: { id: true, capacity: true, tableNumber: true },
    });
    if (!table) {
      throw new ReservationError("Selected table not found");
    }
    if (table.capacity < nextPartySize) {
      throw new ReservationError(
        `Table ${table.tableNumber} capacity (${table.capacity}) is smaller than party size (${nextPartySize})`
      );
    }
    await assertNoTableConflict(
      companyId,
      nextTableId,
      existing.startTime,
      existing.endTime,
      existing.id
    );
  }

  const updated = await prisma.restaurantReservation.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      tableId: nextTableId,
      partySize: nextPartySize,
      ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
    },
    include: {
      table: {
        select: { id: true, tableNumber: true, name: true, capacity: true, status: true },
      },
    },
  });

  if (nextTableId) {
    if (nextStatus === "SEATED") {
      await prisma.restaurantTable
        .updateMany({
          where: { id: nextTableId, companyId },
          data: { status: "OCCUPIED" as any },
        })
        .catch(() => null);
    } else if (nextStatus === "COMPLETED" || nextStatus === "CANCELLED" || nextStatus === "NO_SHOW") {
      await prisma.restaurantTable
        .updateMany({
          where: { id: nextTableId, companyId, status: "RESERVED" as any },
          data: { status: "AVAILABLE" as any },
        })
        .catch(() => null);
    }
  }

  if (existing.status !== nextStatus && (nextStatus === "CONFIRMED" || nextStatus === "CANCELLED")) tell(updated, nextStatus);
  return updated;
}
