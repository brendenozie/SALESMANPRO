import { findForeignLink, ownsRecords } from "@/lib/auth/tenantRecords";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const putMaterialLogic = async (
  request: Request,
  context: { params: { id: string }; companyId?: string },
) => {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { title, type, fileUrl, linkUrl, courseId, lessonId } = body;

  if (!id) {
    return formatResponse(false, null, "Material ID is required", 400);
  }
  if (!(await ownsRecords(context.companyId, "courseMaterial", id))) {
    return formatResponse(false, null, "Material not found", 404);
  }
  const foreign = await findForeignLink(context.companyId, { course: courseId, lesson: lessonId });
  if (foreign) return formatResponse(false, null, `The selected ${foreign} was not found for this company`, 404);

  const updatedMaterial = await prisma.courseMaterial.update({
    where: { id },
    data: {
      title,
      type,
      fileUrl,
      linkUrl,
      course: courseId ? { connect: { id: courseId } } : undefined,
      lesson: lessonId
        ? { connect: { id: lessonId } }
        : lessonId === null
          ? { disconnect: true }
          : undefined,
    },
  });

  return formatResponse(
    true,
    updatedMaterial,
    "Material updated successfully",
    200,
  );
};

const deleteMaterialLogic = async (
  request: Request,
  context: { params: { id: string }; companyId?: string },
) => {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  if (!id) {
    return formatResponse(false, null, "Material ID is required", 400);
  }
  if (!(await ownsRecords(context.companyId, "courseMaterial", id))) {
    return formatResponse(false, null, "Material not found", 404);
  }

  await prisma.courseMaterial.delete({
    where: { id },
  });

  return formatResponse(true, null, "Material deleted successfully", 200);
};

export const PUT = withApiHandler(putMaterialLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] });
export const DELETE = withApiHandler(deleteMaterialLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] });
