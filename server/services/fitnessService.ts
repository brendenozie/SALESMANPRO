import { ownsRecords, writableFields } from "@/lib/auth/tenantRecords";
import prisma from "@/server/db/prismadb";
import {
  Prisma,
  EquipmentCondition,
  EquipmentStatus,
  MaintenanceStatus,
  MembershipInterval,
  FitnessMembershipStatus,
  EntitlementTargetType,
  EntitlementSource,
  EntitlementStatus,
  CheckInStatus,
  CheckInMethod,
} from "@prisma/client";
import { cacheDel } from "@/lib/cache";
import { isUnset } from "@/lib/isUnset";
import { contactOf, findMember, memberWhere, refreshMemberSummary } from "@/lib/fitness/members";
import { notifyFitnessTeam, queueFitnessUpdate, sendFitnessUpdates, sendSoon } from "@/lib/fitness/notifications";
import { listIncome, sumIncome } from "@/lib/fitness/reports";
import {
  addDays, currentWhere, DAY, FITNESS_BOOKING, FitnessError, formatDay, formatMoney, formatWhen, GRACE_DAYS, historyEntry, historyOf, HOLD_MINUTES, HOLDS_PLACE, isCurrent,
  money, moneyOf, OPEN_BOOKING, pastWhere, refundToSettle, SYSTEM, type Actor, type FitnessBookingType,
} from "@/lib/fitness/rules";
import { runBalanceTransaction } from "@/lib/payments/ledgerService";
import { deliverToCustomer } from "@/lib/services/bookingNotifier";
import { withBookingDays } from "@/lib/services/dayGuard";

/**
 * Resolves a company by either its ObjectId or its URL slug
 */
export async function resolveCompany(identifier: string) {
  if (!identifier) return null;
  // If 24-char hex string, could be ObjectId
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(identifier);
  if (isObjectId) {
    const comp = await prisma.company.findUnique({
      where: { id: identifier },
      select: { id: true, name: true, slug: true },
    });
    if (comp) return comp;
  }
  return await prisma.company.findUnique({
    where: { slug: identifier },
    select: { id: true, name: true, slug: true },
  });
}

// ==========================================
// 1. EQUIPMENT & MAINTENANCE MANAGEMENT
// ==========================================

