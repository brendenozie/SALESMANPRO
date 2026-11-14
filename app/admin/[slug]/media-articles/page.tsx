import { redirect } from "next/navigation";

export default async function LegacyMediaArticlesRedirect({
  params,
}: {
  params: Promise<{ slug?: string; adminSlug?: string }>;
}) {
  const { slug, adminSlug } = await params;
  const target = slug || adminSlug || "";
  redirect(`/admin/${target}/blogs`);
}
