import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth, VerifiedUser } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";

/**
 * Roles permitted to access clinic administrative & operational endpoints.
 * Excludes non-clinical/non-clinic roles such as PATIENT, CONSUMER, USER, WRITER, RIDER, STUDENT.
 */
export const HEALTHCARE_STAFF_ROLES = [
  "ADMIN",
  "SUPER_ADMIN",
  "STAFF",
  "STAFF_MEMBER",
  "DOCTOR",
  "SERVICE_PROVIDER",
];

export const HEALTHCARE_CLINICAL_ROLES = [
  "ADMIN",
  "SUPER_ADMIN",
  "DOCTOR",
  "STAFF",
  "STAFF_MEMBER",
];

export const HEALTHCARE_BILLING_ROLES = [
  "ADMIN",
  "SUPER_ADMIN",
  "STAFF",
  "STAFF_MEMBER",
  "AGENT",
];

const PRIVILEGED_ROLES = new Set(["ADMIN", "SUPER_ADMIN"]);

export function isPrivilegedRole(role?: string | null): boolean {
  return Boolean(role && PRIVILEGED_ROLES.has(role.toUpperCase()));
}

/**
 * Ensures a body/query companyId does not cross tenant boundaries.
 * Returns the canonical authorized companyId or a 403 NextResponse.
 */
export function resolveScopedCompanyId(
  authorizedCompanyId: string | undefined,
  requestedCompanyId?: string | null,
): { companyId: string; error?: never } | { companyId?: never; error: Response } {
  if (!authorizedCompanyId) {
    return {
      error: formatResponse(false, null, "Forbidden: Missing authorized company context", 403),
    };
  }
  if (requestedCompanyId && requestedCompanyId !== authorizedCompanyId) {
    return {
      error: formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403),
    };
  }
  return { companyId: authorizedCompanyId };
}

/**
 * Resolves a company from an optional slug/id while enforcing that it matches
 * the caller's authorized tenant companyId (unless SUPER_ADMIN).
 */
export async function resolveAuthorizedHealthcareCompany(
  authorizedCompanyId: string | undefined,
  slugOrId?: string | null,
  userRole?: string | null,
): Promise<{ company: { id: string; slug: string; name: string | null }; error?: never } | { company?: never; error: Response }> {
  const isSuperAdmin = userRole?.toUpperCase() === "SUPER_ADMIN";

  if (slugOrId) {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slugOrId);
    const company = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isObjectId ? [{ id: slugOrId }] : []),
          { slug: slugOrId },
        ],
      },
      select: { id: true, slug: true, name: true },
    });

    if (!company) {
      return {
        error: formatResponse(false, null, "Company not found", 404),
      };
    }

    if (!isSuperAdmin && authorizedCompanyId && company.id !== authorizedCompanyId) {
      return {
        error: formatResponse(false, null, "Forbidden: Cross-tenant access denied", 403),
      };
    }

    return { company };
  }

  if (!authorizedCompanyId) {
    return {
      error: formatResponse(false, null, "Forbidden: Company context is required", 403),
    };
  }

  const company = await prisma.company.findUnique({
    where: { id: authorizedCompanyId },
    select: { id: true, slug: true, name: true },
  });

  if (!company) {
    return {
      error: formatResponse(false, null, "Company not found", 404),
    };
  }

  return { company };
}

/**
 * Authenticates a doctor portal request and binds the caller to their own Doctor record.
 * Never trusts an arbitrary ?doctorId= from another user or another clinic.
 */
export async function authenticateDoctorRequest(request: NextRequest | Request): Promise<
  | {
      user: VerifiedUser;
      doctor: { id: string; userId: string | null; companyId: string | null };
      error?: never;
    }
  | { user?: never; doctor?: never; error: Response }
