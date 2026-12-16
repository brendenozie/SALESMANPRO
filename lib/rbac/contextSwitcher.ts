import prisma from "@/server/db/prismadb";
import { resolveAuthorizationContext } from "./authorize";
import { resolveDashboardExperience, ExperienceResolutionResult } from "./experienceResolver";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";

export interface UserMembershipOption {
  companyId: string;
  companySlug: string;
  companyName: string;
  verticalKey: string;
  educationModel?: string | null;
  roleKey: string;
  roleLabel: string;
  experience: string;
  destinationPath: string;
}

/**
 * Lists all active, verified institutional/business memberships & roles held by a user
 * across companies (owned, staff, educator, headteacher, student, parent).
 */
export async function listUserAuthorizedContexts(
  userId: string
): Promise<UserMembershipOption[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, isActive: true },
  });

  if (!user || user.isActive === false) return [];

  const compSelect = {
    id: true,
    slug: true,
    name: true,
    category: true,
    variant: true,
    educationModel: true,
  };

  const [ownedCompanies, staffProfiles, headTeachers, educators, students, parents] =
    await Promise.all([
      prisma.company.findMany({ where: { userId }, select: compSelect }).catch(() => []),
      prisma.staffProfile
        .findMany({
          where: { userId, employmentStatus: "ACTIVE" },
          include: { company: { select: compSelect }, role: { select: { name: true } } },
        })
        .catch(() => []),
      prisma.headTeacher
        .findMany({ where: { userId }, include: { Company: { select: compSelect } } })
        .catch(() => []),
      prisma.educator
        .findMany({ where: { userId }, include: { Company: { select: compSelect } } })
        .catch(() => []),
      prisma.student
        .findMany({ where: { userId }, include: { Company: { select: compSelect } } })
        .catch(() => []),
      prisma.parent
        .findMany({ where: { userId }, include: { Company: { select: compSelect } } })
        .catch(() => []),
    ]);

  const options: UserMembershipOption[] = [];
  const seen = new Set<string>();

  const pushOption = (
    comp:
      | {
          id: string;
          slug: string;
          name: string;
          category?: string | null;
          variant?: string | null;
          educationModel?: string | null;
        }
      | null
      | undefined,
    roleKey: string,
    roleLabel: string
  ) => {
    if (!comp) return;
    const dedupe = `${comp.id}:${roleKey}`;
    if (seen.has(dedupe)) return;
    seen.add(dedupe);

    const tax = resolveVerticalTaxonomy(comp, comp.slug, roleKey);
    const exp = resolveDashboardExperience({
      slug: comp.slug,
      verticalKey: tax.verticalKey,
      educationModel: tax.educationModel,
      userRole: roleKey,
      roleName: roleLabel,
      isCompanyOwner: roleKey === "ADMIN",
    });

    options.push({
      companyId: comp.id,
      companySlug: comp.slug,
      companyName: comp.name,
      verticalKey: tax.verticalKey,
      educationModel: tax.educationModel,
      roleKey,
      roleLabel,
      experience: exp.experience,
      destinationPath: exp.destinationPath,
    });
  };

  for (const c of ownedCompanies) pushOption(c, "ADMIN", "Owner / Administrator");
  for (const sp of staffProfiles) {
    if (sp.company) {
      pushOption(
        sp.company,
        sp.staffRole || "STAFF",
        sp.role?.name || sp.staffRole || "Staff"
      );
    }
  }
  for (const ht of headTeachers) pushOption(ht.Company, "HEAD_TEACHER", "Headteacher");
  for (const ed of educators) pushOption(ed.Company, "TEACHER", "Teacher / Educator");
  for (const st of students) pushOption(st.Company, "STUDENT", "Student");
  for (const pr of parents) pushOption(pr.Company, "PARENT", "Parent / Guardian");

  return options;
}

/**
 * Validates switching to a target (companyId, targetRole), recalculates permissions
 * and resource scope from scratch, and resolves the destination experience.
 */
export async function switchAuthorizedContext(params: {
  user: { id: string; role?: string | null; isActive?: boolean | null; authVersion?: number | null };
  targetCompanyId: string;
  targetRole?: string;
}): Promise<{
  authorized: boolean;
  reason?: string;
  context?: ExperienceResolutionResult;
  companySlug?: string;
  activeRole?: string;
  permissions?: string[];
}> {
  const contexts = await listUserAuthorizedContexts(params.user.id);
  const matching = contexts.filter(
    (c) =>
      c.companyId === params.targetCompanyId &&
      (!params.targetRole || c.roleKey.toUpperCase() === params.targetRole.toUpperCase())
  );

  if (matching.length === 0 && String(params.user.role || "").toUpperCase() !== "SUPER_ADMIN") {
    return {
      authorized: false,
      reason: "You do not hold an active membership or role for the requested institution.",
    };
  }

  const chosen = matching[0];
  const authCtx = await resolveAuthorizationContext(params.user, params.targetCompanyId);
  const comp = await prisma.company.findUnique({
    where: { id: params.targetCompanyId },
    select: { id: true, slug: true, category: true, variant: true, educationModel: true },
  });

  if (!comp) {
    return { authorized: false, reason: "Target institution not found." };
  }

  const activeRole = chosen?.roleKey || String(params.user.role || "USER").toUpperCase();
  const tax = resolveVerticalTaxonomy(comp, comp.slug, activeRole);
  const experience = resolveDashboardExperience({
    slug: comp.slug,
    verticalKey: tax.verticalKey,
    educationModel: tax.educationModel,
    userRole: activeRole,
    roleName: authCtx.roleName,
    isSuperAdmin: authCtx.isSuperAdmin,
    isCompanyOwner: authCtx.isCompanyOwner,
    isStaff: authCtx.isStaff,
    permissions: authCtx.permissions,
  });

  return {
    authorized: true,
    companySlug: comp.slug,
    activeRole,
    permissions: authCtx.permissions,
    context: experience,
  };
}
