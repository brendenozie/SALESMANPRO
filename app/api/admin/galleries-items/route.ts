import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { cacheDel } from "@/lib/cache";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";

const portalPayloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(async (request, context) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant companyId is required", 400);
  }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { galleryId, images } = body;

  if (!isValidObjectId(galleryId) || !Array.isArray(images) || images.length === 0) {
    return formatResponse(false, null, "Gallery ID and images required", 400);
  }
  if (images.some((image: any) => !image || typeof image.url !== "string" || !image.url.trim())) {
    return formatResponse(false, null, "Each media item must include a URL", 400);
  }

  const gallery = await prisma.gallery.findFirst({
    where: { id: galleryId, companyId },
    select: { id: true },
  });
  if (!gallery) return formatResponse(false, null, "Gallery not found", 404);

  const created = await prisma.$transaction(
    images.map(
      (
        img: {
          url: string;
          caption?: string | null;
          altText?: string | null;
          featured?: boolean;
        },
        index: number,
      ) =>
        prisma.galleryItem.create({
          data: {
            galleryId,
            imageUrl: img.url,
            caption: img.caption || null,
            altText: img.altText || null,
            featured: img.featured ?? false,
            order: index,
          },
        }),
    ),
  );

  try {
    await cacheDel(`admin:galleries:${companyId}`);
  } catch {}
  return formatResponse(true, created, "Media items added", 201);
}, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.publish"], companyRecords: { galleryId: "gallery" } });

export const PATCH = withApiHandler(async (request, context) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant companyId is required", 400);
  }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { id, caption, altText, featured } = body;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid item ID", 400);
  }

  const existing = await prisma.galleryItem.findUnique({
    where: { id },
    select: { id: true, galleryId: true },
  });
  const gallery = existing
    ? await prisma.gallery.findFirst({
        where: { id: existing.galleryId, companyId },
        select: { id: true },
      })
    : null;
  if (!existing || !gallery) {
    return formatResponse(false, null, "Gallery item not found", 404);
  }

  const updated = await prisma.galleryItem.update({
    where: { id },
    data: {
      ...(caption !== undefined ? { caption } : {}),
      ...(altText !== undefined ? { altText } : {}),
      ...(featured !== undefined ? { featured } : {}),
    },
  });

  try {
    await cacheDel(`admin:galleries:${companyId}`);
  } catch {}

  return formatResponse(true, updated, "Gallery item updated", 200);
}, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.publish"], companyRecords: { galleryId: "gallery" } });

export const DELETE = withApiHandler(async (request, context) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant companyId is required", 400);
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (typeof id !== "string" || !isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid item ID", 400);
  }

  const item = await prisma.galleryItem.findUnique({
    where: { id },
    select: { id: true, galleryId: true },
  });

  const gallery = item
    ? await prisma.gallery.findFirst({
        where: { id: item.galleryId, companyId },
        select: { id: true },
      })
    : null;
  if (!item || !gallery) {
    return formatResponse(false, null, "Gallery item not found", 404);
  }

  await prisma.galleryItem.delete({ where: { id } });

  try {
    await cacheDel(`admin:galleries:${companyId}`);
  } catch {}

  return formatResponse(true, null, "Deleted", 200);
}, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.publish"], companyRecords: { galleryId: "gallery" } });
