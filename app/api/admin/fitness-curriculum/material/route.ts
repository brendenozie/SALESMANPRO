import { findForeignLink } from "@/lib/auth/tenantRecords";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const postMaterialLogic = async (request: Request, context: { companyId?: string }) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { title, type, fileUrl, linkUrl, courseId, lessonId, uploadedById } =
    body;

  if (!title || !courseId || !uploadedById) {
    return formatResponse(
      false,
      null,
      "Title, courseId, and uploadedById are required",
      400,
    );
  }

  const foreign = await findForeignLink(context.companyId, { course: courseId, lesson: lessonId });
  if (foreign) return formatResponse(false, null, `The selected ${foreign} was not found for this company`, 404);

  const newMaterial = await prisma.courseMaterial.create({
    data: {
      title,
      type: type || "DOCUMENT",
      fileUrl,
      linkUrl,
      course: { connect: { id: courseId } },
      // uploadedBy: { connect: { id: uploadedById } },
      uploadedById,
      lesson: lessonId ? { connect: { id: lessonId } } : undefined,
    },
  });

  return formatResponse(
    true,
    newMaterial,
    "Material attached successfully",
    201,
  );
};

export const POST = withApiHandler(postMaterialLogic, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] });
