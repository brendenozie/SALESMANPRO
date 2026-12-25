/**
 * lib/properties/tenancies.ts
 *
 * A tenancy is a lease, the person in the unit and the unit's availability. They change together here, whichever
 * screen asked: the leases page, a check-in, a transfer or an accepted application.
 */
import { randomBytes } from "crypto";
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { runBalanceTransaction } from "@/lib/payments/ledgerService";
import { LIVE_LEASE, PropertyError, syncUnit } from "./units";

type Tx = Prisma.TransactionClient;
export const LEASE_STATUSES = ["DRAFT", "PENDING_APPROVAL", "AWAITING_SIGNATURE", "ACTIVE", "EXPIRING_SOON", "RENEWAL_PENDING", "RENEWED", "TERMINATED", "EXPIRED", "ARCHIVED"] as const;
const isLive = (status: string) => (LIVE_LEASE as readonly string[]).includes(status);
const newLeaseNumber = () => `LSE-${randomBytes(4).toString("hex").toUpperCase()}`;

/** People this business may take in: its own customers, and anyone who has written to it or booked with it. */
export async function tenantCandidates(companyId: string): Promise<Prisma.ConsumerWhereInput> {
  // Collected first: MongoDB cannot follow these links for a customer who has none of them.
  const [members, clients, applicants] = await Promise.all([
    prisma.hostelMember.findMany({ where: { companyId, consumerId: { not: null } }, select: { consumerId: true }, take: 10_000 }),
    prisma.client.findMany({ where: { companyId }, select: { userId: true }, take: 10_000 }),
    prisma.offerContract.findMany({ where: { companyId }, select: { clientId: true }, orderBy: { createdAt: "desc" }, take: 10_000 }),
  ]);
  return { OR: [{ companyId }, { id: { in: members.map((m) => m.consumerId!) } }, { userId: { in: [...new Set([...clients.map((c) => c.userId), ...applicants.map((o) => o.clientId)])] } }] };
}

/** Those of them who do not live in a unit here. */
export async function withoutUnit(companyId: string): Promise<Prisma.ConsumerWhereInput> {
  const [candidates, housed] = await Promise.all([
    tenantCandidates(companyId),
    prisma.hostelAllocation.findMany({ where: { status: "ACTIVE", room: { block: { companyId } } }, select: { hostelMember: { select: { consumerId: true } } } }),
  ]);
  return { AND: [candidates, { id: { notIn: housed.map((a) => a.hostelMember?.consumerId).filter((x): x is string => Boolean(x)) } }] };
}

/** The person's one resident record here. */
export async function residentFor(tx: Tx, companyId: string, consumerId: string) {
  const member = await tx.hostelMember.findUnique({ where: { consumerId } });
  if (member && member.companyId !== companyId) {
    const busy = await tx.hostelAllocation.count({ where: { hostelMemberId: member.id, status: "ACTIVE" } });
    throw new PropertyError(busy ? "This person is already a tenant with another business on the platform" : "This person has a tenant record with another business on the platform", 409);
  }
  if (member) return member.status === "ACTIVE" ? member : tx.hostelMember.update({ where: { id: member.id }, data: { status: "ACTIVE" } });
  return tx.hostelMember.create({ data: { companyId, consumerId, memberId: `TENANT-${randomBytes(4).toString("hex").toUpperCase()}` } });
}

/** Puts someone in a unit. Two people taking the last place both write to the unit, so only one gets it. */
export async function occupy(tx: Tx, companyId: string, roomId: string, memberId: string, extra: { startDate?: Date; endDate?: Date | null } = {}) {
  const found = await tx.hostelRoom.findFirst({ where: { id: roomId, block: { companyId } }, select: { id: true } });
  if (!found) throw new PropertyError("Unit not found", 404);
  await tx.hostelRoom.update({ where: { id: roomId }, data: { updatedAt: new Date() } });
  const current = await tx.hostelAllocation.findFirst({ where: { hostelMemberId: memberId, status: "ACTIVE" }, include: { room: { select: { roomNumber: true } } } });
  if (current?.roomId === roomId) return current;
  if (current) throw new PropertyError(`This tenant already lives in unit ${current.room.roomNumber}. Transfer them, or check them out first`, 409);
  const room = await tx.hostelRoom.findUniqueOrThrow({ where: { id: roomId }, select: { capacity: true, _count: { select: { allocations: { where: { status: "ACTIVE" } } } } } });
  if (room._count.allocations >= room.capacity) throw new PropertyError("This unit is full", 409);
  const other = await tx.propertyLease.findFirst({ where: { companyId, roomId, status: { in: [...LIVE_LEASE] }, hostelMemberId: { not: memberId } }, select: { leaseNumber: true } });
  if (other) throw new PropertyError(`This unit is let under lease ${other.leaseNumber}`, 409);
  return tx.hostelAllocation.create({ data: { roomId, hostelMemberId: memberId, status: "ACTIVE", startDate: extra.startDate || new Date(), endDate: extra.endDate || null } });
}

