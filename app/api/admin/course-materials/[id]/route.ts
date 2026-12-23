import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import prisma from "@/server/db/prismadb";
import { Prisma } from "@prisma/client";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const materialPatchSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  description: z.string().max(5000).optional().nullable(),
  fileUrl: z.string().max(2000).optional().nullable(),
  linkUrl: z.string().max(2000).optional().nullable(),
  type: z.string().max(100).optional(),
  uploadedById: z.string().optional().nullable(),
});

const MATERIAL_SELECT = {
  id: true,
  courseId: true,
  title: true,
  description: true,
  fileUrl: true,
  linkUrl: true,
  type: true,
  uploadedById: true,
  createdAt: true,
  updatedAt: true,
  course: { select: { title: true } },
};

const flattenMaterial = (m: any) => ({
  ...m,
  courseTitle: m.course?.title || "N/A",
  uploadedByName: "N/A",
  uploadedByEmail: "N/A",
  course: undefined,
  uploadedBy: undefined,
});

export const GET = withApiHandler(async (req, context) => {
  const { params } = context;
  if (!isValidObjectId(params?.id)) {
    return formatResponse(false, null, "Invalid material ID", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const cacheKey = buildTenantCacheKey(companyId, `course-materials:${params.id}`, {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const material = await prisma.courseMaterial.findFirst({
    where: { id: params.id, course: { companyId } },
    select: MATERIAL_SELECT,
  });

  if (!material) return formatResponse(false, null, "Material not found", 404);

  const flattened = flattenMaterial(material);
  try {
    await cacheSet(cacheKey, flattened, 60);
  } catch (e) { }

  return formatResponse(true, flattened);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { id: "courseMaterial", courseId: "course" } });

export const PATCH = withApiHandler(async (req, context) => {
  const { params } = context;
  if (!isValidObjectId(params?.id)) {
    return formatResponse(false, null, "Invalid material ID", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  const parsedBody = await parseJsonBody(req, materialPatchSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { title, description, fileUrl, linkUrl, type, uploadedById } = parsedBody.data;

  if (fileUrl && linkUrl) {
    return formatResponse(false, null, "Choose either a file or a link, not both.", 400);
  }

  try {
    const existing = await prisma.courseMaterial.findFirst({
      where: { id: params.id, course: { companyId } },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Material not found", 404);
    }

    const updated = await prisma.courseMaterial.update({
      where: { id: params.id },
      data: {
        ...(title !== undefined ? { title } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(type !== undefined ? { type } : {}),
        ...(uploadedById !== undefined ? { uploadedById } : {}),
        ...(fileUrl !== undefined ? { fileUrl } : {}),
        ...(linkUrl !== undefined ? { linkUrl } : {}),
      },
      select: MATERIAL_SELECT,
    });

    try {
      await cacheDel(`tenant:${companyId}:course-materials:*`);
      await cacheDel(`admin:course-materials:*`);
    } catch (e) { }
    return formatResponse(true, flattenMaterial(updated));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Material not found", 404);
    }
    throw error;
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "courseMaterial", courseId: "course" } });

export const DELETE = withApiHandler(async (req, context) => {
  const { params } = context;
  if (!isValidObjectId(params?.id)) {
    return formatResponse(false, null, "Invalid material ID", 400);
  }

  const authRes = await resolveAuthorizedCompany(context.user as any, context.companyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;

  try {
    const existing = await prisma.courseMaterial.findFirst({
      where: { id: params.id, course: { companyId } },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Material not found", 404);
    }

    await prisma.courseMaterial.delete({ where: { id: params.id } });

    try {
      await cacheDel(`tenant:${companyId}:course-materials:*`);
      await cacheDel(`admin:course-materials:*`);
    } catch (e) { }
    return formatResponse(true, { deletedId: params.id }, "Deleted successfully");
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Material not found", 404);
    }
    throw error;
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { id: "courseMaterial", courseId: "course" } });
