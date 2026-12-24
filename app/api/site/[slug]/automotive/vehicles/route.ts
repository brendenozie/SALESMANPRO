import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { findLeadCompany } from "@/lib/properties/leads";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { getVehicleFacets, loadVehicles, searchVehicles } from "@/lib/automotive/publicVehicles";

/**
 * GET /api/site/[slug]/automotive/vehicles
 * The vehicles on show, with the same filters as the listings page. `ids=a,b` loads chosen ones, for comparing and
 * saved vehicles; `facets=1` adds the filter choices and counts.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`vehicles:${ip}`, TIER_LIMITS.standard.limit * 2, TIER_LIMITS.standard.windowMs)) return formatResponse(false, null, "Too many requests", 429);
  try {
    const company = await findLeadCompany((await params).slug);
    if (!company || !isVehicleBusiness(company)) return formatResponse(false, null, "Dealership not found", 404);
    const { ids, facets, limit, ...query } = Object.fromEntries(new URL(req.url).searchParams) as Record<string, string | undefined>;
    if (ids !== undefined) return formatResponse(true, { items: await loadVehicles(company.id, ids.split(",")) }, "OK", 200);
    const [result, choices] = await Promise.all([
      searchVehicles(company.id, query, Math.min(48, Math.max(1, Number(limit) || 12))),
      facets ? getVehicleFacets(company.id) : null,
    ]);
    return formatResponse(true, { ...result, ...(choices ? { facets: choices } : {}) }, "OK", 200);
  } catch (error) {
    console.error("[PUBLIC_VEHICLES]", error);
    return formatResponse(false, null, "Vehicles could not be loaded", 500);
  }
}