export async function listEquipment(companyId: string, filter?: { locationId?: string; status?: EquipmentStatus; category?: string }) {
  const where: any = { companyId };
  if (filter?.locationId) where.locationId = filter.locationId;
  if (filter?.status) where.status = filter.status;
  if (filter?.category) where.category = filter.category;

  return await prisma.equipment.findMany({
    where,
    include: {
      location: { select: { id: true, name: true } },
      maintenanceLogs: {
        orderBy: { maintenanceDate: "desc" },
        take: 3,
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function createEquipment(companyId: string, data: {
  name: string;
  category: string;
  locationId?: string;
  roomOrArea?: string;
  serialNumber?: string;
  purchaseDate?: Date | string;
  purchaseCost?: number;
  condition?: EquipmentCondition;
  status?: EquipmentStatus;
  notes?: string;
  imageUrl?: string;
}) {
  if (!(await ownsRecords(companyId, "location", data.locationId))) throw new Error("Location not found for this company");
  return await prisma.equipment.create({
    data: {
      companyId,
      name: data.name,
      category: data.category,
      locationId: data.locationId || null,
      roomOrArea: data.roomOrArea || null,
      serialNumber: data.serialNumber || null,
      purchaseDate: data.purchaseDate ? new Date(data.purchaseDate) : null,
      purchaseCost: data.purchaseCost ?? 0,
      condition: data.condition || EquipmentCondition.GOOD,
      status: data.status || EquipmentStatus.AVAILABLE,
      notes: data.notes || null,
      imageUrl: data.imageUrl || null,
    },
    include: {
      location: { select: { id: true, name: true } },
    },
  });
}

export async function updateEquipment(id: string, companyId: string, data: Partial<{
  name: string;
  category: string;
  locationId: string | null;
  roomOrArea: string | null;
  serialNumber: string | null;
  purchaseDate: Date | string | null;
  purchaseCost: number;
  condition: EquipmentCondition;
  status: EquipmentStatus;
  lastMaintenance: Date | string | null;
  nextMaintenance: Date | string | null;
  notes: string | null;
  imageUrl: string | null;
}>) {
  const existing = await prisma.equipment.findFirst({
    where: { id, companyId },
    select: { id: true },
  });
  if (!existing) {
    throw new Error("Equipment not found for this company");
  }

  if (!(await ownsRecords(companyId, "location", data.locationId))) throw new Error("Location not found for this company");
  // The body comes straight from the request: never let it move the record to another company.
  const updateData = writableFields("equipment", data, ["locationId"]);
  if (data.purchaseDate !== undefined) updateData.purchaseDate = data.purchaseDate ? new Date(data.purchaseDate) : null;
  if (data.lastMaintenance !== undefined) updateData.lastMaintenance = data.lastMaintenance ? new Date(data.lastMaintenance) : null;
  if (data.nextMaintenance !== undefined) updateData.nextMaintenance = data.nextMaintenance ? new Date(data.nextMaintenance) : null;

  return await prisma.equipment.update({
    where: { id },
    data: updateData,
  });
}

export async function recordMaintenance(companyId: string, data: {
  equipmentId: string;
  title: string;
  description?: string;
  status?: MaintenanceStatus;
  technicianName?: string;
  vendorName?: string;
  cost?: number;
  maintenanceDate?: Date | string;
  nextScheduledDate?: Date | string;
  notes?: string;
}) {
  if (!data.equipmentId || !(await ownsRecords(companyId, "equipment", data.equipmentId))) throw new FitnessError("Equipment not found for this company", 404);
  const maintDate = data.maintenanceDate ? new Date(data.maintenanceDate) : new Date();
  const nextDate = data.nextScheduledDate ? new Date(data.nextScheduledDate) : null;

  const log = await prisma.equipmentMaintenance.create({
    data: {
      companyId,
      equipmentId: data.equipmentId,
      title: data.title,
      description: data.description || null,
      status: data.status || MaintenanceStatus.SCHEDULED,
      technicianName: data.technicianName || null,
      vendorName: data.vendorName || null,
      cost: data.cost ?? 0,
      maintenanceDate: maintDate,
      nextScheduledDate: nextDate,
      notes: data.notes || null,
    },
  });

  // Update equipment's last and next maintenance dates
  await prisma.equipment.update({
    where: { id: data.equipmentId },
    data: {
      lastMaintenance: maintDate,
      nextMaintenance: nextDate,
      status: data.status === MaintenanceStatus.IN_PROGRESS ? EquipmentStatus.MAINTENANCE : undefined,
    },
  });

  return log;
}

// ==========================================
// 2. MEMBERSHIP PLANS & CONSUMER MEMBERSHIPS
// ==========================================

export async function listMembershipPlans(companyId: string, onlyActive = true) {
  return await prisma.membershipPlan.findMany({
    where: {
      companyId,
      ...(onlyActive ? { isActive: true } : {}),
    },
    orderBy: { price: "asc" },
  });
}

export async function createMembershipPlan(companyId: string, data: {
  name: string;
  description?: string;
  price: number;
  interval?: MembershipInterval;
  durationDays?: number;
  hasGymAccess?: boolean;
  hasClassAccess?: boolean;
  hasDigitalAccess?: boolean;
  allowedLocationIds?: string[];
  features?: string[];
  planType?: string;
  totalCredits?: number | null;
}) {
  return await prisma.membershipPlan.create({
    data: {
      companyId,
      name: data.name,
      description: data.description || null,
      price: data.price,
      interval: data.interval || MembershipInterval.MONTHLY,
      durationDays: data.durationDays ?? 30,
      hasGymAccess: data.hasGymAccess ?? true,
      hasClassAccess: data.hasClassAccess ?? true,
      hasDigitalAccess: data.hasDigitalAccess ?? true,
      allowedLocationIds: data.allowedLocationIds || [],
      features: data.features || [],
      planType: data.planType || "TIME_BASED",
      totalCredits: data.planType === "CREDIT_PACK" ? (data.totalCredits ?? 10) : null,
    },
  });
}

type Tx = Prisma.TransactionClient;
const MEMBER_CARD = { id: true, userId: true, user: { select: { name: true, email: true } } } as const;

/**
 * One paid (or granted) period on a membership: starts it, extends it, or starts it again after it ran out.
 * The only place dates and credits are given out. Returns the membership after the change.
 */
export async function givePeriod(tx: Tx, membershipId: string, actor: Actor, options: { note?: string; startDate?: Date; extra?: Record<string, any> } = {}) {
  const m = await tx.fitnessMembership.findUniqueOrThrow({ where: { id: membershipId }, include: { plan: true } });
  const now = options.startDate || new Date();
  const running = isCurrent(m) || (m.status === "SUSPENDED" && m.endDate > new Date());
  // Renewing early adds to the time left. Someone in the grace period has already used those days.
  const from = running ? m.endDate : now;
  const endDate = addDays(from, m.plan.durationDays || 30);
  const pack = m.plan.planType === "CREDIT_PACK";
  const after = await tx.fitnessMembership.update({
    where: { id: m.id },
    data: {
      ...(running ? {} : { startDate: now }),
      endDate,
      status: m.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
      gracePeriodEndsAt: null,
      ...(pack ? { remainingCredits: (running ? m.remainingCredits || 0 : 0) + (m.plan.totalCredits ?? 10) } : {}),
      history: [...historyOf(m), historyEntry(actor, running ? "RENEWED" : "ACTIVATED", options.note || `Until ${formatDay(endDate)}`)] as any,
      ...options.extra,
    },
    include: { plan: true, consumer: { select: MEMBER_CARD } },
  });
  if (m.plan.hasDigitalAccess && after.status === "ACTIVE") {
    const link = { companyId: m.companyId, source: EntitlementSource.MEMBERSHIP, sourceRefId: m.id };
    const known = await tx.fitnessEntitlement.findFirst({ where: link, select: { id: true } });
    if (known) await tx.fitnessEntitlement.update({ where: { id: known.id }, data: { status: EntitlementStatus.ACTIVE, validUntil: endDate } });
    else {
      await tx.fitnessEntitlement.create({
        data: { ...link, consumerId: m.consumerId, targetType: EntitlementTargetType.GENERAL_DIGITAL, targetId: `membership_${m.id}`, validFrom: after.startDate, validUntil: endDate, status: EntitlementStatus.ACTIVE },
      });
    }
  }
  return { after, renewed: running };
}

const periodMessage = (m: { plan: { name: string }; endDate: Date }, renewed: boolean) =>
  renewed ? `your ${m.plan.name} membership has been renewed until ${formatDay(m.endDate)}.` : `your ${m.plan.name} membership is active until ${formatDay(m.endDate)}. Your entry code is in your account.`;

/** After a membership changed: summary, message to the member, notice to the team. */
export async function announceMembership(m: { id: string; companyId: string; consumerId: string }, notice?: Omit<Parameters<typeof notifyFitnessTeam>[0], "companyId" | "page" | "id">) {
  await refreshMemberSummary(m.companyId, m.consumerId).catch(() => {});
  await cacheDel(`admin:fitness-clients:${m.companyId}*`).catch(() => {});
  sendSoon("membership", m.id);
  if (notice) void notifyFitnessTeam({ ...notice, companyId: m.companyId, page: "fitness-memberships", id: m.id });
}

/**
 * A membership given at the desk, by a POS sale or as a gift. Website purchases start in lib/fitness/payments.ts.
 * With `orderId` the money is on that order; repeating the call for the same order changes nothing.
 */
export async function createConsumerMembership(companyId: string, data: {
  consumerId: string;
  planId: string;
  startDate?: Date | string;
  orderId?: string;
  notes?: string;
  autoRenew?: boolean;
  /** No money is owed for it. */
  complimentary?: boolean;
  actor?: Actor;
}) {
  const plan = await prisma.membershipPlan.findFirst({ where: { id: data.planId, companyId } });
  if (!plan) throw new FitnessError("Membership plan not found for this company", 404);
  const consumer = await findMember(companyId, data.consumerId);
  if (!consumer) throw new FitnessError("Member not found for this company", 404);
  const startDate = data.startDate ? new Date(data.startDate) : undefined;
  if (startDate && Number.isNaN(startDate.getTime())) throw new FitnessError("Enter a valid start date.");
  const actor = data.actor || SYSTEM;

  const { after, renewed, repeated } = await runBalanceTransaction(async (tx) => {
    // Written first, so two requests for one person take turns.
    await tx.consumer.update({ where: { id: consumer.id }, data: { lastActive: new Date() } });
    const include = { plan: true, consumer: { select: MEMBER_CARD } };
    if (data.orderId) {
      const known = await tx.fitnessMembership.findFirst({ where: { companyId, orderId: data.orderId, planId: plan.id }, include });
      if (known) return { after: known, renewed: false, repeated: true };
    }
    const billed = data.orderId ? null : data.complimentary ? 0 : plan.price;
    const active = await tx.fitnessMembership.findFirst({ where: { companyId, consumerId: consumer.id, planId: plan.id, ...currentWhere() } });
    let membershipId = active?.id;
    if (active && !data.orderId) throw new FitnessError("Member already has an active membership on this plan", 409);
    if (!active) {
      const created = await tx.fitnessMembership.create({
        data: {
          companyId, consumerId: consumer.id, planId: plan.id, startDate: startDate || new Date(), endDate: startDate || new Date(), status: "PENDING",
          orderId: data.orderId || null, notes: data.notes || null, autoRenew: data.autoRenew ?? false, price: billed, history: [historyEntry(actor, "CREATED", data.notes)] as any,
        },
      });
      membershipId = created.id;
    }
    const given = await givePeriod(tx, membershipId!, actor, { startDate, extra: data.orderId ? { orderId: data.orderId } : {} });
    const told = await tx.fitnessMembership.update({ where: { id: membershipId! }, data: queueFitnessUpdate(given.after, "ACTIVATED", periodMessage(given.after, given.renewed)), include });
    return { after: told, renewed: given.renewed, repeated: false };
  });
  if (!repeated) {
    await announceMembership(after, {
      title: renewed ? `Membership renewed: ${plan.name}` : `New member: ${after.consumer?.user?.name || plan.name}`,
      message: `${after.consumer?.user?.name || "A member"} is on ${plan.name} until ${formatDay(after.endDate)}.`,
      key: `fitness-membership-${after.id}-${after.endDate.getTime()}`, excludeUserId: actor.id,
    });
  }
  return after;
}

/** Another period, sold at the desk. The amount is added to what the member owes. */
export async function renewMembership(companyId: string, membershipId: string, actor: Actor, options: { complimentary?: boolean } = {}) {
  const { after } = await runBalanceTransaction(async (tx) => {
    const m = await tx.fitnessMembership.findFirst({ where: { id: membershipId, companyId }, include: { plan: true } });
    if (!m) throw new FitnessError("Membership not found for this company", 404);
    if (m.status === "SUSPENDED") throw new FitnessError("Reactivate this membership before renewing it.", 409);
    if (m.status === "PENDING") throw new FitnessError("This membership has not started. Record its payment instead.", 409);
    const billed = options.complimentary ? 0 : m.plan.price;
    const given = await givePeriod(tx, m.id, actor, { extra: { price: money((m.price ?? m.amountPaid ?? 0) + billed) } });
    await tx.fitnessMembership.update({ where: { id: m.id }, data: queueFitnessUpdate(given.after, "RENEWED", periodMessage(given.after, true)) });
    return given;
  });
  await announceMembership(after);
  return after;
}

const NEXT_STATUS: Record<string, FitnessMembershipStatus[]> = {
  PENDING: ["ACTIVE", "CANCELLED"],
  ACTIVE: ["SUSPENDED", "CANCELLED", "EXPIRED"],
  SUSPENDED: ["ACTIVE", "CANCELLED"],
  EXPIRED: ["ACTIVE", "CANCELLED"],
  CANCELLED: ["ACTIVE"],
};

export async function updateMembershipStatus(
  companyId: string,
  membershipId: string,
  data: {
    status?: FitnessMembershipStatus;
    endDate?: Date | string;
    notes?: string;
    reason?: string;
    autoRenew?: boolean;
    actor?: Actor;
  }
) {
  const actor = data.actor || SYSTEM;
  const newEnd = data.endDate ? new Date(data.endDate) : null;
  if (newEnd && Number.isNaN(newEnd.getTime())) throw new FitnessError("Enter a valid end date.");

  const { updated, changed } = await runBalanceTransaction(async (tx) => {
    const existing = await tx.fitnessMembership.findFirst({ where: { id: membershipId, companyId }, include: { plan: true } });
    if (!existing) throw new FitnessError("Membership not found for this company", 404);
    const include = { plan: true, consumer: { select: MEMBER_CARD } };
    const from = existing.status;
    const to = data.status && data.status !== from ? data.status : null;
    if (to && !NEXT_STATUS[from]?.includes(to)) throw new FitnessError(`A ${from.toLowerCase()} membership cannot become ${to.toLowerCase()}.`, 409);

    const change: any = {};
    if (newEnd) change.endDate = newEnd;
    if (data.notes !== undefined) change.notes = data.notes;
    if (data.autoRenew !== undefined) change.autoRenew = data.autoRenew;
    let message = "";
    const plan = existing.plan.name;
    if (to === "ACTIVE" && from === "PENDING") {
      // Started without waiting for the money, which stays owed.
      await givePeriod(tx, existing.id, actor, { note: "Started by staff", extra: { price: existing.orderId ? null : existing.plan.price } });
      message = `your ${plan} membership is active.`;
    } else if (to) {
      change.status = to;
      change.frozenAt = to === "SUSPENDED" ? new Date() : null;
      if (to === "ACTIVE" && from === "SUSPENDED" && existing.frozenAt && !newEnd) {
        // The days that were left when it was frozen are still left.
        change.endDate = new Date(existing.endDate.getTime() + Math.max(0, Date.now() - existing.frozenAt.getTime()));
      }
      if (to === "ACTIVE" && (change.endDate || existing.endDate) < new Date()) {
        throw new FitnessError("This membership has run out. Renew it, or give it a new end date.", 409);
      }
      if (to === "CANCELLED" || to === "EXPIRED") Object.assign(change, { gracePeriodEndsAt: null, autoRenew: false });
      message = {
        ACTIVE: `your ${plan} membership is active again until ${formatDay(change.endDate || existing.endDate)}.`,
        SUSPENDED: `your ${plan} membership is paused. The days you have left are kept.`,
        CANCELLED: `your ${plan} membership has been cancelled.${data.reason ? ` ${data.reason}` : ""}`,
        EXPIRED: `your ${plan} membership has ended. Renew it to keep coming.`,
        PENDING: "",
      }[to];
    }
    if (to || newEnd) {
      const latest = await tx.fitnessMembership.findUniqueOrThrow({ where: { id: existing.id } });
      change.history = [...historyOf(latest), historyEntry(actor, to || "END_DATE_CHANGED", data.reason || (newEnd ? `Until ${formatDay(newEnd)}` : undefined))];
      if (message) Object.assign(change, queueFitnessUpdate(latest, to!, message));
    }
    const updated = await tx.fitnessMembership.update({ where: { id: existing.id }, data: change, include });

    // Digital access follows the membership.
    const link = { companyId, source: EntitlementSource.MEMBERSHIP, sourceRefId: membershipId };
    if (updated.status === "ACTIVE") await tx.fitnessEntitlement.updateMany({ where: link, data: { status: EntitlementStatus.ACTIVE, validUntil: updated.endDate } });
    else {
      await tx.fitnessEntitlement.updateMany({
        where: { ...link, status: EntitlementStatus.ACTIVE },
        data: { status: updated.status === "EXPIRED" ? EntitlementStatus.EXPIRED : EntitlementStatus.REVOKED },
      });
    }
    return { updated, changed: Boolean(to) };
  });
  await announceMembership(updated, changed && updated.status === "CANCELLED" ? {
    title: `Membership cancelled: ${updated.consumer?.user?.name || updated.plan.name}`, message: `${updated.plan.name}.${data.reason ? ` ${data.reason}` : ""}`,
    key: `fitness-cancel-${updated.id}-${updated.updatedAt.getTime()}`, excludeUserId: actor.id,
  } : undefined);
  return updated;
}

// ==========================================
// 3. AUTHORITATIVE GYM CHECK-IN & ATTENDANCE
// ==========================================

const DENIED: Record<string, string> = {
  DENIED_NO_MEMBERSHIP: "No membership with gym access.",
  DENIED_EXPIRED: "The membership has run out.",
  DENIED_SUSPENDED: "The membership is paused.",
  DENIED_WRONG_LOCATION: "The membership does not cover this branch.",
};

export async function performGymCheckIn(companyId: string, data: {
  consumerId: string;
  locationId?: string;
  method?: CheckInMethod;
  notes?: string;
}) {
  if (data.locationId && !(await ownsRecords(companyId, "location", data.locationId))) throw new FitnessError("Location not found for this company", 404);
  return runBalanceTransaction(async (tx) => {
    const now = new Date();
    // Written first, so a double tap at the kiosk takes turns.
    await tx.consumer.update({ where: { id: data.consumerId }, data: { lastActive: now } });
    const include = {
      consumer: { select: { id: true, user: { select: { name: true, email: true, phone: true } } } },
      location: { select: { id: true, name: true } },
    };
    const justNow = await tx.gymCheckIn.findFirst({
      where: { companyId, consumerId: data.consumerId, status: "SUCCESS", checkInTime: { gte: new Date(now.getTime() - 2 * 60_000) } },
      include: { ...include, membership: { select: { remainingCredits: true } } },
    });
    if (justNow) return { success: true, checkIn: justNow, status: justNow.status, remainingCredits: justNow.membership?.remainingCredits ?? null, message: "Already checked in" };

    const memberships = await tx.fitnessMembership.findMany({ where: { companyId, consumerId: data.consumerId, status: { not: "PENDING" } }, include: { plan: true }, orderBy: { endDate: "desc" }, take: 50 });
    const verdict = (m: (typeof memberships)[number]): CheckInStatus => {
      if (m.status === "SUSPENDED") return CheckInStatus.DENIED_SUSPENDED;
      if (!isCurrent(m, now)) return CheckInStatus.DENIED_EXPIRED;
      if (!m.plan.hasGymAccess) return CheckInStatus.DENIED_NO_MEMBERSHIP;
      if (data.locationId && m.plan.allowedLocationIds.length > 0 && !m.plan.allowedLocationIds.includes(data.locationId)) return CheckInStatus.DENIED_WRONG_LOCATION;
      if (m.plan.planType === "CREDIT_PACK" && (m.remainingCredits ?? 0) <= 0) return CheckInStatus.DENIED_EXPIRED;
      return CheckInStatus.SUCCESS;
    };
    const judged = memberships.map((m) => ({ m, status: verdict(m) }));
    const granted = judged.filter((j) => j.status === "SUCCESS");
    // Someone with an unlimited plan does not spend a credit from their pack.
    let best = granted.find((j) => j.m.plan.planType !== "CREDIT_PACK") || granted[0] || judged[0];

    // A class booked with a credit has paid for today's visit already, also when it was the last one.
    const dayStart = new Date(now.getTime() - 12 * 3_600_000);
    const prepaid = await tx.booking.findFirst({
      where: { companyId, consumerId: data.consumerId, creditUsed: true, status: { in: ["CONFIRMED", "ATTENDED"] }, startTime: { gte: dayStart, lte: new Date(now.getTime() + 12 * 3_600_000) } },
      select: { membershipId: true },
    });
    const prepaidBy = prepaid && judged.find((j) => j.m.id === prepaid.membershipId && isCurrent(j.m, now));
    if (prepaidBy && best?.status !== "SUCCESS") best = { m: prepaidBy.m, status: CheckInStatus.SUCCESS };
    const status = best?.status ?? CheckInStatus.DENIED_NO_MEMBERSHIP;

    let remainingCredits = best?.m.remainingCredits ?? null;
    if (status === "SUCCESS" && best!.m.plan.planType === "CREDIT_PACK" && !prepaid) {
      remainingCredits = (await tx.fitnessMembership.update({ where: { id: best!.m.id }, data: { remainingCredits: { decrement: 1 } }, select: { remainingCredits: true } })).remainingCredits;
    }
    const checkIn = await tx.gymCheckIn.create({
      data: {
        companyId, consumerId: data.consumerId, locationId: data.locationId || null, membershipId: best?.m.id || null, status,
        method: data.method || CheckInMethod.MANUAL_STAFF, checkInTime: now, notes: data.notes || (status === "SUCCESS" ? "Verified check-in" : `Denied: ${DENIED[status]}`),
      },
      include,
    });
    return { success: status === "SUCCESS", checkIn, status, remainingCredits, message: status === "SUCCESS" ? "Check-in successful" : `Check-in denied: ${DENIED[status]}` };
  });
}

  // ==========================================
  // 4. SERVER-SIDE ACCESS ENTITLEMENTS VERIFICATION
  // ==========================================

  export async function verifyEntitlement(companyId: string, consumerId: string, target: {
    targetType: "COURSE" | "PROGRAM" | "CLASS" | "TRAINING_PLAN" | "GENERAL_DIGITAL";
    targetId: string;
  }) {
    if (!consumerId) return { hasAccess: false, reason: "UNAUTHENTICATED" };

    const now = new Date();

    // 1. Check direct active entitlement for this specific target
    const directEntitlement = await prisma.fitnessEntitlement.findFirst({
      where: {
        companyId,
        consumerId,
        targetType: target.targetType,
        targetId: target.targetId,
        status: EntitlementStatus.ACTIVE,
        validFrom: { lte: now },
        OR: [
          { validUntil: { isSet: false } },
          { validUntil: null },
          { validUntil: { gte: now } },
        ],
      },
    });

    if (directEntitlement) {
      return { hasAccess: true, source: directEntitlement.source, entitlementId: directEntitlement.id };
    }

    // 2. Check general digital entitlement via active membership
    const generalEntitlement = await prisma.fitnessEntitlement.findFirst({
      where: {
        companyId,
        consumerId,
        targetType: EntitlementTargetType.GENERAL_DIGITAL,
        status: EntitlementStatus.ACTIVE,
        validFrom: { lte: now },
        OR: [
          { validUntil: { isSet: false } },
          { validUntil: null },
          { validUntil: { gte: now } },
        ],
      },
    });

    if (generalEntitlement) {
      return { hasAccess: true, source: EntitlementSource.MEMBERSHIP, entitlementId: generalEntitlement.id };
    }

    // 3. Bought on its own: the enrolment is the receipt
    if (target.targetType === "COURSE") {
      const person = await prisma.consumer.findUnique({ where: { id: consumerId }, select: { userId: true } });
      const enrolled = await prisma.courseEnrollment.findFirst({
        where: { companyId, courseId: target.targetId, status: { in: ["ENROLLED", "COMPLETED"] }, OR: [{ consumerId }, ...(person ? [{ userId: person.userId }] : [])] },
        select: { id: true },
      });
      if (enrolled) return { hasAccess: true, source: EntitlementSource.PURCHASE, entitlementId: enrolled.id };
    }

    // 4. Fallback: check if target course is marked FREE
    if (target.targetType === "COURSE") {
      const course = await prisma.course.findFirst({
        where: { id: target.targetId, companyId },
        select: { price: true },
      });
      if (course && (course.price === null || course.price === 0)) {
        return { hasAccess: true, source: "FREE_CONTENT" };
      }
    }

    return { hasAccess: false, reason: "NO_ACTIVE_ENTITLEMENT" };
  }

  // ==========================================
  // 5. FITNESS METRICS & AGGREGATE REPORTS
  // ==========================================

export async function getFitnessReportData(companyId: string, period = "last30days") {
  const now = new Date();
  const from = periodStart(period, now);
  const range = { gte: from, lte: now };
  const booked = { companyId, ...FITNESS_BOOKING, startTime: range, status: { in: [...HOLDS_PLACE] } };

  const [income, totalMembers, activeMembers, newMembers, checkInsCount, totalBookings, attended, missed, topClass, topTrainer, equipmentRequiringMaint] = await Promise.all([
    listIncome(companyId, from, now),
    prisma.consumer.count({ where: memberWhere(companyId) }),
    prisma.fitnessMembership.count({ where: { companyId, ...currentWhere(now) } }),
    prisma.fitnessMembership.count({ where: { companyId, startDate: range, status: { not: "PENDING" } } }),
    prisma.gymCheckIn.count({ where: { companyId, status: "SUCCESS", checkInTime: range } }),
    prisma.booking.count({ where: booked }),
    prisma.booking.count({ where: { ...booked, status: { in: ["ATTENDED", "COMPLETED"] } } }),
    prisma.booking.count({ where: { ...booked, status: "NO_SHOW" } }),
    prisma.booking.groupBy({ by: ["title"], where: { ...booked, bookingType: "CLASS" }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 1 }),
    prisma.booking.groupBy({ by: ["educatorId"], where: { ...booked, educatorId: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 1 }),
    prisma.equipment.count({ where: { companyId, status: { in: [EquipmentStatus.MAINTENANCE, EquipmentStatus.OUT_OF_SERVICE] } } }),
  ]);
  const trainer = topTrainer[0]?.educatorId
    ? await prisma.educator.findUnique({ where: { id: topTrainer[0].educatorId }, select: { user: { select: { name: true } } } })
    : null;
  // Of the sessions whose attendance was recorded, how many people came.
  const attendanceRate = attended + missed > 0 ? Math.round((attended / (attended + missed)) * 100) : 0;
  return {
    period, income, totalRevenue: sumIncome(income), totalMembers, activeMembers, newMembers, attendanceRate, classAttendanceRate: attendanceRate, checkInsCount, totalBookings,
    topPerformingClass: topClass[0]?.title || "None yet", mostBookedTrainer: trainer?.user?.name || "None yet", equipmentRequiringMaint,
  };
}

export function periodStart(period: string, now = new Date()) {
  if (period === "alltime") return new Date(0);
  if (period === "lastyear") return new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
  return addDays(now, period === "last7days" ? -7 : -30);
}

export async function getFitnessDashboardMetrics(companyId: string) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [totalMembers, activeMembers, newMembersToday, income, company, classes, recent] = await Promise.all([
    prisma.consumer.count({ where: memberWhere(companyId) }),
    prisma.fitnessMembership.count({ where: { companyId, ...currentWhere(now) } }),
    prisma.fitnessMembership.count({ where: { companyId, startDate: { gte: todayStart }, status: { not: "PENDING" } } }),
    listIncome(companyId, todayStart, now),
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }),
    listClassSchedules(companyId, { upcomingOnly: true, take: 5 }),
    prisma.gymCheckIn.findMany({ where: { companyId }, include: { consumer: { select: { user: { select: { name: true } } } }, location: { select: { name: true } } }, orderBy: { checkInTime: "desc" }, take: 5 }),
  ]);
  return {
    totalMembers, activeMembers, newMembersToday, revenueToday: sumIncome(income), currency: company?.currency || "KES",
    upcomingClasses: classes.map((c) => ({ name: c.title, instructor: c.educator?.user?.name || "No trainer yet", time: formatWhen(c.startTime), booked: `${c.bookedCount} of ${c.maxCapacity}` })),
    recentActivities: recent.map((ci) => ({
      type: ci.status === "SUCCESS" ? "Check-in" : "Refused",
      description: `${ci.consumer?.user?.name || "Member"}${ci.location?.name ? ` at ${ci.location.name}` : ""}${ci.status === "SUCCESS" ? "" : `: ${DENIED[ci.status] || ci.status}`}`,
      timestamp: formatWhen(ci.checkInTime),
    })),
  };
}

/** Tells members whose membership is about to end, once for each end date. */
export async function dispatchExpiringMembershipReminders(companyId: string, daysAhead = 7) {
  const now = new Date();
  const expiring = await prisma.fitnessMembership.findMany({
    where: { companyId, status: "ACTIVE", endDate: { gte: now, lte: addDays(now, Math.min(60, Math.max(1, daysAhead || 7))) } },
    include: { plan: { select: { name: true, durationDays: true } } },
  });
  let sentCount = 0;
  for (const m of expiring) {
    // A day pass is always about to end. Nobody needs telling.
    if (m.plan.durationDays < 5) continue;
    const update = queueFitnessUpdate(m, `EXPIRING:${m.endDate.toISOString().slice(0, 10)}`, `your ${m.plan.name} membership ends on ${formatDay(m.endDate)}. Renew it from your account to keep coming.`);
    if (!update.customerUpdates) continue;
    await prisma.fitnessMembership.update({ where: { id: m.id }, data: update });
    const { sent } = await sendFitnessUpdates("membership", m.id);
    if (sent > 0) sentCount += 1;
  }
  return { checked: expiring.length, sentCount };
}

// ==========================================
// 6. AUTOMATED EXPIRATION & GRACE RECOVERY
// ==========================================

export async function expirePastDueMemberships(companyId?: string) {
  const dueList = await prisma.fitnessMembership.findMany({ where: { ...pastWhere(), ...(companyId ? { companyId } : {}) }, select: { id: true, companyId: true }, take: 500 });
  let expiredCount = 0;
  for (const m of dueList) {
    await updateMembershipStatus(m.companyId, m.id, { status: "EXPIRED" }).then(() => expiredCount++, (err) => console.warn("[FITNESS_EXPIRY]", m.id, err?.message));
  }
  // Someone who started to buy a membership and never paid.
  const abandoned = await prisma.fitnessMembership.findMany({
    where: { status: "PENDING", updatedAt: { lt: addDays(new Date(), -2) }, AND: isUnset("orderId"), ...(companyId ? { companyId } : {}) }, select: { id: true, companyId: true, history: true }, take: 500,
  });
  for (const m of abandoned) {
    await prisma.fitnessMembership.update({ where: { id: m.id }, data: { status: "CANCELLED", history: [...historyOf(m), historyEntry(SYSTEM, "CANCELLED", "Payment was not completed")] as any } });
  }
  return { checked: dueList.length, expiredCount };
}

/**
 * Members who chose to renew automatically get an M-Pesa prompt the day before the end, and three days of grace.
 * The membership is extended when the payment is confirmed, never here.
 */
export async function processAutoRenewMemberships(companyId?: string) {
  const now = new Date();
  const due = await prisma.fitnessMembership.findMany({
    where: { status: "ACTIVE", autoRenew: true, endDate: { gte: now, lte: addDays(now, 1) }, AND: isUnset("gracePeriodEndsAt"), ...(companyId ? { companyId } : {}) },
    include: { plan: true, consumer: { select: { userId: true } } },
    take: 200,
  });
  let billedCount = 0;
  for (const m of due) {
    if (m.plan.price <= 0) continue;
    const graceEnd = addDays(m.endDate, GRACE_DAYS);
    const claimed = await prisma.fitnessMembership.updateMany({ where: { id: m.id, endDate: m.endDate, AND: isUnset("gracePeriodEndsAt") }, data: { gracePeriodEndsAt: graceEnd } });
    if (!claimed.count) continue;
    const person = await contactOf(m.consumer?.userId);
    let prompted = false;
    if (person?.phone) {
      const { startFitnessPayment } = await import("@/lib/fitness/payments");
      prompted = await startFitnessPayment({ companyId: m.companyId, kind: "membership", id: m.id, purpose: "RENEWAL", method: "MPESA", phone: person.phone, returnUrl: "" }).then(() => true, () => false);
    }
    const latest = await prisma.fitnessMembership.findUnique({ where: { id: m.id }, select: { customerUpdates: true } });
    await prisma.fitnessMembership.update({
      where: { id: m.id },
      data: queueFitnessUpdate(latest || {}, `RENEWAL_DUE:${m.endDate.toISOString().slice(0, 10)}`,
        `your ${m.plan.name} membership is due for renewal: ${formatMoney(m.currency, m.plan.price)}. ${prompted ? "Enter your M-Pesa PIN on your phone, or pay" : "Pay"} from your account before ${formatDay(graceEnd)}.`),
    });
    sendSoon("membership", m.id);
    billedCount += 1;
  }
  return { checked: due.length, billedCount };
}

// ==========================================
// 7. CLASS CAPACITY, WAITLISTS & ATTENDANCE
// ==========================================

const CLASS_INCLUDE = {
  educator: { select: { id: true, userId: true, specialty: true, photoUrl: true, user: { select: { name: true } } } },
  location: { select: { id: true, name: true } },
} as const;

export async function listClassSchedules(companyId: string, options?: { from?: Date; upcomingOnly?: boolean; scope?: Record<string, any>; includeCancelled?: boolean; take?: number }) {
  const schedules = await prisma.fitnessClassSchedule.findMany({
    where: {
      companyId,
      ...(options?.includeCancelled ? {} : { isCancelled: false }),
      ...(options?.upcomingOnly ? { endTime: { gte: options.from || new Date() } } : options?.from ? { startTime: { gte: options.from } } : {}),
      ...options?.scope,
    },
    include: CLASS_INCLUDE,
    orderBy: { startTime: options?.upcomingOnly ? "asc" : "desc" },
    take: options?.take || 200,
  });
  // Always in time order, but when there are too many, the latest ones.
  if (!options?.upcomingOnly) schedules.reverse();
  return schedules.map((s) => ({ ...s, spotsLeft: Math.max(0, s.maxCapacity - s.bookedCount), isFull: s.bookedCount >= s.maxCapacity }));
}

/** A trainer leads one thing at a time: a class, or a personal session. */
async function assertTrainerFree(tx: Tx, companyId: string, educatorId: string, start: Date, end: Date, except: { scheduleId?: string; bookingId?: string } = {}) {
  const overlap = { startTime: { lt: end }, endTime: { gt: start } };
  const [session, group] = await Promise.all([
    tx.booking.findFirst({
      where: { companyId, educatorId, bookingType: "PERSONAL_TRAINING", status: { in: ["CONFIRMED", "PENDING"] }, ...overlap, ...(except.bookingId ? { id: { not: except.bookingId } } : {}) },
      select: { id: true },
    }),
    tx.fitnessClassSchedule.findFirst({
      where: { companyId, educatorId, isCancelled: false, ...overlap, ...(except.scheduleId ? { id: { not: except.scheduleId } } : {}) },
      select: { id: true },
    }),
  ]);
  if (session || group) throw new FitnessError("The trainer already has a class or session at that time.", 409);
}

async function checkClassLinks(companyId: string, data: { educatorId?: string | null; locationId?: string | null }) {
  if (data.educatorId && !(await prisma.educator.findFirst({ where: { id: data.educatorId, companyId }, select: { id: true } }))) throw new FitnessError("Trainer not found for this company", 404);
  if (data.locationId && !(await ownsRecords(companyId, "location", data.locationId))) throw new FitnessError("Location not found for this company", 404);
}

const daysOf = (...times: Date[]) => times.map((t) => t.toISOString().slice(0, 10));

export async function createClassSchedule(companyId: string, data: {
  title: string;
  description?: string;
  educatorId?: string | null;
  locationId?: string | null;
  startTime: Date | string;
  endTime: Date | string;
  maxCapacity?: number;
  price?: number;
  /** The same class every week, this many times. */
  repeatWeeks?: number;
}) {
  await checkClassLinks(companyId, data);
  const start = new Date(data.startTime);
  const end = new Date(data.endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new FitnessError("Enter a valid start and end time");
  if (start >= end) throw new FitnessError("Start time must be before end time");
  if (end <= new Date()) throw new FitnessError("Choose a time that has not passed");
  const weeks = Array.from({ length: Math.min(26, Math.max(1, data.repeatWeeks || 1)) }, (_, i) => ({ startTime: addDays(start, i * 7), endTime: addDays(end, i * 7) }));

  const created = await withBookingDays(companyId, weeks.flatMap((w) => daysOf(w.startTime, w.endTime)), async (tx) => {
    const made = [];
    for (const when of weeks) {
      if (data.educatorId) await assertTrainerFree(tx, companyId, data.educatorId, when.startTime, when.endTime);
      made.push(await tx.fitnessClassSchedule.create({
        data: {
          companyId, title: data.title, description: data.description || null, educatorId: data.educatorId || null, locationId: data.locationId || null, ...when,
          maxCapacity: Math.max(1, Number(data.maxCapacity) || 20), price: Number(data.price) || 0,
        },
        include: CLASS_INCLUDE,
      }));
    }
    return made;
  });
  const first = created[0];
  void notifyFitnessTeam({
    companyId, only: true, userIds: [first.educator?.userId], page: "fitness-trainer-portal", id: first.id, eventType: "TASK_ASSIGNED",
    title: `You lead ${first.title}`, message: `${formatWhen(first.startTime)}${created.length > 1 ? `, weekly, ${created.length} times` : ""}.`, key: `fitness-class-${first.id}-${first.educatorId}`,
  });
  return first;
}

/** Moves or changes a class. Everyone booked is moved with it and told. */
export async function updateClassSchedule(companyId: string, id: string, data: Partial<{
  title: string; description: string | null; educatorId: string | null; locationId: string | null; startTime: Date | string; endTime: Date | string; maxCapacity: number; price: number;
}>, actor: Actor = SYSTEM) {
  await checkClassLinks(companyId, data);
  const found = await prisma.fitnessClassSchedule.findFirst({ where: { id, companyId } });
  if (!found) throw new FitnessError("Class not found", 404);
  const startTime = data.startTime ? new Date(data.startTime) : found.startTime;
  const endTime = data.endTime ? new Date(data.endTime) : found.endTime;
  if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime()) || startTime >= endTime) throw new FitnessError("Start time must be before end time");

  const { after, told, moved } = await withBookingDays(companyId, daysOf(startTime, endTime, found.startTime), async (tx) => {
    const before = await tx.fitnessClassSchedule.update({ where: { id }, data: { updatedAt: new Date() } });
    if (before.isCancelled) throw new FitnessError("This class is cancelled.", 409);
    if (data.maxCapacity !== undefined && data.maxCapacity < before.bookedCount) throw new FitnessError(`${before.bookedCount} people are booked already. Choose at least that many places.`, 409);
    const educatorId = data.educatorId !== undefined ? data.educatorId || null : before.educatorId;
    const moved = startTime.getTime() !== before.startTime.getTime() || endTime.getTime() !== before.endTime.getTime();
    if (educatorId && (moved || educatorId !== before.educatorId)) await assertTrainerFree(tx, companyId, educatorId, startTime, endTime, { scheduleId: id });
    const after = await tx.fitnessClassSchedule.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}), ...(data.description !== undefined ? { description: data.description || null } : {}),
        ...(data.locationId !== undefined ? { locationId: data.locationId || null } : {}), ...(data.maxCapacity !== undefined ? { maxCapacity: data.maxCapacity } : {}),
        ...(data.price !== undefined ? { price: data.price } : {}), educatorId, startTime, endTime,
      },
      include: CLASS_INCLUDE,
    });
    const bookings = await tx.booking.findMany({ where: { classScheduleId: id, status: { in: [...OPEN_BOOKING] } } });
    for (const b of bookings) {
      await tx.booking.update({
        where: { id: b.id },
        data: {
          title: after.title, educatorId, locationId: after.locationId, startTime, endTime,
          ...(moved ? { auditLog: [...historyOf(b), historyEntry(actor, "MOVED", formatWhen(startTime))], ...queueFitnessUpdate(b, "CHANGED", `${after.title} has moved. It is now on ${formatWhen(startTime)}.`) } : {}),
        },
      });
    }
    const promoted = await fillFromWaitlist(tx, companyId, id, actor);
    return { after, moved, told: [...(moved ? bookings.map((b) => b.id) : []), ...promoted] };
  });
  [...new Set(told)].forEach((bookingId) => sendSoon("booking", bookingId));
  if (moved || after.educatorId !== found.educatorId) {
    void notifyFitnessTeam({
      companyId, only: true, userIds: [after.educator?.userId], excludeUserId: actor.id, page: "fitness-trainer-portal", id, eventType: "TASK_UPDATED",
      title: `${after.title}: ${formatWhen(after.startTime)}`, message: after.educatorId !== found.educatorId ? "You now lead this class." : "This class has moved.", key: `fitness-class-${id}-${after.updatedAt.getTime()}`,
    });
  }
  return after;
}

