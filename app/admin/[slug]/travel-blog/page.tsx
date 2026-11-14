import { redirect } from "next/navigation";

export default async function LegacyTravelBlogRedirect({
  params,
}: {
  params: Promise<{ slug?: string }>;
}) {
  const { slug } = await params;
  redirect(`/admin/${slug || ""}/blogs`);
}
