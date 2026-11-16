import { redirect } from "next/navigation";

export default async function LegacyVehicleRequestsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  redirect(`/admin/${slug}/inquiries`);
}
