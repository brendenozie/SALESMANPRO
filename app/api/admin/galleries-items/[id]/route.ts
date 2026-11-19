import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
/**
 * PATCH: Update existing term details
 */
    export const PATCH = withApiHandler(
      async (req: NextRequest, context, routeContext: { params: Promise<{ id: string }> }) => {
        try {
          const parsedBody = await parseJsonBody(req, portalPayloadSchema);
          if (!parsedBody.success) return parsedBody.response;
          const { id } = await routeContext.params;
          if (!isValidObjectId(id)) {
            return formatResponse(false, null, "Invalid term ID", 400);
          }
          const companyId = context.companyId!;
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;

          const existing = await prisma.term.findFirst({
            where: { id, companyId },
            select: { id: true },
          });
          if (!existing) {
            return formatResponse(false, null, "Term not found", 404);
          }

          const updatedTerm = await prisma.term.update({
            where: { id },
            data: {
              name: body.name,
              startDate: body.startDate ? new Date(body.startDate) : undefined,
              endDate: body.endDate ? new Date(body.endDate) : undefined,
              termNumber: body.termNumber ? parseInt(body.termNumber, 10) : undefined,
            },
          });

      await cacheDel(`tenant:${updatedTerm.companyId}:terms:*`);
    await cacheDel(`admin:terms:*`);

    return formatResponse(true, updatedTerm, "Term updated successfully", 200);
  } catch (error: any) {
    return formatResponse(false, null, "Update failed", 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);

/**
 * PUT: Specific handler for Activating a Term
 * This ensures only one term is active per Academic Year
 */
    export const PUT = withApiHandler(
      async (req: NextRequest, context, routeContext: { params: Promise<{ id: string }> }) => {
        try {
          const { id } = await routeContext.params;
          if (!isValidObjectId(id)) {
            return formatResponse(false, null, "Invalid term ID", 400);
          }
          const companyId = context.companyId!;
          const { academicYearId } = parsedBody.data as any;

              const existing = await prisma.term.findFirst({
                where: { id, companyId },
                select: { id: true },
              });
              if(!existing) {
                return formatResponse(false, null, "Term not found", 404);
              }

                const activatedTerm = await prisma.$transaction(async (tx) => {
                  await tx.term.updateMany({
                    where: { academicYearId, companyId, isActive: true },
                    data: { isActive: false },
                  });

                  return await tx.term.update({
                    where: { id },
                    data: { isActive: true },
                  });
                });

              await cacheDel(`tenant:${companyId}:terms:*`);
              await cacheDel(`admin:terms:*`);

      return formatResponse(true, activatedTerm, "Term activated successfully", 200);
        } catch (error: any) {
          return formatResponse(false, null, "Activation failed", 500);
        }
      },
      { requireAuth: true, requireTenant: true, requireRateLimit: true }
    );

    /**
     * DELETE: Remove a term
     */
        export const DELETE = withApiHandler(
          async (_req: NextRequest, context, routeContext: { params: Promise<{ id: string }> }) => {
            try {
              const { id } = await routeContext.params;
              if (!isValidObjectId(id)) {
                return formatResponse(false, null, "Invalid term ID", 400);
              }
              const companyId = context.companyId!;

              const existing = await prisma.term.findFirst({
                where: { id, companyId },
                select: { id: true },
              });
              if (!existing) {
                return formatResponse(false, null, "Term not found", 404);
              }

      const term = await prisma.term.delete({
            where: { id },
          });

        await cacheDel(`tenant:${term.companyId}:terms:*`);
        await cacheDel(`admin:terms:*`);

        return formatResponse(true, term, "Term deleted successfully", 200);
      } catch (error: any) {
        return formatResponse(false, null, "Delete failed", 500);
      }
    },
    { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
