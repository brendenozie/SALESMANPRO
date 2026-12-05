import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const postModuleLogic = async (request: Request, context: any) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context?.user?.companyId || body.companyId;
  const { title, description, courseId, order, isPublished } = body;

  if (!title || !courseId || !companyId) {
    return formatResponse(
      false,
      null,
      "Title, courseId, and companyId are required",
      400,
    );
  }

  const newModule = await prisma.module.create({
    data: {
      title,
      description,
      order: order !== undefined ? parseInt(order) : 1,
      isPublished: Boolean(isPublished),
      course: { connect: { id: courseId } },
      company: { connect: { id: companyId } },
    },
  });

  return formatResponse(true, newModule, "Module created successfully", 201);
};

export const POST = withApiHandler(postModuleLogic, { requireAuth: true, requireTenant: true });