/** Cancels a class for everyone in it. Credits go back; money already paid is left for staff to return. */
export async function cancelClassSchedule(companyId: string, id: string, actor: Actor = SYSTEM, reason?: string) {
  const { after, told } = await runBalanceTransaction(async (tx) => {
    const found = await tx.fitnessClassSchedule.findFirst({ where: { id, companyId }, select: { id: true, isCancelled: true } });
    if (!found) throw new FitnessError("Class not found", 404);
    const after = await tx.fitnessClassSchedule.update({ where: { id }, data: { isCancelled: true, bookedCount: 0, waitlistCount: 0 }, include: CLASS_INCLUDE });
    if (found.isCancelled) return { after, told: [] as string[] };
    const bookings = await tx.booking.findMany({ where: { classScheduleId: id, status: { in: [...OPEN_BOOKING] } } });
    for (const b of bookings) await closeBooking(tx, b, actor, reason || "The class was cancelled", `${after.title} on ${formatWhen(after.startTime)} has been cancelled.${reason ? ` ${reason}` : ""}`);
    return { after, told: bookings.map((b) => b.id) };
  });
  told.forEach((bookingId) => sendSoon("booking", bookingId));
  void notifyFitnessTeam({
    companyId, only: true, userIds: [after.educator?.userId], excludeUserId: actor.id, page: "fitness-trainer-portal", id, eventType: "TASK_UPDATED",
    title: `Cancelled: ${after.title}`, message: `${formatWhen(after.startTime)}. ${told.length} booked.`, key: `fitness-class-cancel-${id}`,
  });
  return { schedule: after, cancelledBookings: told.length };
}

