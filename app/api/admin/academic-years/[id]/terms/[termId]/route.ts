import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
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
      const termId = context.params?.termId || context.params?.id;
      if (!companyId) return formatResponse(false, null, "Company context required", 400);
      if (!termId || !isValidObjectId(termId)) {
        return formatResponse(false, null, "Valid term ID required", 400);
      }

      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { name, startDate, endDate, termNumber } = body;

      const existing = await prisma.term.findFirst({
        where: { id: termId, companyId },
        select: { id: true },
      });
      if (!existing) return formatResponse(false, null, "Term not found", 404);

      const updatedTerm = await prisma.term.update({
        where: { id: existing.id },
        data: {
          name,
          startDate: startDate ? new Date(startDate) : undefined,
          endDate: endDate ? new Date(endDate) : undefined,
          termNumber: termNumber ? parseInt(String(termNumber), 10) : undefined,
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:terms:*`),
          cacheDel(`admin:terms:*`),
          cacheDel(`admin:terms:${companyId}:${updatedTerm.academicYearId}`),
          cacheDel(`tenant:${companyId}:academicSession:*`),
          cacheDel(`admin:academicSession:*`),
          cacheDel(`admin:academicSession:${companyId}:active`),
        ]);
      } catch (e) {}

      return formatResponse(true, updatedTerm, "Term updated successfully", 200);
    } catch (error) {
      return formatResponse(false, null, "Update lifecycle exception triggered", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);

export const PUT = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      const termId = context.params?.termId || context.params?.id;
      if (!companyId) return formatResponse(false, null, "Context values missing", 400);
      if (!termId || !isValidObjectId(termId)) {
        return formatResponse(false, null, "Valid term ID required", 400);
      }

      const raw_body = await req.json().catch(() => ({}));
      const parsed_body = portalPayloadSchema.safeParse(raw_body);
      if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
      const body = parsed_body.data as any;
      const existing = await prisma.term.findFirst({
        where: { id: termId, companyId },
        select: { id: true, academicYearId: true },
      });
      if (!existing) return formatResponse(false, null, "Term not found", 404);

      const academicYearId = body.academicYearId || existing.academicYearId;

      const activatedTerm = await prisma.$transaction(async (tx) => {
        await tx.term.updateMany({
          where: { academicYearId, companyId, isActive: true },
          data: { isActive: false },
        });

        return await tx.term.update({
          where: { id: existing.id },
          data: { isActive: true },
        });
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:terms:*`),
          cacheDel(`admin:terms:*`),
          cacheDel(`admin:terms:${companyId}:${academicYearId}`),
          cacheDel(`tenant:${companyId}:academicSession:*`),
          cacheDel(`admin:academicSession:*`),
          cacheDel(`admin:academicSession:${companyId}:active`),
        ]);
      } catch (e) {}

      return formatResponse(true, activatedTerm, "Term status marked active", 200);
    } catch (error) {
      return formatResponse(false, null, "Activation workflow crash", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);

export const DELETE = withApiHandler(
  async (_req: Request, context) => {
    try {
      const companyId = context.companyId;
      const termId = context.params?.termId || context.params?.id;
      if (!companyId) return formatResponse(false, null, "Verification parameters needed", 400);
      if (!termId || !isValidObjectId(termId)) {
        return formatResponse(false, null, "Valid term ID required", 400);
      }

      const existing = await prisma.term.findFirst({
        where: { id: termId, companyId },
        select: { id: true, academicYearId: true },
      });
      if (!existing) return formatResponse(false, null, "Term not found", 404);

      const term = await prisma.term.delete({
        where: { id: existing.id },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:terms:*`),
          cacheDel(`admin:terms:*`),
          cacheDel(`admin:terms:${companyId}:${term.academicYearId}`),
          cacheDel(`tenant:${companyId}:academicSession:*`),
          cacheDel(`admin:academicSession:*`),
          cacheDel(`admin:academicSession:${companyId}:active`),
        ]);
      } catch (e) {}

      return formatResponse(true, term, "Term deleted safely", 200);
    } catch (error) {
      return formatResponse(false, null, "Drop system record failure", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);
