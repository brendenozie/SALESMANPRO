import {
  DashboardExperienceType,
  findVerticalRoleSpec,
} from "./verticalRoleRegistry";

export interface ExperienceResolutionInput {
  slug: string;
  verticalKey: string;
  educationModel?: string | null;
  userRole: string;
  roleName?: string | null;
  isSuperAdmin?: boolean;
  isCompanyOwner?: boolean;
  isStaff?: boolean;
  permissions?: string[];
  platform?: string;
  /** Optional tenant subscription entitlements (explicitly separated from role permissions). */
  entitlements?: string[];
}

export interface ExperienceResolutionResult {
  experience: DashboardExperienceType;
  destinationPath: string;
  isCustomerPortal: boolean;
  allowedModules: string[];
  /** True only when both permission & subscription entitlement (if provided) are satisfied */
  checkAccess: (requiredPermission: string, requiredEntitlement?: string) => boolean;
}

/**
 * Universal Dashboard Experience Resolver.
 * Resolves the appropriate experience, landing path, and module access for any
 * authenticated user across all SalesmanPro verticals without conflating
 * identity, role permissions, and subscription entitlements.
 */
export function resolveDashboardExperience(
  input: ExperienceResolutionInput
): ExperienceResolutionResult {
  const roleUpper = String(input.userRole || "USER").toUpperCase();
  const permSet = new Set(input.permissions || []);
  const entSet = input.entitlements ? new Set(input.entitlements) : null;

  const checkAccess = (requiredPermission: string, requiredEntitlement?: string) => {
    const hasPerm = Boolean(input.isSuperAdmin || input.isCompanyOwner || permSet.has(requiredPermission));
    if (!hasPerm) return false;
    if (requiredEntitlement && entSet) {
      return entSet.has(requiredEntitlement);
    }
    return true;
  };

  // 1. Platform Super Admin
  if (roleUpper === "SUPER_ADMIN") {
    return {
      experience: "ADMIN_DASHBOARD",
      destinationPath: input.slug ? `/admin/${input.slug}` : "/dashboards",
      isCustomerPortal: false,
      allowedModules: ["*"],
      checkAccess,
    };
  }

  // 2. Education-specific roles (preserving SCHOOL vs ONLINE_COURSES separation)
  const isOnlineOnly =
    input.educationModel === "ONLINE_COURSES" ||
    input.educationModel === "TRAINING_INSTITUTE";

  if (roleUpper === "JUNIOR") {
    return {
      experience: "PLAYGROUP_HUB",
      destinationPath: `/admin/${input.slug}/play`,
      isCustomerPortal: true,
      allowedModules: ["play", "activities"],
      checkAccess,
    };
  }

  if (roleUpper === "STUDENT" || roleUpper === "SENIOR") {
    return {
      experience: isOnlineOnly ? "ONLINE_LEARNER_PORTAL" : "STUDENT_PORTAL",
      destinationPath: `/admin/${input.slug}`,
      isCustomerPortal: true,
      allowedModules: ["courses", "lessons", "assignments", "exams", "activities"],
      checkAccess,
    };
  }

  if (roleUpper === "PARENT") {
    return {
      experience: "PARENT_PORTAL",
      destinationPath: `/admin/${input.slug}`,
      isCustomerPortal: true,
      allowedModules: ["children", "grades", "report-cards", "fees", "messages"],
      checkAccess,
    };
  }

  if (["TEACHER", "EDUCATOR", "TUTOR", "LECTURER"].includes(roleUpper)) {
    return {
      experience: isOnlineOnly ? "ONLINE_INSTRUCTOR_WORKSPACE" : "TEACHER_WORKSPACE",
      destinationPath: `/admin/${input.slug}`,
      isCustomerPortal: false,
      allowedModules: ["classes", "subjects", "lessons", "assignments", "exams", "ai-studio"],
      checkAccess,
    };
  }

  if (
    [
      "PRINCIPAL",
      "HEAD_TEACHER",
      "HEADTEACHER",
      "SCHOOL_HEAD",
      "HEAD_OF_SCHOOL",
      "EDUCATIONAL_ADMIN",
    ].includes(roleUpper)
  ) {
    return {
      experience: "PRINCIPAL_DASHBOARD",
      destinationPath: `/admin/${input.slug}`,
      isCustomerPortal: false,
      allowedModules: ["school", "academics", "staff", "approvals", "ai-studio", "reports"],
      checkAccess,
    };
  }

  // 3. Healthcare Patient / Doctor
  if (roleUpper === "PATIENT") {
    return {
      experience: "PATIENT_PORTAL",
      destinationPath: "/patient",
      isCustomerPortal: true,
      allowedModules: ["appointments", "prescriptions", "lab-results"],
      checkAccess,
    };
  }
  if (roleUpper === "DOCTOR") {
    return {
      experience: "CLINICAL_WORKSPACE",
      destinationPath: input.slug ? `/admin/${input.slug}` : "/doctor",
      isCustomerPortal: false,
      allowedModules: ["patients", "appointments", "prescriptions", "lab"],
      checkAccess,
    };
  }

  // 4. Transport & Riders
  if (roleUpper === "RIDER") {
    return {
      experience: "DELIVERY_WORKSPACE",
      destinationPath: "/ghuba/rider/dashboard",
      isCustomerPortal: false,
      allowedModules: ["deliveries", "routes"],
      checkAccess,
    };
  }
  if (roleUpper === "SCHOOL_DRIVER" || roleUpper === "STORE_DRIVER" || roleUpper === "DRIVER") {
    return {
      experience: "DELIVERY_WORKSPACE",
      destinationPath: `/admin/${input.slug}`,
      isCustomerPortal: false,
      allowedModules: ["routes", "trips", "vehicle", "incidents"],
      checkAccess,
    };
  }

  // 5. Generic Consumer / Client
  if (["CLIENT", "USER", "CONSUMER"].includes(roleUpper) && !input.isStaff && !input.isCompanyOwner) {
    return {
      experience: "CUSTOMER_ACCOUNT",
      destinationPath: "/clients",
      isCustomerPortal: true,
      allowedModules: ["orders", "invoices", "bookings"],
      checkAccess,
    };
  }

  // 6. Staff / Custom Role via Vertical Role Registry
  const spec = findVerticalRoleSpec(input.verticalKey, input.roleName || roleUpper);
  if (spec && input.isStaff && !input.isCompanyOwner) {
    const subpath =
      (input.platform === "WPF" || input.platform === "ANDROID") && spec.experience === "POS_TERMINAL"
        ? "/storepos"
        : spec.landingSubpath;
    return {
      experience: spec.experience,
      destinationPath: `/admin/${input.slug}${subpath}`,
      isCustomerPortal: spec.category === "CUSTOMER_PORTAL",
      allowedModules: spec.permissions.map((p) => p.split(".")[0]),
      checkAccess,
    };
  }

  // 7. Company Owner / Tenant Admin
  return {
    experience:
      input.verticalKey === "school-management" && !isOnlineOnly
        ? "PRINCIPAL_DASHBOARD"
        : "ADMIN_DASHBOARD",
    destinationPath: `/admin/${input.slug}`,
    isCustomerPortal: false,
    allowedModules: ["*"],
    checkAccess,
  };
}
