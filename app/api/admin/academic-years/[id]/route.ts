import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const PATCH = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      const id = context.params?.id;
      if (!companyId) return formatResponse(false, null, "Authorized company ID is required", 400);
      if (!id || !isValidObjectId(id)) return formatResponse(false, null, "Valid academic year ID required", 400);

      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { name, startDate, endDate, isActive } = body;

      const existing = await prisma.academicYear.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) return formatResponse(false, null, "Academic Year not found", 404);

      const academicYear = await prisma.academicYear.update({
        where: { id: existing.id },
        data: {
          name: name ? name : undefined,
          startDate: startDate ? new Date(startDate) : undefined,
          endDate: endDate ? new Date(endDate) : undefined,
          isActive: isActive !== undefined ? isActive : undefined,
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:academicYears:*`),
          cacheDel(`tenant:${companyId}:academic_years:*`),
          cacheDel(`admin:academicYears:*`),
          cacheDel(`tenant:${companyId}:academicSession:*`),
          cacheDel(`tenant:${companyId}:academic_session:*`),
          cacheDel(`admin:academicSession:*`),
          cacheDel(`admin:academicSession:${companyId}:active`),
        ]);
      } catch (e) {}

      return formatResponse(true, academicYear, "Academic Year updated", 200);
    } catch (error) {
      return formatResponse(false, null, "Update failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"], companyRecords: { id: "academicYear" } },
);

export const PUT = withApiHandler(
  async (_req: Request, context) => {
    try {
      const companyId = context.companyId;
      const id = context.params?.id;
      if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);
      if (!id || !isValidObjectId(id)) return formatResponse(false, null, "Valid academic year ID required", 400);

      const existing = await prisma.academicYear.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) return formatResponse(false, null, "Academic Year not found", 404);

      await prisma.$transaction([
        prisma.academicYear.updateMany({
          where: { companyId, isActive: true },
          data: { isActive: false },
        }),
        prisma.academicYear.update({
          where: { id: existing.id },
          data: { isActive: true },
        }),
      ]);

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:academicYears:*`),
          cacheDel(`tenant:${companyId}:academic_years:*`),
          cacheDel(`admin:academicYears:*`),
          cacheDel(`tenant:${companyId}:academicSession:*`),
          cacheDel(`tenant:${companyId}:academic_session:*`),
          cacheDel(`admin:academicSession:*`),
          cacheDel(`admin:academicSession:${companyId}:active`),
        ]);
      } catch (e) {}

      return formatResponse(true, null, "Academic Year activated successfully", 200);
    } catch (error) {
      return formatResponse(false, null, "Activation transaction step failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"], companyRecords: { id: "academicYear" } },
);

export const DELETE = withApiHandler(
  async (_req: Request, context) => {
    try {
      const companyId = context.companyId;
      const id = context.params?.id;
      if (!companyId) return formatResponse(false, null, "Authorized company ID missing", 400);
      if (!id || !isValidObjectId(id)) return formatResponse(false, null, "Valid academic year ID required", 400);

      const existing = await prisma.academicYear.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) return formatResponse(false, null, "Academic Year not found", 404);

      const academicYear = await prisma.academicYear.delete({
        where: { id: existing.id },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:academicYears:*`),
          cacheDel(`tenant:${companyId}:academic_years:*`),
          cacheDel(`admin:academicYears:*`),
          cacheDel(`tenant:${companyId}:academicSession:*`),
          cacheDel(`tenant:${companyId}:academic_session:*`),
          cacheDel(`admin:academicSession:*`),
          cacheDel(`admin:academicSession:${companyId}:active`),
        ]);
      } catch (e) {}

      return formatResponse(true, academicYear, "Academic Year deleted", 200);
    } catch (error) {
      return formatResponse(false, null, "Delete failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"], companyRecords: { id: "academicYear" } },
);
