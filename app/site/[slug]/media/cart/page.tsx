import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { buildTenantUrl } from "@/lib/tenant/tenant-router";

/** The checkout page lists the cart and lets people change it. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, h] = await Promise.all([params, headers()]);
  redirect(buildTenantUrl({ slug, path: "/media/checkout", context: { host: h.get("x-requested-host") || h.get("host") || undefined } }));
}
