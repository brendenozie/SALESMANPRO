import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { HEALTHCARE_STAFF_ROLES, resolveScopedCompanyId } from "@/lib/healthcare/auth";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const DOCTOR_ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN"];

// =======================================================================
// Helper: Format doctor data for frontend
// =======================================================================
async function formatDoctorData(doctor: any) {
  const firstStaff = Array.isArray(doctor.StaffProfile)
    ? doctor.StaffProfile[0]
    : doctor.StaffProfile;

  return {
    id: doctor.id,
    userId: doctor.userId,
    name: doctor.User?.name || "N/A",
    email: doctor.User?.email || "N/A",
    phone: doctor.User?.phone || "N/A",
    profilePicture:
      doctor.User?.profilePicture ||
      "https://placehold.co/100x100/A7F3D0/0D9488?text=DR",
    specialty: doctor.specialty || "N/A",
    bio: doctor.bio || "",
    status: doctor.status,
    createdAt: doctor.createdAt
      ? new Date(doctor.createdAt).toLocaleDateString()
      : "N/A",
    loginCode: doctor.loginCode,
    staffProfile: firstStaff
      ? {
          jobTitle: firstStaff.jobTitle,
          department: firstStaff.department,
          employmentStatus: firstStaff.employmentStatus,
        }
      : null,
  };
}

// =======================================================================
// GET: Fetch all doctors (with filters + search)
// =======================================================================
async function getDoctors(request: Request, context: { companyId?: string }) {
  const { searchParams } = new URL(request.url);
  const scoped = resolveScopedCompanyId(context.companyId, searchParams.get("companyId"));
  if (scoped.error) return scoped.error;
  const companyId = scoped.companyId;
  const searchTerm = searchParams.get("searchTerm") || "";
  const filterStatus = searchParams.get("filterStatus") || "All";

  const whereClause: any = { companyId };
  if (filterStatus && filterStatus !== "All") {
    whereClause.status = filterStatus;
  }

  const cacheKey = buildTenantCacheKey(companyId, "doctors", {
    searchTerm,
    filterStatus,
  });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  let doctors = await prisma.doctor.findMany({
    take: 200,
    where: whereClause,
    include: {
      User: { select: { id: true, name: true, email: true, phone: true, profilePicture: true } },
      StaffProfile: true,
    },
    orderBy: { createdAt: "asc" },
  });

  if (searchTerm) {
    const lower = searchTerm.toLowerCase();
    doctors = doctors.filter(
      (d) =>
        d.User?.name?.toLowerCase().includes(lower) ||
        d.User?.email?.toLowerCase().includes(lower) ||
        d.User?.phone?.toLowerCase().includes(lower) ||
        d.specialty?.toLowerCase().includes(lower),
    );
  }

  const enriched = await Promise.all(doctors.map(formatDoctorData));

  try {
    await cacheSet(cacheKey, { data: enriched }, 60);
  } catch (e) {}

  return formatResponse(true, { data: enriched }, null, 200);
}

// =======================================================================
// POST: Create new doctor (with shared loginCode + StaffProfile)
// =======================================================================
async function createDoctor(request: Request, context: { companyId?: string }) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    name,
    email,
    phone,
    profilePicture,
    specialty,
    status,
    bio,
    companyId: bodyCompanyId,
  } = body;

  const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
  if (scoped.error) return scoped.error;
  const companyId = scoped.companyId;

  if (!name || !email) {
    return formatResponse(false, null, "Missing required fields: name, email", 400);
  }

  // Find or create user
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        name,
        email,
        phone,
        profilePicture,
        role: "DOCTOR",
        companyId,
      },
    });
  } else {
    if (user.companyId && user.companyId !== companyId) {
      return formatResponse(
        false,
        null,
        "User belongs to another organization",
        409,
      );
    }
    const roleUpper = user.role?.toUpperCase();
    if (roleUpper !== "DOCTOR" && roleUpper !== "ADMIN" && roleUpper !== "SUPER_ADMIN") {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { role: "DOCTOR", companyId: user.companyId || companyId },
      });
    }
  }

  // Prevent duplicate doctor
  const existingDoctor = await prisma.doctor.findFirst({ where: { userId: user.id } });
  if (existingDoctor) {
    return formatResponse(false, null, "Doctor profile already exists for this user", 409);
  }

  // Generate unique loginCode
  let loginCode: string;
  let unique = false;
  do {
    loginCode = Math.floor(100000 + Math.random() * 900000).toString();
    const existingDoc = await prisma.doctor.findUnique({ where: { loginCode } });
    const existingStaff = await prisma.staffProfile.findUnique({ where: { loginCode } });
    if (!existingDoc && !existingStaff) unique = true;
  } while (!unique);

  // Create doctor
  const newDoctor = await prisma.doctor.create({
    data: {
      userId: user.id,
      companyId,
      specialty,
      status: status || "ACTIVE",
      phone,
      profilePicture,
      bio: String(bio || "").trim().slice(0, 600) || null,
      loginCode,
    },
    include: { User: true, StaffProfile: true },
  });

  // Create single linked staff profile
  await prisma.staffProfile.create({
    data: {
      userId: user.id,
      companyId,
      jobTitle: "Doctor",
      department: "Medical",
      employmentStatus: "ACTIVE",
      loginCode,
      doctorId: newDoctor.id,
    },
  });

  const formatted = await formatDoctorData(newDoctor);

  try {
    await cacheDel(`tenant:${companyId}:doctors:*`);
    await revalidateCompanyCache(companyId);
    await cacheDel(`admin:doctors:*`);
  } catch (e) {}

  return formatResponse(true, { data: formatted }, null, 201);
}

export const GET = withApiHandler(getDoctors, { requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { doctorId: "doctor" } });
export const POST = withApiHandler(createDoctor, { requiredPermissions: ["staff.create"], companyRecords: { doctorId: "doctor" } });
