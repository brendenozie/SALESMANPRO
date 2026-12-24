/**
 * lib/travel/accounts.ts
 *
 * The person behind a booking or customer record.
 *
 * `client.user` and `consumer.user` are required relations, so joining them makes the database client
 * reject the whole result when a single account has been deleted. One missing account must not hide
 * every booking a store has, so the account is looked up separately and may be null.
 */
import prisma from "../../server/db/prismadb";

export const ACCOUNT_ID = { select: { userId: true } } as const;
type Linked = { client?: { userId: string } | null; consumer?: { userId: string } | null };
export type Account = { id: string; name: string | null; email: string | null; phone: string | null };

export async function accountsById(ids: Array<string | null | undefined>): Promise<Map<string, Account>> {
  const list = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (list.length === 0) return new Map();
  const users = await prisma.user.findMany({ where: { id: { in: list } }, select: { id: true, name: true, email: true, phone: true } });
  return new Map(users.map((u) => [u.id, u]));
}

/** Adds `account` to bookings read with `client: ACCOUNT_ID, consumer: ACCOUNT_ID`. */
export async function withAccounts<T extends Linked>(rows: T[]): Promise<Array<T & { account: Account | null }>> {
  const people = await accountsById(rows.flatMap((r) => [r.client?.userId, r.consumer?.userId]));
  return rows.map((r) => ({ ...r, account: people.get(r.client?.userId || "") || people.get(r.consumer?.userId || "") || null }));
}
