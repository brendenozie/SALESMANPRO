import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

  async function checkinVisitor(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    try {
      const body = await req.json();
      if (!body.name) {
        return formatResponse(false, null, "Visitor name is required", 400);
      }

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
          hostelMember: { include: { consumer: { select: { name: true } } } },
        },
      });


      try {
        await cacheDel(`tenant:${companyId}:visitors:*`);
        await cacheDel(`tenant:${companyId}:checkin:*`);
        await cacheDel(`admin:checkin:*`);
      } catch (e) { }


      return formatResponse(true, visitor, "Visitor checked in successfully", 201);
    } catch (err) {
      return formatResponse(false, null, "Check-in failed", 500);
    }
  }

  export const POST = withApiHandler(checkinVisitor, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
  });
