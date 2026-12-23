/**
 * lib/services/dayGuard.ts
 *
 * Makes booking writes for one company and day take turns, across every server process.
 *
 * MongoDB transactions do not stop two bookings that each read "slot free" and then insert different
 * documents. Both therefore also write the same ServiceDayGuard row, which the database refuses to do
 * at once: one commits, the other retries and sees the new booking.
 */
import { Prisma } from "@prisma/client";
import prisma from "../../server/db/prismadb";

type Tx = Prisma.TransactionClient;
const MAX_ATTEMPTS = 10;

/** Call before reading bookings, inside the transaction that will write them. */
export async function touchDayGuards(tx: Tx, companyId: string, dates: string[]): Promise<void> {
  // Sorted so two writers that need the same days take them in the same order.
  for (const date of [...new Set(dates)].sort()) {
    const id = `${companyId}:${date}`;
    await (tx as any).serviceDayGuard.upsert({
      where: { id },
      create: { id, companyId, version: 1 },
      update: { version: { increment: 1 } },
    });
  }
}

export function isWriteConflict(error: any): boolean {
  return (
    error?.code === "P2034" ||
    (error?.code === "P2002" && error?.meta?.modelName === "ServiceDayGuard") ||
    /write ?conflict|TransientTransactionError/i.test(String(error?.message || ""))
  );
}

// Writers in the same process queue up instead of conflicting and retrying.
const queues = new Map<string, Promise<unknown>>();

async function inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) || Promise.resolve();
  const current = previous.then(work, work);
  const settled = current.then(() => undefined, () => undefined);
  queues.set(key, settled);
  try {
    return await current;
  } finally {
    if (queues.get(key) === settled) queues.delete(key);
  }
}

/** Runs `work` in a transaction that is alone in writing bookings for these days. */
export async function withBookingDays<T>(
  companyId: string,
  dates: string[],
  work: (tx: Tx) => Promise<T>
): Promise<T> {
  return inTurn(companyId, async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await prisma.$transaction(
          async (tx: Tx) => {
            await touchDayGuards(tx, companyId, dates);
            return work(tx);
          },
          { timeout: 15_000, maxWait: 10_000 }
        );
      } catch (error) {
        if (!isWriteConflict(error) || attempt >= MAX_ATTEMPTS) throw error;
        await new Promise((resolve) => setTimeout(resolve, attempt * 25 + Math.random() * 75));
      }
    }
  });
}