export interface LeaseInput {
  roomId: string;
  hostelMemberId: string;
  ownerId?: string | null;
  status?: string;
  startDate: unknown;
  endDate: unknown;
  rentAmount: unknown;
  depositAmount?: unknown;
  /** The deposit agreed is not money in hand. It is held only once staff say it was received. */
  depositReceived?: boolean;
  currency?: string;
  paymentFrequency?: string;
  dueDay?: unknown;
  gracePeriodDays?: unknown;
  escalationRate?: unknown;
  noticePeriodDays?: unknown;
  terms?: string | null;
  documentUrl?: string | null;
}

const number = (value: unknown, fallback: number) => (value === undefined || value === null || value === "" || !Number.isFinite(Number(value)) ? fallback : Number(value));

export async function writeLease(tx: Tx, companyId: string, input: LeaseInput) {
  const start = new Date(input.startDate as string);
  const end = new Date(input.endDate as string);
  const rent = Number(input.rentAmount);
  const deposit = number(input.depositAmount, 0);
  const status = input.status || "ACTIVE";
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) throw new PropertyError("The end date must be after the start date");
  if (!(rent > 0)) throw new PropertyError("Enter the rent");
  if (deposit < 0) throw new PropertyError("The deposit cannot be negative");
  if (!["DRAFT", "PENDING_APPROVAL", "AWAITING_SIGNATURE", ...LIVE_LEASE].includes(status as any)) throw new PropertyError("A new lease cannot start with this status");
  if (!["MONTHLY", "QUARTERLY", "ANNUALLY"].includes(input.paymentFrequency || "MONTHLY")) throw new PropertyError("Unknown payment frequency");
  const [room, member] = await Promise.all([
    tx.hostelRoom.findFirst({ where: { id: input.roomId, block: { companyId } }, select: { id: true, blockId: true } }),
    tx.hostelMember.findFirst({ where: { id: input.hostelMemberId, companyId }, select: { id: true } }),
  ]);
  if (!room || !member) throw new PropertyError("Unit or tenant not found", 404);
  if (isLive(status)) await letUnit(tx, companyId, room.id, member.id, null, start);
  const currency = input.currency || "KES";
  const lease = await tx.propertyLease.create({
    data: {
      companyId, leaseNumber: newLeaseNumber(), blockId: room.blockId, roomId: room.id, hostelMemberId: member.id,
      ...(input.ownerId && isValidObjectId(input.ownerId) ? { ownerId: input.ownerId } : {}),
      status: status as any, startDate: start, endDate: end, rentAmount: rent, depositAmount: deposit, currency,
      paymentFrequency: input.paymentFrequency || "MONTHLY",
      dueDay: Math.min(28, Math.max(1, number(input.dueDay, 5))), gracePeriodDays: Math.max(0, number(input.gracePeriodDays, 5)),
      escalationRate: number(input.escalationRate, 0), noticePeriodDays: Math.max(0, number(input.noticePeriodDays, 30)),
      terms: input.terms || null, documentUrl: input.documentUrl || null,
    },
  });
  if (deposit > 0 && input.depositReceived === true) await holdDeposit(tx, lease, deposit);
  return lease;
}

/** One live lease per unit, and its tenant is the one living there. */
async function letUnit(tx: Tx, companyId: string, roomId: string, memberId: string, exceptLeaseId: string | null, startDate?: Date) {
  await tx.hostelRoom.update({ where: { id: roomId }, data: { updatedAt: new Date() } });
  const taken = await tx.propertyLease.findFirst({ where: { companyId, roomId, status: { in: [...LIVE_LEASE] }, ...(exceptLeaseId ? { id: { not: exceptLeaseId } } : {}) }, select: { leaseNumber: true } });
  if (taken) throw new PropertyError(`This unit is already let under lease ${taken.leaseNumber}`, 409);
  await occupy(tx, companyId, roomId, memberId, { startDate });
}

