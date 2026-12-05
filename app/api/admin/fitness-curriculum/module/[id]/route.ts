import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const putModuleLogic = async (
  request: Request,
  context: { params: { id: string } },
) => {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId || (context as any)?.user?.companyId || (await request.clone().json().catch(() => ({}))).companyId;
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { title, description, courseId, order, isPublished } = body;

  if (!id) {
    return formatResponse(false, null, "Module ID is required", 400);
  }

  const updatedModule = await prisma.module.update({
    where: { id },
    data: {
      title,
      description,
      isPublished: isPublished !== undefined ? Boolean(isPublished) : undefined,
      order: order !== undefined ? parseInt(order) : undefined,
      course: courseId ? { connect: { id: courseId } } : undefined,
      company: companyId ? { connect: { id: companyId } } : undefined,
    },
  });

  return formatResponse(
    true,
    updatedModule,
    "Module updated successfully",
    200,
  );
};

const deleteModuleLogic = async (
  request: Request,
  context: { params: { id: string } },
) => {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  if (!id) {
    return formatResponse(false, null, "Module ID is required", 400);
  }

  await prisma.module.delete({
    where: { id },
  });

  return formatResponse(true, null, "Module deleted successfully", 200);
};

export const PUT = withApiHandler(putModuleLogic, { requireAuth: true, requireTenant: true });
export const DELETE = withApiHandler(deleteModuleLogic, { requireAuth: true, requireTenant: true });
