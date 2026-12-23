import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { blogLinkPrefix } from "@/lib/blog/links";

export default async function SiteBlogIndexPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const h = await headers();
  redirect(`${blogLinkPrefix(h.get("x-requested-host") || h.get("host"), slug)}/blog/listings`);
}