type LeaseRef = { id: string; companyId: string; hostelMemberId: string; currency: string };
export const holdDeposit = (tx: Tx, lease: LeaseRef, amount: number) =>
  tx.propertyDeposit.create({ data: { companyId: lease.companyId, leaseId: lease.id, hostelMemberId: lease.hostelMemberId, amountHeld: amount, currency: lease.currency, status: "HELD" } });

export async function createLease(companyId: string, input: LeaseInput) {
  const lease = await runBalanceTransaction((tx) => writeLease(tx, companyId, input));
  await syncUnit(companyId, lease.roomId);
  return lease;
}

/** Changes a lease's status and what follows from it. Ending one empties the unit. */
export async function changeLeaseStatus(companyId: string, leaseId: string, status: string, extra: Record<string, unknown> = {}) {
  if (!(LEASE_STATUSES as readonly string[]).includes(status)) throw new PropertyError("Unknown lease status");
  const lease = await runBalanceTransaction(async (tx) => {
    const current = await tx.propertyLease.findFirst({ where: { id: leaseId, companyId } });
    if (!current) throw new PropertyError("Lease not found", 404);
    if (isLive(status) && !isLive(current.status)) {
      if (["RENEWED", "TERMINATED"].includes(current.status)) throw new PropertyError("This lease has ended. Create a new one", 409);
      await letUnit(tx, companyId, current.roomId, current.hostelMemberId, current.id, current.startDate);
    }
    const updated = await tx.propertyLease.update({ where: { id: leaseId }, data: { ...extra, status: status as any, ...(status === "TERMINATED" && current.status !== "TERMINATED" ? { terminatedAt: new Date() } : {}) } });
    if (isLive(current.status) && ["TERMINATED", "EXPIRED", "ARCHIVED"].includes(status)) {
      const living = await tx.hostelAllocation.findMany({ where: { roomId: current.roomId, hostelMemberId: current.hostelMemberId, status: "ACTIVE" }, select: { id: true } });
      for (const a of living) await tx.hostelAllocation.update({ where: { id: a.id }, data: { status: "VACATED", endDate: new Date() } });
    }
    return updated;
  });
  await syncUnit(companyId, lease.roomId);
  return lease;
}

/** The next term. The tenant stays, and so does the deposit. */
export async function renewLease(companyId: string, leaseId: string, input: { startDate?: string; endDate?: string; rentAmount?: unknown; paymentFrequency?: string; terms?: string }) {
  const renewed = await runBalanceTransaction(async (tx) => {
    const old = await tx.propertyLease.findFirst({ where: { id: leaseId, companyId } });
    if (!old) throw new PropertyError("Lease not found", 404);
    if (!["ACTIVE", "EXPIRING_SOON", "RENEWAL_PENDING", "EXPIRED"].includes(old.status)) throw new PropertyError("This lease cannot be renewed", 409);
    const start = input.startDate ? new Date(input.startDate) : new Date(old.endDate);
    const end = input.endDate ? new Date(input.endDate) : new Date(new Date(start).setFullYear(start.getFullYear() + 1));
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) throw new PropertyError("The renewal must end after it starts");
    const rent = input.rentAmount !== undefined ? Number(input.rentAmount) : old.rentAmount * (1 + (old.escalationRate || 0) / 100);
    if (!(rent > 0)) throw new PropertyError("Enter the rent");
    await letUnit(tx, companyId, old.roomId, old.hostelMemberId, old.id, start);
    await tx.propertyLease.update({ where: { id: old.id }, data: { status: "RENEWED" } });
    const { id: _id, createdAt: _c, updatedAt: _u, leaseNumber: _n, noticeSubmittedAt: _s, noticeMoveOutDate: _m, terminatedAt: _t, terminationReason: _r, documentUrl: _d, ...terms } = old;
    const next = await tx.propertyLease.create({
      data: { ...terms, leaseNumber: newLeaseNumber(), previousLeaseId: old.id, status: "ACTIVE", startDate: start, endDate: end, rentAmount: Math.round(rent * 100) / 100, paymentFrequency: input.paymentFrequency || old.paymentFrequency, terms: input.terms ?? old.terms },
    });
    const held = await tx.propertyDeposit.findMany({ where: { leaseId: old.id, status: { in: ["HELD", "PARTIALLY_REFUNDED"] } }, select: { id: true } });
    for (const d of held) await tx.propertyDeposit.update({ where: { id: d.id }, data: { leaseId: next.id } });
    return next;
  });
  await syncUnit(companyId, renewed.roomId);
  return renewed;
}