/** The membership that lets someone into a class: an unlimited plan first, then a pack with credits left. */
async function coverageFor(tx: Tx, companyId: string, consumerId: string, cls: { startTime: Date; locationId: string | null }) {
  const memberships = await tx.fitnessMembership.findMany({ where: { companyId, consumerId, ...currentWhere() }, include: { plan: true }, orderBy: { endDate: "asc" } });
  const fits = memberships.filter((m) =>
    m.plan.hasClassAccess &&
    (m.endDate >= cls.startTime || Boolean(m.gracePeriodEndsAt && m.gracePeriodEndsAt >= cls.startTime)) &&
    (!cls.locationId || m.plan.allowedLocationIds.length === 0 || m.plan.allowedLocationIds.includes(cls.locationId)));
  const open = fits.find((m) => m.plan.planType !== "CREDIT_PACK");
  if (open) return { membershipId: open.id, credit: false };
  const pack = fits.find((m) => (m.remainingCredits ?? 0) > 0);
  return pack ? { membershipId: pack.id, credit: true } : null;
}

async function takeCredit(tx: Tx, cover: { membershipId: string; credit: boolean } | null) {
  if (cover?.credit) await tx.fitnessMembership.update({ where: { id: cover.membershipId }, data: { remainingCredits: { decrement: 1 } } });
}

