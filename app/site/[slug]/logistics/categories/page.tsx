import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { buildTenantUrl } from '@/lib/tenant/tenant-router';

/** Services are few enough for one page. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(buildTenantUrl({ slug, path: '/logistics/services', context: { host: (await headers()).get('host') || undefined } }));
}
