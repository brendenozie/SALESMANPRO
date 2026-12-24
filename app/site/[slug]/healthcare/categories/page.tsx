import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { buildTenantUrl } from "@/lib/tenant/tenant-router";

/** Kept for older links. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, h] = await Promise.all([params, headers()]);
  redirect(buildTenantUrl({ slug, path: "/healthcare/services", context: { host: h.get("x-requested-host") || h.get("host") || undefined } }));
}
