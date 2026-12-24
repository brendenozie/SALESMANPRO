import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { buildTenantUrl } from "@/lib/tenant/tenant-router";

/** The library page holds the account, purchases and downloads. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, h] = await Promise.all([params, headers()]);
  redirect(buildTenantUrl({ slug, path: "/media/dashboard", context: { host: h.get("x-requested-host") || h.get("host") || undefined } }));
}
