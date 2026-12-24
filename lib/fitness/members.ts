/**
 * lib/fitness/members.ts
 *
 * Who is a member of a gym. An account has one customer record (`Consumer.userId` is unique), made by whichever
 * store it met first. So a gym's member is registered there, or has a membership, booking or check-in there.
 */
import { randomInt } from "crypto";
import prisma from "@/server/db/prismadb";
import { currentWhere, FitnessError } from "./rules";

export const memberWhere = (companyId: string) => ({
  OR: [
    { companyId },
    { fitnessMemberships: { some: { companyId } } },
    { Booking: { some: { companyId } } },
    { gymCheckIns: { some: { companyId } } },
  ],
});

export const findMember = (companyId: string, consumerId: unknown) =>
  typeof consumerId === "string" && /^[0-9a-f]{24}$/i.test(consumerId)
    ? prisma.consumer.findFirst({ where: { id: consumerId, ...memberWhere(companyId) }, select: { id: true, userId: true, companyId: true } })
    : Promise.resolve(null);

/** Entry codes are unique across the platform, and are what a member types at the kiosk. */
export async function newLoginCode(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = String(randomInt(100000, 1000000));
    if (!(await prisma.consumer.findUnique({ where: { loginCode: code }, select: { id: true } }))) return code;
  }
  return String(randomInt(10_000_000, 100_000_000));
}

/** The signed-in person's customer record, made on their first purchase or booking. */
export async function ownMember(companyId: string, userId: string) {
  const select = { id: true, userId: true, companyId: true, loginCode: true } as const;
  const known = await prisma.consumer.findUnique({ where: { userId }, select });
  if (known) return known.loginCode ? known : prisma.consumer.update({ where: { id: known.id }, data: { loginCode: await newLoginCode() }, select });
  // A session can outlive its account.
  if (!(await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }))) throw new FitnessError("Please sign in again.", 401);
  return prisma.consumer
    .create({ data: { userId, companyId, loginCode: await newLoginCode(), membershipStatus: "PENDING" }, select })
    // Two requests at once: the other one made it.
    .catch(() => prisma.consumer.findUniqueOrThrow({ where: { userId }, select }));
}

/** Keeps the summary on the customer record in step. Only the gym the record belongs to may write it. */
export async function refreshMemberSummary(companyId: string, consumerId: string) {
  const consumer = await prisma.consumer.findUnique({ where: { id: consumerId }, select: { companyId: true } });
  if (consumer?.companyId !== companyId) return;
  const include = { plan: { select: { name: true } } };
  const m =
    (await prisma.fitnessMembership.findFirst({ where: { companyId, consumerId, ...currentWhere() }, include, orderBy: { endDate: "desc" } })) ||
    (await prisma.fitnessMembership.findFirst({ where: { companyId, consumerId }, include, orderBy: { updatedAt: "desc" } }));
  if (!m) return;
  const status = m.status === "SUSPENDED" ? "FROZEN" : m.status === "CANCELLED" ? "EXPIRED" : m.status;
  await prisma.consumer.update({ where: { id: consumerId }, data: { membershipType: m.plan.name, membershipStatus: status as any } });
}

/** Name and contact details, looked up apart from the record: a deleted account must not break the list. */
export async function contactOf(userId: string | null | undefined) {
  if (!userId) return null;
  return prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, phone: true } });
}
