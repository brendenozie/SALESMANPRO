import { redirect } from "next/navigation";

export default async function SiteBlogIndexPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  redirect(`/site/${slug}/blog/listings`);
}

