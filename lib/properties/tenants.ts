/**
 * lib/properties/tenants.ts
 *
 * A tenant's name and contact details live on their user account, not on Consumer. Select them with
 * `CONSUMER_CONTACT` and flatten the result with `withTenantNames`, so screens keep reading `consumer.name`.
 */
export const CONSUMER_CONTACT = { select: { id: true, user: { select: { name: true, email: true, phone: true } } } } as const;

type ConsumerRow = { id: string; user?: { name: string | null; email: string | null; phone: string | null } | null };

export const flattenConsumer = (consumer?: ConsumerRow | null) =>
  consumer ? { id: consumer.id, name: consumer.user?.name || null, email: consumer.user?.email || null, phone: consumer.user?.phone || null } : null;

export function withTenantNames<T extends { hostelMember?: any }>(row: T): T {
  return row?.hostelMember ? { ...row, hostelMember: { ...row.hostelMember, consumer: flattenConsumer(row.hostelMember.consumer) } } : row;
}
