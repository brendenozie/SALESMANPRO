import StaffMembersClient from "./StaffMembersClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { normalizePermissions } from "@/lib/rbac";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function StaffMembersSSRPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "staff-members");

  const companyId = company.id;

  let initialStaff: any[] = [];
  let companyRoles: any[] = [];
  let companyLocations: any[] = [];

  try {
    const [rawStaff, rawRoles, rawLocations] = await Promise.all([
      (prisma.staffProfile as any).findMany({
        where: { companyId },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              profilePicture: true,
              image: true,
              role: true,
              status: true,
              isActive: true,
              lastLogin: true,
            },
          },
          role: { select: { id: true, name: true, permissions: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      (prisma.role as any).findMany({
        where: { companyId, isActive: { not: false } },
        orderBy: { name: "asc" },
        select: { id: true, name: true, description: true, permissions: true },
      }),
      prisma.companyLocation.findMany({
        where: { companyId, visible: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          displayName: true,
          cityOverride: true,
          location: { select: { name: true, city: true } },
        },
      }),
    ]);

    initialStaff = rawStaff.map((staff: any) => ({
      id: staff.id,
      userId: staff.userId,
      name: staff.user?.name || "Staff Member",
      email: staff.user?.email || "N/A",
      image: staff.user?.image || staff.user?.profilePicture || null,
      isActive:
        staff.user?.isActive !== false &&
        staff.employmentStatus === "ACTIVE" &&
        !staff.suspendedAt,
      employmentStatus: staff.employmentStatus || "ACTIVE",
      suspendedAt: staff.suspendedAt ? staff.suspendedAt.toISOString() : null,
      lastLogin: staff.user?.lastLogin ? staff.user.lastLogin.toISOString() : null,
      roleId: staff.roleId || null,
      roleName: staff.role?.name || staff.posRole || staff.user?.role || "STAFF",
      accessScope: staff.accessScope || "COMPANY",
      assignedLocationIds: Array.isArray(staff.assignedLocationIds) ? staff.assignedLocationIds : [],
      grantedPermissions: Array.isArray(staff.grantedPermissions) ? staff.grantedPermissions : [],
      revokedPermissions: Array.isArray(staff.revokedPermissions) ? staff.revokedPermissions : [],
      staffProfile: {
        jobTitle: staff.jobTitle || "Staff",
        department: staff.department || "General",
        loginCode: staff.loginCode || null,
      },
    }));

    companyRoles = rawRoles.map((r: any) => ({
      id: r.id,
      name: r.name,
      description: r.description || "",
      permissions: normalizePermissions(r.permissions),
    }));

    companyLocations = rawLocations.map((loc) => ({
      id: loc.id,
      name: loc.displayName || loc.location?.name || "Store Branch",
      city: loc.cityOverride || loc.location?.city || "",
    }));
  } catch (err) {
    console.error("[StaffMembersSSRPage] Failed to query staff members", err);
  }

  return (
    <StaffMembersClient
      initialStaff={initialStaff}
      companyId={companyId}
      companyRoles={companyRoles}
      companyLocations={companyLocations}
    />
  );
}
