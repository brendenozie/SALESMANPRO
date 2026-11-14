import { redirect } from "next/navigation";

export default async function LegacyContentLibraryRedirect({
  params,
}: {
  params: Promise<{ slug?: string }>;
}) {
  const { slug } = await params;
  redirect(`/admin/${slug || ""}/blogs`);
}
