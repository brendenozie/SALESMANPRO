import { redirect } from 'next/navigation';
import { buildTenantUrl } from '@/lib/tenant/tenant-router';
import { headers } from 'next/headers';

/** Services are booked one at a time, for a date and a person, so there is no basket to show. */
export default async function CartPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const host = (await headers()).get('host') || undefined;
  redirect(buildTenantUrl({ slug, path: '/service-provider/products', context: { host } }));
}