> {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return {
      error: formatResponse(false, null, auth.error || "Unauthorized", 401),
    };
  }

  const requestedDoctorId = new URL(request.url).searchParams.get("doctorId");

  // Look up the Doctor profile owned by this authenticated user
  const ownDoctor = await prisma.doctor.findFirst({
    where: { userId: auth.user.id },
    select: { id: true, userId: true, companyId: true },
  });

  if (ownDoctor) {
    // If caller passed a different doctorId, reject unless they are ADMIN/SUPER_ADMIN of the same company
    if (requestedDoctorId && requestedDoctorId !== ownDoctor.id) {
      if (!isPrivilegedRole(auth.user.role)) {
        return {
          error: formatResponse(false, null, "Forbidden: Cannot access another doctor's workspace", 403),
        };
      }
      const targetDoctor = await prisma.doctor.findUnique({
        where: { id: requestedDoctorId },
        select: { id: true, userId: true, companyId: true },
      });
      if (!targetDoctor || (auth.user.role?.toUpperCase() !== "SUPER_ADMIN" && targetDoctor.companyId !== ownDoctor.companyId)) {
        return {
          error: formatResponse(false, null, "Forbidden: Cross-tenant doctor access denied", 403),
        };
      }
      return { user: auth.user, doctor: targetDoctor };
    }
    return { user: auth.user, doctor: ownDoctor };
  }

  // Allow clinic ADMIN/SUPER_ADMIN to inspect a doctor in their own company if requestedDoctorId is provided
  if (isPrivilegedRole(auth.user.role) && requestedDoctorId) {
    const targetDoctor = await prisma.doctor.findUnique({
      where: { id: requestedDoctorId },
      select: { id: true, userId: true, companyId: true },
    });
    if (!targetDoctor) {
      return {
        error: formatResponse(false, null, "Doctor profile not found", 404),
      };
    }
    if (
      auth.user.role?.toUpperCase() !== "SUPER_ADMIN" &&
      auth.user.companyId &&
      targetDoctor.companyId !== auth.user.companyId
    ) {
      return {
        error: formatResponse(false, null, "Forbidden: Cross-tenant doctor access denied", 403),
      };
    }
    return { user: auth.user, doctor: targetDoctor };
  }

  return {
    error: formatResponse(false, null, "Forbidden: Doctor profile not found for authenticated user", 403),
  };
}

/**
 * Authenticates a patient portal request and binds the caller to their own User/Patient record.
 * Never trusts an arbitrary ?patientId= from another user.
 */
export async function authenticatePatientRequest(request: NextRequest | Request): Promise<
  | {
      user: VerifiedUser;
      patientUserId: string;
      patientId: string | null;
      error?: never;
    }
  | { user?: never; patientUserId?: never; patientId?: never; error: Response }
> {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return {
      error: formatResponse(false, null, auth.error || "Unauthorized", 401),
    };
  }

  const requestedPatientId = new URL(request.url).searchParams.get("patientId");
  let targetUserId = auth.user.id;

  if (requestedPatientId && requestedPatientId !== auth.user.id) {
    // Only clinic admins/doctors of the same company may query a specific patientId
    const roleUpper = auth.user.role?.toUpperCase();
    if (!roleUpper || !["ADMIN", "SUPER_ADMIN", "DOCTOR", "STAFF", "STAFF_MEMBER"].includes(roleUpper)) {
      return {
        error: formatResponse(false, null, "Forbidden: Cannot access another patient's records", 403),
      };
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: requestedPatientId },
      select: { id: true, companyId: true },
    });
    if (!targetUser) {
      return {
        error: formatResponse(false, null, "Patient user not found", 404),
      };
    }
    if (roleUpper !== "SUPER_ADMIN" && auth.user.companyId && targetUser.companyId !== auth.user.companyId) {
      return {
        error: formatResponse(false, null, "Forbidden: Cross-tenant patient access denied", 403),
      };
    }
    targetUserId = targetUser.id;
  }

  const patientRecord = await prisma.patient.findUnique({
    where: { userId: targetUserId },
    select: { id: true },
  });

  return {
    user: auth.user,
    patientUserId: targetUserId,
    patientId: patientRecord?.id ?? null,
  };
}
