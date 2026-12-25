import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { buildTenantUrl } from '@/lib/tenant/tenant-router';

/** Deliveries are booked one at a time, so there is no basket to show. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(buildTenantUrl({ slug, path: '/logistics/services', context: { host: (await headers()).get('host') || undefined } }));
}