/** Gives free places to the people waiting longest. Call inside a transaction that has written the class. */
async function fillFromWaitlist(tx: Tx, companyId: string, scheduleId: string, actor: Actor): Promise<string[]> {
  const promoted: string[] = [];
  for (;;) {
    const cls = await tx.fitnessClassSchedule.findUniqueOrThrow({ where: { id: scheduleId } });
    if (cls.isCancelled || cls.startTime <= new Date() || cls.bookedCount >= cls.maxCapacity) return promoted;
    const next = await tx.booking.findFirst({ where: { companyId, classScheduleId: scheduleId, status: "WAITLISTED" }, orderBy: [{ waitlistPosition: "asc" }, { createdAt: "asc" }] });
    if (!next?.consumerId) return promoted;
    const cover = await coverageFor(tx, companyId, next.consumerId, cls);
    await takeCredit(tx, cover);
    const due = cover ? 0 : money(cls.price || 0);
    await tx.booking.update({
      where: { id: next.id },
      data: {
        status: "CONFIRMED", waitlistPosition: null, membershipId: cover?.membershipId || null, creditUsed: cover?.credit || false, totalPrice: due, ...moneyOf({ ...next, status: "CONFIRMED", totalPrice: due }),
        auditLog: [...historyOf(next), historyEntry(actor, "PROMOTED", "A place came free")],
        ...queueFitnessUpdate(next, "PROMOTED", `a place came free and you are booked: ${cls.title}, ${formatWhen(cls.startTime)}.${due > 0 ? ` ${formatMoney(next.currency, due)} is due. Pay from your account or at the desk.` : ""}`),
      },
    });
    await tx.fitnessClassSchedule.update({ where: { id: scheduleId }, data: { waitlistCount: { decrement: 1 }, bookedCount: { increment: 1 } } });
    promoted.push(next.id);
  }
}

