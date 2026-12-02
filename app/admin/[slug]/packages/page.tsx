import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import PackagesManagerClient from "@/components/admin/packages/PackagesManagerClient";

export default async function AdminPackagesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getAuthSession();
  if (!session?.user) {
    redirect(`/signin?callbackUrl=/admin/${slug}/packages`);
  }

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true, name: true, slug: true, currency: true },
  });
  if (!company) {
    redirect("/dashboards");
  }

  const scope = await resolveAuthorizedCompany(session.user as any, company.id);
  if (!scope.authorized) {
    redirect("/unauthorized");
  }

  return (
    <PackagesManagerClient
      slug={slug}
      companyId={company.id}
      companyName={company.name}
      defaultCurrency={company.currency || "KES"}
    />
  );
}
