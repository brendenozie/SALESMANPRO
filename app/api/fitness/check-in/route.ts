import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { resolveCompany, performGymCheckIn } from "@/server/services/fitnessService";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { canAccessDashboard } from "@/lib/auth/authorization";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";
import { FITNESS_DESK } from "@/lib/fitness/access";
import { findMember, memberWhere } from "@/lib/fitness/members";
import { FitnessError } from "@/lib/fitness/rules";
import { CheckInMethod } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const CHECK_IN = [...FITNESS_DESK, "services.view" as const];
const requestPayloadSchema = z.object({
  companyId: z.string().optional(),
  consumerId: z.string().optional(),
  loginCode: z.string().max(20).optional(),
  userId: z.string().optional(),
  locationId: z.string().optional().nullable(),
  method: z.nativeEnum(CheckInMethod).optional(),
  notes: z.string().max(500).optional(),
});
  export const GET = withApiHandler(
    async (request, { user }) => {
      if (!user) {
        return formatResponse(false, null, "Unauthorized", 401);
      }

      const { searchParams } = new URL(request.url);
      const companyIdentifier = searchParams.get("companyId") || searchParams.get("adminSlug") || searchParams.get("slug");

      if (!companyIdentifier) {
        return formatResponse(false, null, "Company identifier is required", 400);
      }

      const company = await resolveCompany(companyIdentifier);
      if (!company) {
        return formatResponse(false, null, "Company not found", 404);
      }

      const isStaff = canAccessDashboard(user) && (await resolveStaffCompany(user, company.id, CHECK_IN)).authorized;
      let authorizedCompanyId: string | undefined;

              if(isStaff) {
                const tenant = await resolveAuthorizedCompany(user, company.id);
                if (!tenant.authorized) {
                  return formatResponse(false, null, tenant.error || "Forbidden: Tenant access denied", tenant.status || 403);
                }
                authorizedCompanyId = tenant.companyId;
              } else {
                authorizedCompanyId = company.id;
              }

    const locationId = searchParams.get("locationId") || undefined;
              let consumerId = searchParams.get("consumerId") || undefined;

              if(!isStaff) {
                const ownConsumer = await prisma.consumer.findFirst({
                  where: { userId: user.id },
                  select: { id: true },
                });
                if (!ownConsumer) {
                  return formatResponse(true, [], "No check-in logs found", 200);
                }
                consumerId = ownConsumer.id;
              }

    const where: any = { companyId: authorizedCompanyId };
              if(locationId) where.locationId = locationId;
              if(consumerId) where.consumerId = consumerId;

              const checkIns = await prisma.gymCheckIn.findMany({
                where,
                include: {
                  consumer: {
                    select: {
                      id: true,
                      loginCode: true,
                      membershipType: true,
                      membershipStatus: true,
                      user: { select: { id: true, name: true, email: true, phone: true } },
                    },
                  },
                  location: { select: { id: true, name: true } },
                  membership: { include: { plan: { select: { name: true } } } },
                },
      orderBy: { checkInTime: "desc" },
      take: 50,
    });

return formatResponse(true, checkIns, "Check-in logs fetched successfully", 200);
  },
{ requireAuth: true }
);

  export const POST = withApiHandler(
    async (request, { user }) => {
      if (!user) {
        return formatResponse(false, null, "Unauthorized", 401);
      }

      const { searchParams } = new URL(request.url);
      const parsed_body = await parseJsonBody(request, requestPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data;
      const companyIdentifier = body.companyId || searchParams.get("companyId") || searchParams.get("adminSlug");

      if (!companyIdentifier) {
        return formatResponse(false, null, "Company identifier is required", 400);
      }

      const company = await resolveCompany(companyIdentifier);
      if (!company) {
        return formatResponse(false, null, "Company not found", 404);
      }

      const isStaff = canAccessDashboard(user) && (await resolveStaffCompany(user, company.id, CHECK_IN)).authorized;
      if (isStaff) {
        const tenant = await resolveAuthorizedCompany(user, company.id);
        if (!tenant.authorized) {
          return formatResponse(false, null, tenant.error || "Forbidden: Tenant access denied", tenant.status || 403);
        }
      }

      let consumerId: string | undefined;

  if (isStaff) {
    if (body.consumerId) {
      const c = await findMember(company.id, body.consumerId);
      if (c) consumerId = c.id;
    } else if (body.loginCode) {
      const c = await prisma.consumer.findFirst({
        where: { AND: [{ loginCode: body.loginCode.trim() }, memberWhere(company.id)] },
        select: { id: true },
      });
      if (c) consumerId = c.id;
    } else if (body.userId) {
      const c = await prisma.consumer.findFirst({
        where: { AND: [{ userId: body.userId }, memberWhere(company.id)] },
        select: { id: true },
      });
      if (c) consumerId = c.id;
    }
  } else {
    // Members can only check themselves in
    const ownConsumer = await prisma.consumer.findFirst({
      where: { AND: [{ userId: user.id }, memberWhere(company.id)] },
      select: { id: true },
    });
    if (ownConsumer) consumerId = ownConsumer.id;
  }

  if (!consumerId) {
    return formatResponse(false, null, "Valid member record not found for this gym", 404);
  }

  // A member cannot let themselves in from home: only the gym's own desk or kiosk records a visit.
  if (!isStaff) return formatResponse(false, null, "Show your entry code at the desk or type it at the kiosk.", 403);
  const result = await performGymCheckIn(company.id, {
    consumerId,
    locationId: body.locationId || undefined,
    method: body.method || CheckInMethod.MANUAL_STAFF,
    notes: body.notes,
  }).catch((error) => {
    if (error instanceof FitnessError) return error;
    throw error;
  });
  if (result instanceof FitnessError) return formatResponse(false, null, result.message, result.status);

  return formatResponse(result.success, result, result.message, result.success ? 200 : 403);
},
  { requireAuth: true }
);