/** Ends a booking: credit back, message queued. The caller frees the place. */
async function closeBooking(tx: Tx, b: any, actor: Actor, reason: string, message: string) {
  if (b.creditUsed && b.membershipId) await tx.fitnessMembership.updateMany({ where: { id: b.membershipId }, data: { remainingCredits: { increment: 1 } } });
  const held = refundToSettle({ ...b, status: "CANCELLED" });
  return tx.booking.update({
    where: { id: b.id },
    data: {
      status: "CANCELLED", cancelledAt: new Date(), cancellationReason: reason, waitlistPosition: null, holdExpiresAt: null, creditUsed: false, balanceDue: 0,
      auditLog: [...historyOf(b), historyEntry(actor, "CANCELLED", reason)],
      ...queueFitnessUpdate(b, "CANCELLED", `${message}${b.creditUsed ? " Your credit has been returned." : ""}${held > 0 ? ` You have paid ${formatMoney(b.currency, held)}. We will contact you about the refund.` : ""}`),
    },
  });
}

/** Unpaid places whose time ran out. Inside the class's own transaction. */
async function releaseExpiredHolds(tx: Tx, scheduleId: string) {
  const late = await tx.booking.findMany({ where: { classScheduleId: scheduleId, status: "PENDING", holdExpiresAt: { lt: new Date() } } });
  for (const b of late) await closeBooking(tx, b, SYSTEM, HOLD_EXPIRED, `we did not receive a payment for ${b.title}, so your place was released. You are welcome to book again.`);
  if (late.length) await tx.fitnessClassSchedule.update({ where: { id: scheduleId }, data: { bookedCount: { decrement: late.length } } });
  return late.map((b) => b.id);
}
export const HOLD_EXPIRED = "Payment was not completed in time";

export async function bookClassWithCapacity(companyId: string, data: {
  classScheduleId: string;
  consumerId: string;
  notes?: string;
  /** Staff may book people into members-only classes and take the money later. */
  byStaff?: boolean;
  actor?: Actor;
  scope?: Record<string, any>;
}) {
  const consumer = await findMember(companyId, data.consumerId);
  // A visitor's own record may have been made by another store; their first booking here makes them a member.
  const person = consumer || (data.byStaff ? null : await prisma.consumer.findUnique({ where: { id: data.consumerId }, select: { id: true, userId: true, companyId: true } }));
  if (!person) throw new FitnessError("Member not found for this company", 404);
  const actor = data.actor || SYSTEM;
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } });

  const result = await runBalanceTransaction(async (tx) => {
    const found = await tx.fitnessClassSchedule.findFirst({ where: { id: data.classScheduleId, companyId, isCancelled: false, ...data.scope }, select: { id: true } });
    if (!found) throw new FitnessError("Class schedule not found", 404);
    // Written before anything is counted, so people booking the last place take turns.
    await tx.fitnessClassSchedule.update({ where: { id: found.id }, data: { updatedAt: new Date() } });
    const released = await releaseExpiredHolds(tx, found.id);
    const cls = await tx.fitnessClassSchedule.findUniqueOrThrow({ where: { id: found.id }, include: CLASS_INCLUDE });
    if (cls.isCancelled) throw new FitnessError("This class was cancelled.", 409);
    if ((data.byStaff ? cls.endTime : cls.startTime) <= new Date()) throw new FitnessError("This class has already started.", 409);

    const mineAt = await tx.booking.findMany({
      where: { companyId, consumerId: person.id, status: { in: ["CONFIRMED", "PENDING", "WAITLISTED", "ATTENDED"] }, startTime: { lt: cls.endTime }, endTime: { gt: cls.startTime } },
      select: { id: true, classScheduleId: true, title: true, status: true, holdExpiresAt: true },
    });
    const same = mineAt.find((b) => b.classScheduleId === cls.id);
    if (same?.status === "PENDING" && same.holdExpiresAt && !data.byStaff) {
      return { booking: await tx.booking.findUniqueOrThrow({ where: { id: same.id } }), cls, waitlisted: false, resumed: true, released };
    }
    if (same) throw new FitnessError("Member is already booked or waitlisted for this class", 409);
    if (mineAt.length && !data.byStaff) throw new FitnessError(`You already have ${mineAt[0].title || "a booking"} at that time.`, 409);

    const cover = await coverageFor(tx, companyId, person.id, cls);
    const price = money(cls.price || 0);
    if (!cover && price === 0 && !data.byStaff && (await tx.membershipPlan.count({ where: { companyId, isActive: true, hasClassAccess: true } })) > 0) {
      throw new FitnessError("This class is for members. Join or renew a membership that includes classes to book it.", 403);
    }
    const full = cls.bookedCount >= cls.maxCapacity;
    const due = cover || full ? 0 : price;
    const hold = due > 0 && !data.byStaff;
    if (!full) await takeCredit(tx, cover);
    const status = full ? "WAITLISTED" : hold ? "PENDING" : "CONFIRMED";
    const when = formatWhen(cls.startTime);
    const booking = await tx.booking.create({
      data: {
        companyId, consumerId: person.id, educatorId: cls.educatorId, locationId: cls.locationId, classScheduleId: cls.id, title: cls.title, description: cls.description, bookingType: "CLASS",
        startTime: cls.startTime, endTime: cls.endTime, price, currency: company?.currency || "KES", totalPrice: due, balanceDue: due, status, notes: data.notes || null,
        waitlistPosition: full ? cls.waitlistCount + 1 : null, membershipId: full ? null : cover?.membershipId || null, creditUsed: !full && Boolean(cover?.credit),
        holdExpiresAt: hold ? new Date(Date.now() + HOLD_MINUTES * 60_000) : null, auditLog: [historyEntry(actor, "BOOKED")],
        ...(hold ? {} : queueFitnessUpdate({}, "BOOKED", full ? `${cls.title} on ${when} is full. You are on the waiting list and will hear from us if a place comes free.` : `you are booked: ${cls.title}, ${when}.`)),
      },
    });
    await tx.fitnessClassSchedule.update({ where: { id: cls.id }, data: full ? { waitlistCount: { increment: 1 } } : { bookedCount: { increment: 1 } } });
    return { booking, cls, waitlisted: full, resumed: false, released };
  });

  const { booking, cls, waitlisted, resumed, released } = result;
  [...released, booking.id].forEach((id) => sendSoon("booking", id));
  if (!resumed && booking.status !== "PENDING") announceBooking(booking, cls.educator?.userId, actor, waitlisted ? "Waiting list" : "Class booked");
  return { booking, waitlisted, waitlistPosition: booking.waitlistPosition, needsPayment: booking.status === "PENDING" };
}

/** Tells the owner, admins and the trainer. */
export function announceBooking(b: { id: string; companyId: string; title: string | null; startTime: Date | null; updatedAt: Date }, trainerUserId: string | null | undefined, actor: Actor, what: string) {
  void cacheDel(`tenant:${b.companyId}:fitness-bookings:*`).catch(() => {});
  void notifyFitnessTeam({
    companyId: b.companyId, userIds: [trainerUserId], excludeUserId: actor.id, page: "fitness-bookings", id: b.id, eventType: what === "Session requested" ? "TASK_ASSIGNED" : "ORDER_UPDATED",
    title: `${what}: ${b.title || "Session"}`, message: `${b.startTime ? `${formatWhen(b.startTime)}, ` : ""}by ${actor.name}.`, key: `fitness-booking-${b.id}-${what}-${b.updatedAt.getTime()}`,
  });
}

