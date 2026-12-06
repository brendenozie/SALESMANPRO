import { redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PropertyInventoryRedirectPage({ params }: PageProps) {
  const { slug } = await params;
  redirect(`/admin/${encodeURIComponent(slug)}/property-rooms`);
}
