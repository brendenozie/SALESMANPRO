import { findForeignLink } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";

const createVisitorSchema = z.object({
  name: z.string().trim().min(1, "Visitor name is required"),
  relation: z.string().trim().min(1, "Relation is required"),
  studentId: objectIdSchema.optional(),
  educatorId: objectIdSchema.optional(),
  idType: z.string().trim().optional(),
  idNumber: z.string().trim().optional(),
});

const patchVisitorSchema = z.object({
  id: objectIdSchema,
});

export const GET = withApiHandler(
  async (_req: Request, context) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);

    try {
      const cacheKey = buildTenantCacheKey(companyId, "visitors", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const visitors = await prisma.hostelVisitor.findMany({
        where: { companyId },
        include: {
          student: { select: { firstName: true, lastName: true } },
          educator: { include: { user: { select: { name: true } } } },
        },
        orderBy: { checkIn: "desc" },
        take: 200,
      });

      try {
        await cacheSet(cacheKey, visitors, 60);
      } catch (e) { }

      return formatResponse(true, visitors, "Visitors fetched successfully", 200);
    } catch (error) {
      return formatResponse(false, null, "Failed to fetch visitors", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);

      const parsed = await parseJsonBody(req, createVisitorSchema);
      if (!parsed.success) return parsed.response;

      const { name, relation, studentId, educatorId, idType, idNumber } = parsed.data;
      const foreign = await findForeignLink(companyId, { student: studentId, educator: educatorId });
      if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);

      const visitor = await prisma.hostelVisitor.create({
        data: {
          name,
          relation,
          studentId: studentId || null,
          educatorId: educatorId || null,
          idType: idType || "National ID",
          idNumber: idNumber || null,
          companyId,
          status: "ACTIVE",
          checkIn: new Date(),
        },
        include: {
          student: { select: { firstName: true, lastName: true } },
          educator: { include: { user: { select: { name: true } } } },
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:visitors:*`),
          cacheDel(`admin:visitors:*`),
        ]);
      } catch (e) { }

      return formatResponse(true, visitor, "Visitor registered successfully", 201);
    } catch (error: any) {
      console.error("[VISITOR_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to register visitor", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] },
);

export const PATCH = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);

      const parsed = await parseJsonBody(req, patchVisitorSchema);
      if (!parsed.success) return parsed.response;

      const existing = await prisma.hostelVisitor.findFirst({
        where: { id: parsed.data.id, companyId },
        select: { id: true },
      });
      if (!existing) return formatResponse(false, null, "Visitor not found", 404);

      const visitor = await prisma.hostelVisitor.update({
        where: { id: existing.id },
        data: {
          status: "CHECKED_OUT",
          checkOut: new Date(),
        },
        include: {
          student: { select: { firstName: true, lastName: true } },
          educator: { include: { user: { select: { name: true } } } },
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:visitors:*`),
          cacheDel(`admin:visitors:*`),
        ]);
      } catch (e) { }

      return formatResponse(true, visitor, "Visitor checked out successfully", 200);
    } catch (error) {
      return formatResponse(false, null, "Check-out failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] },
);

export const DELETE = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);

      const { searchParams } = new URL(req.url);
      const id = searchParams.get("id");

      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid visitor ID required", 400);
      }

      const existing = await prisma.hostelVisitor.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) return formatResponse(false, null, "Visitor not found", 404);

      await prisma.hostelVisitor.delete({
        where: { id: existing.id },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:visitors:*`),
          cacheDel(`admin:visitors:*`),
        ]);
      } catch (e) { }

      return formatResponse(true, null, "Visitor log deleted successfully", 200);
    } catch (error: any) {
      console.error("[VISITOR_DELETE_ERROR]", error);
      return formatResponse(false, null, "Failed to delete visitor log", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] },
);
