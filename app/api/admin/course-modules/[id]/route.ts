import { cacheDel } from "@/lib/cache";
import { courseWriteRefusal } from "@/lib/lms/teaching";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import prisma from "@/server/db/prismadb";
import { Prisma } from "@prisma/client";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const ALLOWED_LMS_MODELS = ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"] as const;

export const GET = withApiHandler(async (req, context: any) => {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const { id } = await Promise.resolve(context.params);
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const mod = await prisma.module.findUnique({
    where: { id },
    include: {
      lessons: { orderBy: { order: "asc" } },
      course: { select: { id: true, title: true, companyId: true } },
    },
  });

  if (!mod) return formatResponse(false, null, "Module not found", 404);
  return formatResponse(true, mod, "Module fetched", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { id: "module", courseId: "course" } });

export const PATCH = withApiHandler(async (req, context: any) => {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const { id } = await Promise.resolve(context.params);
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId;
  const { title, description, order, isPublished } = body;

  try {
    const existing = await prisma.module.findUnique({ where: { id } });
    if (!existing) return formatResponse(false, null, "Module not found", 404);
    if (companyId && existing.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: cross-tenant module access", 403);
    }
    {
      const refusal = await courseWriteRefusal(context.authContext, existing.companyId, existing.courseId, {});
      if (refusal) return formatResponse(false, null, refusal.message, refusal.status);
    }
    await assertEducationModel(existing.companyId, [...ALLOWED_LMS_MODELS], "Course curriculum builder");

    const updated = await prisma.module.update({
      where: { id },
      data: {
        ...(title !== undefined ? { title } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(order !== undefined ? { order: Number(order) } : {}),
        ...(isPublished !== undefined ? { isPublished: Boolean(isPublished) } : {}),
      },
      include: { lessons: { orderBy: { order: "asc" } } },
    });

    try {
      await cacheDel(`tenant:${existing.companyId}:course:curriculum:${updated.courseId}`);
    } catch { }

    return formatResponse(true, updated, "Module updated", 200);
  } catch (error) {
    if (error instanceof EducationModelError) {
      const errMessage = error.message;
      return formatResponse(false, null, errMessage, error.statusCode);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Module not found", 404);
    }
    throw error;
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "module", courseId: "course" } });

export const DELETE = withApiHandler(async (req, context: any) => {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(req.url);
  const companyId = context.companyId;

  try {
    const existing = await prisma.module.findUnique({ where: { id } });
    if (!existing) return formatResponse(false, null, "Module not found", 404);
    if (companyId && existing.companyId !== companyId) {
      return formatResponse(false, null, "Forbidden: cross-tenant module access", 403);
    }
    {
      const refusal = await courseWriteRefusal(context.authContext, existing.companyId, existing.courseId, {});
      if (refusal) return formatResponse(false, null, refusal.message, refusal.status);
    }
    await assertEducationModel(existing.companyId, [...ALLOWED_LMS_MODELS], "Course curriculum builder");

    await prisma.module.delete({ where: { id } });

    try {
      await cacheDel(`tenant:${existing.companyId}:course:curriculum:${existing.courseId}`);
    } catch { }

    return formatResponse(true, { deletedId: id }, "Module deleted successfully", 200);
  } catch (error) {
    if (error instanceof EducationModelError) {
      const errMessage = error.message;
      return formatResponse(false, null, errMessage, error.statusCode);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Module not found", 404);
    }
    throw error;
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "module", courseId: "course" } });
