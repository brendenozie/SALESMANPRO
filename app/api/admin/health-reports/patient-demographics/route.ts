import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { ROLES } from "@prisma/client";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";

async function getPatientDemographicsReport(
  request: Request,
  context: { params?: { adminSlug?: string }; companyId?: string; user?: any },
) {
  const { adminSlug } = context.params || {};
  const { searchParams } = new URL(request.url);

  const startDateParam = searchParams.get("startDate") || "";
  const endDateParam = searchParams.get("endDate") || "";

  const resolved = await resolveAuthorizedHealthcareCompany(
    context.companyId,
    adminSlug,
    context.user?.role,
  );
  if (resolved.error) return resolved.error;
  const companyId = resolved.company.id;

  const cacheKey = buildTenantCacheKey(companyId, "patient-demographics", {
    startDate: startDateParam,
    endDate: endDateParam,
  });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const dateFilter: any = {};
  if (startDateParam) {
    dateFilter.gte = new Date(startDateParam);
  }
  if (endDateParam) {
    dateFilter.lte = new Date(endDateParam);
  }
  const patientRoles: ROLES[] = [
    ROLES.PATIENT,
    ROLES.CLIENT,
    ROLES.CONSUMER,
    ROLES.STUDENT,
    ROLES.PARENT,
  ];

  const patients = await prisma.user.findMany({
    where: {
      OR: [{ companyId }, { Company: { some: { id: companyId } } }],
      role: { in: patientRoles },
      ...(Object.keys(dateFilter).length > 0 ? { createdAt: dateFilter } : {}),
    },
    select: {
      id: true,
      gender: true,
      dateOfBirth: true,
      createdAt: true,
    },
    take: 1000,
  });

  const totalPatients = patients.length;

  const genderDistribution = patients.reduce(
    (acc, patient) => {
      const genderKey = patient.gender || "Unknown";
      acc[genderKey] = (acc[genderKey] || 0) + 1;
      return acc;
    },
    {} as { [key: string]: number },
  );

  const getAge = (dob: Date | null): number | null => {
    if (!dob) return null;
    const diff = Date.now() - dob.getTime();
    const ageDate = new Date(diff);
    return Math.abs(ageDate.getUTCFullYear() - 1970);
  };

  const ageGroups = patients.reduce(
    (acc, patient) => {
      const age = getAge(patient.dateOfBirth);
      let group = "Unknown";

      if (age !== null) {
        if (age < 18) group = "<18";
        else if (age <= 35) group = "18-35";
        else if (age <= 60) group = "36-60";
        else group = ">60";
      }

      acc[group] = (acc[group] || 0) + 1;
      return acc;
    },
    {} as { [key: string]: number },
  );

  const oneMonthAgo = new Date();
  oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);

  const newPatientsLastMonth = await prisma.user.count({
    where: {
      OR: [{ companyId }, { Company: { some: { id: companyId } } }],
      role: { in: patientRoles },
      createdAt: { gte: oneMonthAgo },
    },
  });

  const payload = {
    reportName: "Patient Demographics",
    period:
      startDateParam && endDateParam ? `${startDateParam} to ${endDateParam}` : "All Time",
    data: {
      totalPatients,
      genderDistribution,
      ageGroups,
      newPatientsLastMonth,
    },
  };

  try {
    await cacheSet(cacheKey, payload, 60);
  } catch (e) {
    console.error("Error caching patient demographics report:", e);
  }

  return formatResponse(
    true,
    payload,
    "Patient demographics report generated successfully",
    200,
  );
}

export const GET = withApiHandler(getPatientDemographicsReport, {
  allowedRoles: HEALTHCARE_STAFF_ROLES,
});
