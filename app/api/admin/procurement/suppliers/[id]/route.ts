import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (_req: Request, context) => {
    try {
      const companyId = context.companyId;
      const params = await context.params;
      const id = params?.id;
      if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);
      if (!id || !isValidObjectId(id)) return formatResponse(false, null, "Valid supplier ID required", 400);

      const supplier = await prisma.supplier.findFirst({
        where: { id, companyId },
        include: {
          purchaseOrders: { orderBy: { issueDate: "desc" }, take: 10 },
          bills: { orderBy: { dueDate: "asc" }, take: 25 },
        },
      });

      if (!supplier) {
        return formatResponse(false, null, "Supplier not found", 404);
      }

      return formatResponse(true, supplier, "Supplier retrieved successfully", 200);
    } catch (error: any) {
      return formatResponse(false, null, "Failed to fetch supplier", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);

export const PATCH = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      const params = await context.params;
      const id = params?.id;
      if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);
      if (!id || !isValidObjectId(id)) return formatResponse(false, null, "Valid supplier ID required", 400);

      const existing = await prisma.supplier.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) return formatResponse(false, null, "Supplier not found", 404);

      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;

      const supplier = await prisma.supplier.update({
        where: { id: existing.id },
        data: {
          ...(body.name && { name: String(body.name).trim() }),
          ...(body.contactPerson !== undefined && { contactPerson: body.contactPerson }),
          ...(body.email !== undefined && { email: body.email }),
          ...(body.phone !== undefined && { phone: body.phone }),
          ...(body.address !== undefined && { address: body.address }),
          ...(body.taxPin !== undefined && { taxPin: body.taxPin }),
          ...(body.category && { category: body.category }),
          ...(body.paymentTerms && { paymentTerms: body.paymentTerms }),
          ...(body.status && { status: body.status }),
          ...(body.notes !== undefined && { notes: body.notes }),
        },
      });

      return formatResponse(true, supplier, "Supplier updated successfully", 200);
    } catch (error: any) {
      return formatResponse(false, null, "Failed to update supplier", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);

export const DELETE = withApiHandler(
  async (_req: Request, context) => {
    try {
      const companyId = context.companyId;
      const params = await context.params;
      const id = params?.id;
      if (!companyId) return formatResponse(false, null, "Authorized companyId required", 400);
      if (!id || !isValidObjectId(id)) return formatResponse(false, null, "Valid supplier ID required", 400);

      const existing = await prisma.supplier.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) return formatResponse(false, null, "Supplier not found", 404);

      await prisma.supplier.delete({ where: { id: existing.id } });
      return formatResponse(true, null, "Supplier deleted successfully", 200);
    } catch (error: any) {
      return formatResponse(false, null, "Failed to delete supplier", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);