/** Someone leaves. While they have a lease the rent keeps being billed, so the lease is ended first. */
export async function checkOut(companyId: string, find: { allocationId?: string; memberId?: string }) {
  const done = await runBalanceTransaction(async (tx) => {
    const allocation = await tx.hostelAllocation.findFirst({ where: { status: "ACTIVE", room: { block: { companyId } }, ...(find.allocationId ? { id: find.allocationId } : { hostelMemberId: find.memberId }) } });
    if (!allocation) throw new PropertyError("No active stay found for this resident", 404);
    const lease = allocation.hostelMemberId && (await tx.propertyLease.findFirst({ where: { companyId, roomId: allocation.roomId, hostelMemberId: allocation.hostelMemberId, status: { in: [...LIVE_LEASE] } }, select: { leaseNumber: true } }));
    if (lease) throw new PropertyError(`This tenant has lease ${lease.leaseNumber}. End the lease and the unit is vacated with it`, 409);
    return tx.hostelAllocation.update({ where: { id: allocation.id }, data: { status: "INACTIVE", endDate: new Date() } });
  });
  await syncUnit(companyId, done.roomId);
  return done;
}

/** Moves a resident, and their lease with them. */
export async function transferResident(companyId: string, allocationId: string, targetRoomId: string) {
  const { from, moved } = await runBalanceTransaction(async (tx) => {
    const old = await tx.hostelAllocation.findFirst({ where: { id: allocationId, status: "ACTIVE", room: { block: { companyId } } } });
    if (!old?.hostelMemberId) throw new PropertyError("No active stay found", 404);
    if (old.roomId === targetRoomId) throw new PropertyError("The resident is already in this unit");
    await tx.hostelAllocation.update({ where: { id: old.id }, data: { status: "TRANSFERRED", endDate: new Date() } });
    const target = await tx.hostelRoom.findFirst({ where: { id: targetRoomId, block: { companyId } }, select: { blockId: true } });
    const next = await occupy(tx, companyId, targetRoomId, old.hostelMemberId);
    const leases = await tx.propertyLease.findMany({ where: { companyId, roomId: old.roomId, hostelMemberId: old.hostelMemberId, status: { in: [...LIVE_LEASE] } }, select: { id: true } });
    for (const l of leases) await tx.propertyLease.update({ where: { id: l.id }, data: { roomId: targetRoomId, blockId: target?.blockId } });
    return { from: old.roomId, moved: next };
  });
  await syncUnit(companyId, from);
  await syncUnit(companyId, targetRoomId);
  return moved;
}

/** An accepted rental application becomes a tenancy. Asking twice returns the same one. */
export async function startTenancy(companyId: string, offerId: string, input: Omit<LeaseInput, "hostelMemberId" | "status">) {
  const result = await runBalanceTransaction(async (tx) => {
    const offer = await tx.offerContract.findFirst({ where: { id: offerId, companyId } });
    if (!offer) throw new PropertyError("Application not found", 404);
    if (offer.leaseId) {
      const lease = await tx.propertyLease.findFirst({ where: { id: offer.leaseId, companyId } });
      if (lease) return { lease, offer, repeated: true };
    }
    if (offer.status !== "Accepted") throw new PropertyError("Accept the application first", 409);
    const user = await tx.user.findUnique({ where: { id: offer.clientId }, select: { id: true } });
    if (!user) throw new PropertyError("The applicant has no account", 409);
    const consumer = (await tx.consumer.findUnique({ where: { userId: user.id } })) || (await tx.consumer.create({ data: { userId: user.id, companyId } }));
    const member = await residentFor(tx, companyId, consumer.id);
    const lease = await writeLease(tx, companyId, { ...input, hostelMemberId: member.id, status: "ACTIVE" });
    const updated = await tx.offerContract.update({ where: { id: offer.id }, data: { leaseId: lease.id, status: "Closed" } });
    return { lease, offer: updated, repeated: false };
  });
  if (!result.repeated) await syncUnit(companyId, result.lease.roomId);
  return result;
}
