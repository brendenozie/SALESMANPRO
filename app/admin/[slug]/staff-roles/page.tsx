import RolesManagementClient from "./RolesManagementClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { getRbacAuditLogs, normalizePermissions } from "@/lib/rbac";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function RolesSSRPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "staff-roles");

  const companyId = company.id;

  let initialRoles: any[] = [];
  let initialAuditLogs: any[] = [];
  try {
    const [rawRoles, auditLogs] = await Promise.all([
      (prisma.role as any).findMany({
        where: { companyId },
        include: {
          _count: { select: { staffMembers: true, users: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      getRbacAuditLogs(companyId, { limit: 30 }),
    ]);

    initialRoles = rawRoles.map((r: any) => ({
      id: r.id,
      name: r.name,
      description: r.description || "",
      vertical: r.vertical || "general",
      isActive: r.isActive !== false,
      permissions: normalizePermissions(r.permissions),
      staffCount: (r._count?.staffMembers || 0) + (r._count?.users || 0),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));

    initialAuditLogs = auditLogs.map((l: any) => ({
      ...l,
      createdAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : l.createdAt,
    }));
  } catch (err) {
    console.error("[RolesSSRPage] Failed to query roles", err);
  }

  return (
    <RolesManagementClient
      initialRoles={initialRoles}
      initialAuditLogs={initialAuditLogs}
      companyId={companyId}
      slug={company.slug}
    />
  );
}
