import { CONSUMER_CONTACT, withTenantNames } from "@/lib/properties/tenants";
import { findForeignLink } from "@/lib/auth/tenantRecords";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function checkinVisitor(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      if (!body.name) {
        return formatResponse(false, null, "Visitor name is required", 400);
      }

      const foreign = await findForeignLink(companyId, { student: body.studentId, educator: body.educatorId, hostelMember: body.hostelMemberId });
  if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);
  const visitor = await prisma.hostelVisitor.create({
        data: {
          name: body.name,
          contactNumber: body.contactNumber || undefined,
          relation: body.relation,
          ...(body.studentId && isValidObjectId(body.studentId) ? { studentId: body.studentId } : {}),
          ...(body.educatorId && isValidObjectId(body.educatorId) ? { educatorId: body.educatorId } : {}),
          ...(body.hostelMemberId && isValidObjectId(body.hostelMemberId)
            ? { hostelMemberId: body.hostelMemberId }
            : {}),
          idType: body.idType,
          idNumber: body.idNumber,
          companyId,
          status: "ACTIVE",
          checkIn: new Date(),
        },
      include: {
          student: { select: { firstName: true } },
          educator: { include: { user: { select: { name: true } } } },
          hostelMember: { include: { consumer: CONSUMER_CONTACT } },
        },
      });


      try {
        await cacheDel(`tenant:${companyId}:visitors:*`);
        await cacheDel(`tenant:${companyId}:checkin:*`);
        await cacheDel(`admin:checkin:*`);
      } catch (e) { }


      return formatResponse(true, withTenantNames(visitor), "Visitor checked in successfully", 201);
    } catch (err) {
      return formatResponse(false, null, "Check-in failed", 500);
    }
  }

  export const POST = withApiHandler(checkinVisitor, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["property.manage"],
  });
