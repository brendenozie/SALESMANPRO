import PackagesManagerClient from "@/components/admin/packages/PackagesManagerClient";

export default async function AdminPackagesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <PackagesManagerClient slug={slug} />;
}