const trainerUser = async (educatorId: string | null) => (educatorId ? (await prisma.educator.findUnique({ where: { id: educatorId }, select: { userId: true } }))?.userId : null);

export async function cancelBookingAndPromoteWaitlist(companyId: string, bookingId: string, options: { actor?: Actor; reason?: string; byCustomer?: boolean; scope?: Record<string, any> } = {}) {
  const actor = options.actor || SYSTEM;
  const { before, cancelled, promoted } = await runBalanceTransaction(async (tx) => {
    const found = await tx.booking.findFirst({ where: { id: bookingId, companyId, ...options.scope } });
    if (!found) throw new FitnessError("Booking not found", 404);
    if (found.classScheduleId) await tx.fitnessClassSchedule.update({ where: { id: found.classScheduleId }, data: { updatedAt: new Date() } });
    if (found.status === "CANCELLED") return { before: found, cancelled: found, promoted: [] as string[] };
    if (!(OPEN_BOOKING as readonly string[]).includes(found.status)) throw new FitnessError("This session has already taken place.", 409);
    if (options.byCustomer && found.startTime && found.startTime <= new Date()) throw new FitnessError("This session has started. Please contact the gym.", 409);
    const cancelled = await closeBooking(tx, found, actor, options.reason || (options.byCustomer ? "Cancelled by the member" : "Cancelled by the gym"), `your booking for ${found.title || "a session"}${found.startTime ? ` on ${formatWhen(found.startTime)}` : ""} is cancelled.`);
    let promoted: string[] = [];
    if (found.classScheduleId) {
      const waiting = found.status === "WAITLISTED";
      await tx.fitnessClassSchedule.update({ where: { id: found.classScheduleId }, data: waiting ? { waitlistCount: { decrement: 1 } } : { bookedCount: { decrement: 1 } } });
      if (!waiting) promoted = await fillFromWaitlist(tx, companyId, found.classScheduleId, actor);
    }
    return { before: found, cancelled, promoted };
  });
  if (before.status !== "CANCELLED") {
    [bookingId, ...promoted].forEach((id) => sendSoon("booking", id));
    announceBooking(cancelled, await trainerUser(cancelled.educatorId), actor, "Booking cancelled");
  }
  return { cancelled, promoted: promoted[0] ? await prisma.booking.findUnique({ where: { id: promoted[0] } }) : null };
}

/** Cron: places held for a payment that never came. */
export async function releaseUnpaidClassHolds() {
  const late = await prisma.booking.findMany({
    where: { ...FITNESS_BOOKING, status: "PENDING", holdExpiresAt: { lt: new Date() }, classScheduleId: { not: null } }, select: { classScheduleId: true, companyId: true }, distinct: ["classScheduleId"], take: 200,
  });
  let released = 0;
  for (const { classScheduleId, companyId } of late) {
    const ids = await runBalanceTransaction(async (tx) => {
      await tx.fitnessClassSchedule.update({ where: { id: classScheduleId! }, data: { updatedAt: new Date() } });
      const gone = await releaseExpiredHolds(tx, classScheduleId!);
      return [...gone, ...(await fillFromWaitlist(tx, companyId, classScheduleId!, SYSTEM))];
    }).catch(() => [] as string[]);
    ids.forEach((id) => sendSoon("booking", id));
    released += ids.length;
  }
  return { released };
}

/** Cron: a reminder the day before, once for each time a session is set to. */
export async function remindUpcomingSessions() {
  const now = new Date();
  const soon = await prisma.booking.findMany({
    where: { ...FITNESS_BOOKING, status: "CONFIRMED", startTime: { gte: new Date(now.getTime() + 3_600_000), lte: addDays(now, 1) } },
    select: { id: true, title: true, startTime: true, createdAt: true, customerUpdates: true }, take: 500,
  });
  let reminded = 0;
  for (const b of soon) {
    // Someone who booked in the last few hours does not need reminding.
    if (now.getTime() - b.createdAt.getTime() < 6 * 3_600_000) continue;
    const update = queueFitnessUpdate(b, `REMINDER:${b.startTime!.toISOString()}`, `a reminder: ${b.title || "your session"}, ${formatWhen(b.startTime!)}. Cannot make it? Cancel from your account so someone else can have the place.`);
    if (!update.customerUpdates) continue;
    await prisma.booking.update({ where: { id: b.id }, data: update });
    sendSoon("booking", b.id);
    reminded += 1;
  }
  return { reminded };
}

// ---------------------------------------------------------------- personal sessions

const MAX_AHEAD_DAYS = 180;

async function assertMemberFree(tx: Tx, companyId: string, who: { consumerId?: string | null; clientId?: string | null }, start: Date, end: Date, exceptId?: string) {
  const OR = [...(who.consumerId ? [{ consumerId: who.consumerId }] : []), ...(who.clientId ? [{ clientId: who.clientId }] : [])];
  if (!OR.length) return;
  const clash = await tx.booking.findFirst({
    where: { companyId, OR, status: { in: ["CONFIRMED", "PENDING"] }, startTime: { lt: end }, endTime: { gt: start }, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { title: true },
  });
  if (clash) throw new FitnessError(`There is already a booking at that time: ${clash.title || "a session"}.`, 409);
}

/** A personal session. From the website it is a request the trainer confirms; staff book it straight away. */
export async function createSession(companyId: string, data: {
  consumerId?: string | null; clientId?: string | null; educatorId?: string | null; locationId?: string | null; title: string; description?: string | null; notes?: string | null;
  startTime: Date | string; endTime: Date | string; bookingType?: FitnessBookingType; price?: number; status?: "PENDING" | "CONFIRMED"; byStaff?: boolean; actor?: Actor;
}) {
  await checkClassLinks(companyId, data);
  const start = new Date(data.startTime);
  const end = new Date(data.endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) throw new FitnessError("Start time must be before end time.");
  if (!data.byStaff && start <= new Date()) throw new FitnessError("Choose a time that has not passed.");
  if (start > addDays(new Date(), MAX_AHEAD_DAYS)) throw new FitnessError("Choose a time within the next six months.");
  if (end.getTime() - start.getTime() > DAY) throw new FitnessError("A session cannot last longer than a day.");
  const actor = data.actor || SYSTEM;
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } });
  const status = data.byStaff ? data.status || "CONFIRMED" : "PENDING";
  const price = data.byStaff ? money(data.price || 0) : 0;
  const booking = await withBookingDays(companyId, daysOf(start, end), async (tx) => {
    if (data.educatorId) await assertTrainerFree(tx, companyId, data.educatorId, start, end);
    await assertMemberFree(tx, companyId, data, start, end);
    return tx.booking.create({
      data: {
        companyId, consumerId: data.consumerId || null, clientId: data.clientId || null, educatorId: data.educatorId || null, locationId: data.locationId || null, title: data.title, description: data.description || null,
        bookingType: data.bookingType || "PERSONAL_TRAINING", startTime: start, endTime: end, status, notes: data.notes || null, price, totalPrice: price, balanceDue: price, currency: company?.currency || "KES",
        auditLog: [historyEntry(actor, status === "PENDING" ? "REQUESTED" : "BOOKED")],
        ...queueFitnessUpdate({}, status === "PENDING" ? "REQUESTED" : "BOOKED", status === "PENDING"
          ? `we have received your request for ${data.title} on ${formatWhen(start)}. We will confirm it shortly.`
          : `you are booked: ${data.title}, ${formatWhen(start)}.${price > 0 ? ` ${formatMoney(company?.currency, price)} is due.` : ""}`),
      },
    });
  });
  sendSoon("booking", booking.id);
  announceBooking(booking, await trainerUser(booking.educatorId), actor, status === "PENDING" ? "Session requested" : "Session booked");
  return booking;
}

