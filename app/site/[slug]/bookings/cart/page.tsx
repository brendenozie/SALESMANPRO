import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { buildTenantUrl } from '@/lib/tenant/tenant-router';

/** Appointments are booked one at a time, for a date and a person, so there is no basket to show. */
export default async function CartPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const host = (await headers()).get('host') || undefined;
  redirect(buildTenantUrl({ slug, path: '/bookings/services', context: { host } }));
}
