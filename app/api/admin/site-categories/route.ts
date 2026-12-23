import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(async (request) => {
  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get("companyId") || "platform";

  const cacheKey = buildTenantCacheKey(companyId, "companycategory", {});
  
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const categories = await prisma.companyCategory.findMany({
    take: 100,
    include: {
      _count: {
        select: {
          companies: true,
          variants: true,
        },
      },
      variants: {
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { name: "asc" },
  });

  try {
    await cacheSet(cacheKey, categories, 60);
  } catch (e) {}

  return formatResponse(true, categories, "Fetched", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["products.view", "products.edit", "settings.company"] });

export const POST = withApiHandler(async (request, context) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const { name, icon, variants = [], status = "active" } = body;

  const category = await prisma.companyCategory.create({
    data: {
      name,
      icon,
      status,
      variants: {
        create: variants.map((v: any) => ({
          name: v.name,
          link: v.link,
          description: v.description,
          tag: v.tag || "Standard",
          desktopPreviewImage: v.desktopPreviewImage,
          mobilePreviewImage: v.mobilePreviewImage,
        })),
      },
    },
    include: { variants: true },
  });

  // Purge the cache
  try {
    await cacheDel(`tenant:*:companycategory:*`);
    await cacheDel(`admin:companycategory:*`);
  } catch (e) {}
  
  return formatResponse(true, category, "Category Created", 201);
}, {
  // The industry list is shared by every store, so only the platform team changes it.
  allowedRoles: ["SUPER_ADMIN"],
});
