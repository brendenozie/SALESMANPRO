import { findForeignLink } from "@/lib/auth/tenantRecords";
import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

    const checkinSchema = z.object({
      name: z.string().trim().min(1, "Visitor name is required"),
      relation: z.string().trim().min(1, "Relation is required"),
      studentId: objectIdSchema.optional().nullable(),
      educatorId: objectIdSchema.optional().nullable(),
      idType: z.string().trim().optional(),
    });

    export const POST = withApiHandler(
      async (req, context) => {
        try {
      const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Company ID is required", 400);
  }

  const parsed = await parseJsonBody(req, checkinSchema);
  if (!parsed.success) {
      return parsed.response;
    }

  const { name, relation, studentId, educatorId, idType } = parsed.data;
  const foreign = await findForeignLink(companyId, { student: studentId, educator: educatorId });
  if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);

  const visitor = await prisma.hostelVisitor.create({
    data: {
      name,
      relation,
      studentId: studentId || undefined,
      educatorId: educatorId || undefined,
      idType: idType || "NATIONAL_ID",
      companyId,
      status: "ACTIVE",
      checkIn: new Date(),
    },
    include: {
      student: { select: { firstName: true } },
      educator: { include: { user: { select: { name: true } } } },
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:checkin:*`);
    await cacheDel(`admin:checkin:*`);
  } catch { }

  return formatResponse(true, visitor, "Visitor checked in successfully", 201);
} catch (err) {
  console.error("[HOSTEL_VISITOR_CHECKIN_ERROR]", err);
  return formatResponse(false, null, "Check-in failed", 500);
}
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
