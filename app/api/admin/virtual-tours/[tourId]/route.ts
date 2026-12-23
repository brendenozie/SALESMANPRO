import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { ownsRecords } from "@/lib/auth/tenantRecords";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";

const tourSchema = z
  .object({
    title: z.string().min(1),
    location: z.string(),
    duration: z.union([z.string(), z.number()]),
    category: z.string(),
    videoUrl: z.string().min(1),
    thumbnailUrl: z.string(),
    description: z.string().nullable(),
    published: z.boolean(),
  })
  .partial();

const clearCache = (companyId: string) => cacheDel(`tenant:${companyId}:virtual-tours:*`).catch(() => {});

export const PUT = withApiHandler(
  async (request, { params, companyId }) => {
    if (!(await ownsRecords(companyId, "content", params.tourId))) {
      return formatResponse(false, null, "Virtual tour not found", 404);
    }
    const parsed = await parseJsonBody(request, tourSchema);
    if (!parsed.success) return parsed.response;
    const { videoUrl, duration, ...data } = parsed.data;
    const tour = await prisma.content.update({
      where: { id: params.tourId },
      data: { ...data, contentUrl: videoUrl, duration: duration === undefined ? undefined : parseFloat(String(duration)) || null },
    });
    await clearCache(companyId!);
    return formatResponse(true, { ...tour, videoUrl: tour.contentUrl }, "Virtual tour updated successfully.", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage", "property.manage"] },
);

export const DELETE = withApiHandler(
  async (_request, { params, companyId }) => {
    if (!(await ownsRecords(companyId, "content", params.tourId))) {
      return formatResponse(false, null, "Virtual tour not found", 404);
    }
    await prisma.content.delete({ where: { id: params.tourId } });
    await clearCache(companyId!);
    return formatResponse(true, null, "Virtual tour deleted successfully.", 200);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage", "property.manage"] },
);
