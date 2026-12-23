import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { getPropertyInsights, searchProperties } from "@/lib/properties/publicSearch";

/** Public: how many open properties each location and agent has, for the landing page cards, and the featured ones. */
async function getInsights(_request: Request, context: HandlerContext) {
  const slug = String(context.params?.slug || "");
  const company = await prisma.company.findFirst({ where: { slug }, select: { id: true, currency: true, deletedAt: true } });
  if (!company || company.deletedAt) return formatResponse(false, null, "Company not found", 404);

  const key = buildTenantCacheKey(company.id, "properties", { insights: true });
  const cached = await cacheGet(key).catch(() => null);
  if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  const [figures, featured] = await Promise.all([getPropertyInsights(company.id), searchProperties(company.id, { featured: "true" })]);
  const insights = { ...figures, featured: featured.items, currency: company.currency || "KES" };
  await cacheSet(key, insights, 60).catch(() => {});
  return formatResponse(true, insights, "Property figures fetched", 200);
}

export const GET = withApiHandler(getInsights, { requireAuth: false, requireRateLimit: true });