/** Confirms, moves, prices or reassigns a personal session. A member who moves one asks the trainer again. */
export async function changeSession(companyId: string, bookingId: string, change: {
  title?: string; description?: string | null; notes?: string | null; startTime?: Date | string; endTime?: Date | string; educatorId?: string | null; locationId?: string | null; price?: number; status?: "PENDING" | "CONFIRMED";
}, options: { actor?: Actor; byCustomer?: boolean; scope?: Record<string, any> } = {}) {
  await checkClassLinks(companyId, change);
  const actor = options.actor || SYSTEM;
  const found = await prisma.booking.findFirst({ where: { id: bookingId, companyId, ...options.scope } });
  if (!found) throw new FitnessError("Booking not found", 404);
  const start = change.startTime ? new Date(change.startTime) : found.startTime;
  const end = change.endTime ? new Date(change.endTime) : found.endTime;
  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) throw new FitnessError("Start time must be before end time.");
  const { after, moved, confirmed } = await withBookingDays(companyId, daysOf(start, end), async (tx) => {
    const b = await tx.booking.findUniqueOrThrow({ where: { id: found.id } });
    const moved = start.getTime() !== b.startTime?.getTime() || end.getTime() !== b.endTime?.getTime();
    if (moved && b.classScheduleId) throw new FitnessError("This place belongs to a class. Move the class, or cancel and book another one.", 409);
    if (b.status === "CANCELLED") throw new FitnessError("This booking is cancelled. Make a new one.", 409);
    if (b.status === "WAITLISTED" && change.status === "CONFIRMED") throw new FitnessError("This class is full. A place is given as soon as one comes free.", 409);
    if (options.byCustomer && (!["PENDING", "CONFIRMED"].includes(b.status) || (b.startTime && b.startTime <= new Date()))) throw new FitnessError("This session can no longer be moved.", 409);
    if (options.byCustomer && start <= new Date()) throw new FitnessError("Choose a time that has not passed.");
    const educatorId = change.educatorId !== undefined ? change.educatorId || null : b.educatorId;
    const status = moved && options.byCustomer ? "PENDING" : change.status || (["ATTENDED", "NO_SHOW", "COMPLETED"].includes(b.status) ? b.status : b.status);
    if (!b.classScheduleId && ["PENDING", "CONFIRMED"].includes(status)) {
      if (educatorId && (moved || educatorId !== b.educatorId)) await assertTrainerFree(tx, companyId, educatorId, start, end, { bookingId: b.id });
      if (moved) await assertMemberFree(tx, companyId, b, start, end, b.id);
    }
    const total = change.price !== undefined ? money(change.price) : money(b.totalPrice || 0);
    const confirmed = b.status === "PENDING" && status === "CONFIRMED";
    const title = change.title || b.title;
    const due = moneyOf({ ...b, status, totalPrice: total }).balanceDue;
    const owing = due > 0 ? ` ${formatMoney(b.currency, due)} is due. Pay from your account or at the desk.` : "";
    const message = confirmed ? `your session is confirmed: ${title}, ${formatWhen(start)}.${owing}`
      : moved ? (options.byCustomer ? `we have received your request to move ${title} to ${formatWhen(start)}. We will confirm it shortly.` : `${title} has moved. It is now on ${formatWhen(start)}.${owing}`) : "";
    const after = await tx.booking.update({
      where: { id: b.id },
      data: {
        ...(change.title ? { title: change.title } : {}), ...(change.description !== undefined ? { description: change.description || null } : {}), ...(change.notes !== undefined ? { notes: change.notes || null } : {}),
        ...(change.locationId !== undefined ? { locationId: change.locationId || null } : {}), educatorId, startTime: start, endTime: end, status,
        ...(change.price !== undefined ? { price: total, totalPrice: total } : {}), ...moneyOf({ ...b, status, totalPrice: total }), ...(confirmed ? { holdExpiresAt: null } : {}),
        ...(confirmed || moved ? { auditLog: [...historyOf(b), historyEntry(actor, confirmed ? "CONFIRMED" : "MOVED", formatWhen(start))] } : {}),
        ...(message ? queueFitnessUpdate(b, confirmed ? "CONFIRMED" : "CHANGED", message) : {}),
      },
    });
    return { after, moved, confirmed };
  });
  if (moved || confirmed || after.educatorId !== found.educatorId) {
    sendSoon("booking", after.id);
    announceBooking(after, await trainerUser(after.educatorId), actor, moved ? (options.byCustomer ? "Session requested" : "Session moved") : confirmed ? "Session confirmed" : "Session assigned");
  }
  return after;
}

const EARLY_MS = 2 * 3_600_000;

export async function markBookingAttendance(
  companyId: string,
  bookingId: string,
  status: "ATTENDED" | "NO_SHOW" | "COMPLETED",
  options: { actor?: Actor; scope?: Record<string, any> } = {}
) {
  const actor = options.actor || SYSTEM;
  const saved = await runBalanceTransaction(async (tx) => {
    const existing = await tx.booking.findFirst({ where: { id: bookingId, companyId, ...options.scope }, include: { educator: { select: { commissionRate: true, flatSessionFee: true } } } });
    if (!existing) throw new FitnessError("Booking not found", 404);
    if (existing.status === "CANCELLED" || existing.status === "WAITLISTED") throw new FitnessError(`This booking is ${existing.status === "CANCELLED" ? "cancelled" : "on the waiting list"}, so attendance cannot be recorded.`, 409);
    if (existing.holdExpiresAt && existing.status === "PENDING") throw new FitnessError("This place has not been paid for. Record the payment first.", 409);
    if (existing.startTime && existing.startTime.getTime() - EARLY_MS > Date.now()) throw new FitnessError("Attendance opens two hours before the session starts.", 409);
    const came = status !== "NO_SHOW";
    const e = existing.educator;
    const commission = came && e ? money(((existing.price || 0) * (e.commissionRate || 0)) / 100 + (e.flatSessionFee || 0)) : 0;
    return tx.booking.update({
      where: { id: bookingId },
      data: {
        status, checkedInAt: came ? existing.checkedInAt || new Date() : null, trainerCommissionAmount: commission, ...moneyOf({ ...existing, status }),
        auditLog: [...historyOf(existing), historyEntry(actor, status)],
      },
    });
  });
  await cacheDel(`tenant:${companyId}:fitness-bookings:*`).catch(() => {});
  return saved;
}

// ==========================================
// 8. TRAINER COMMISSIONS & PAYOUT SUMMARY
// ==========================================

export async function getTrainerPayoutSummary(companyId: string, daysBack = 30) {
  const since = new Date();
  since.setDate(since.getDate() - daysBack);

  const trainers = await prisma.educator.findMany({
    where: { companyId },
    include: {
      user: { select: { name: true, email: true } },
      Booking: {
        where: {
          companyId,
          status: { in: ["ATTENDED", "COMPLETED"] },
          startTime: { gte: since },
        },
        select: { id: true, price: true, trainerCommissionAmount: true },
      },
    },
  });

  return trainers.map((t) => {
    const completedSessions = t.Booking.length;
    const grossRevenue = t.Booking.reduce((sum, b) => sum + (b.price || 0), 0);
    const totalCommission = t.Booking.reduce((sum, b) => {
      if (b.trainerCommissionAmount && b.trainerCommissionAmount > 0) {
        return sum + b.trainerCommissionAmount;
      }
      const pct = ((b.price || 0) * (t.commissionRate || 0)) / 100;
      return sum + pct + (t.flatSessionFee || 0);
    }, 0);

    return {
      trainerId: t.id,
      name: t.user?.name || "Trainer",
      email: t.user?.email || "",
      commissionRate: t.commissionRate ?? 0,
      flatSessionFee: t.flatSessionFee ?? 0,
      completedSessions,
      grossRevenue: Math.round(grossRevenue * 100) / 100,
      totalCommission: Math.round(totalCommission * 100) / 100,
    };
  });
}

// ==========================================
// 9. CHURN-RISK ("AT-RISK MEMBERS") ENGINE
// ==========================================

export async function getAtRiskMembers(companyId: string, inactiveDays = 14) {
  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - inactiveDays);

  const activeMemberships = await prisma.fitnessMembership.findMany({
    where: { companyId, ...currentWhere(now) },
    include: {
      plan: { select: { name: true } },
      consumer: {
        select: {
          id: true,
          userId: true,
          user: { select: { name: true, email: true, phone: true } },
          gymCheckIns: {
            where: { companyId, status: CheckInStatus.SUCCESS },
            orderBy: { checkInTime: "desc" },
            take: 1,
            select: { checkInTime: true },
          },
        },
      },
    },
    take: 300,
  });

  const atRisk: Array<{
    consumerId: string;
    userId: string;
    name: string;
    email: string;
    phone: string | null;
    planName: string;
    lastCheckIn: string | null;
    daysInactive: number;
  }> = [];

  const seen = new Set<string>();
  for (const m of activeMemberships) {
    if (!m.consumer || seen.has(m.consumer.id)) continue;
    seen.add(m.consumer.id);

    const lastCi = m.consumer.gymCheckIns[0]?.checkInTime;
    const referenceDate = lastCi ? new Date(lastCi) : new Date(m.startDate);
    if (referenceDate < cutoff) {
      const daysInactive = Math.max(
        inactiveDays,
        Math.floor((now.getTime() - referenceDate.getTime()) / (1000 * 60 * 60 * 24))
      );
      atRisk.push({
        consumerId: m.consumer.id,
        userId: m.consumer.userId,
        name: m.consumer.user?.name || "Member",
        email: m.consumer.user?.email || "",
        phone: m.consumer.user?.phone || null,
        planName: m.plan?.name || "Membership",
        lastCheckIn: lastCi ? new Date(lastCi).toISOString().split("T")[0] : null,
        daysInactive,
      });
    }
  }

  return atRisk.sort((a, b) => b.daysInactive - a.daysInactive);
}

/** Writes to members who stopped coming. Counts only the messages a channel accepted. */
export async function sendWinBackCampaign(companyId: string, consumerIds: string[]) {
  const [consumers, company] = await Promise.all([
    prisma.consumer.findMany({ where: { AND: [memberWhere(companyId), { id: { in: consumerIds.slice(0, 300) } }] }, select: { id: true, userId: true } }),
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
  ]);
  const week = new Date().toISOString().slice(0, 10);
  let sentCount = 0;
  for (const c of consumers) {
    const person = await contactOf(c.userId);
    if (!person) continue;
    const message = {
      companyId, name: person.name, subject: `We miss you at ${company?.name || "the gym"}`, idempotencyKey: `fitness-win-back-${c.id}-${week}`,
      text: `Hello ${String(person.name || "there").split(/\s+/)[0]}, we have not seen you for a while. Book a class or drop in this week.\n\n${company?.name || ""}`,
    };
    let delivery = await deliverToCustomer({ ...message, email: person.email });
    if (delivery.status !== "SENT" && person.phone) delivery = await deliverToCustomer({ ...message, phone: person.phone });
    if (delivery.status === "SENT") sentCount += 1;
  }
  return { targeted: consumers.length, sentCount };
}
