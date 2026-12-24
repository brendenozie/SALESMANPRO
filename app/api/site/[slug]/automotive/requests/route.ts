import { NextRequest } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { findLeadCompany, resolveLeadListing } from "@/lib/properties/leads";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { createVehicleRequest, vehicleRequestSchema } from "@/lib/automotive/requests";

/** POST /api/site/[slug]/automotive/requests: a trade-in valuation or a financing request. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`vehicle-request:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) return formatResponse(false, null, "Too many requests. Try again in a minute", 429);
  try {
    const parsed = await parseJsonBody(req, vehicleRequestSchema);
    if (!parsed.success) return parsed.response;
    if (parsed.data.website) return formatResponse(true, null, "Request received", 201);
    const company = await findLeadCompany((await params).slug);
    if (!company || !isVehicleBusiness(company)) return formatResponse(false, null, "Dealership not found", 404);
    const { listing, problem } = await resolveLeadListing(company, parsed.data.vehicleId);
    if (problem) return formatResponse(false, null, problem.message, problem.status);
    const session = await getServerSession(authOptions).catch(() => null);
    const saved = await createVehicleRequest(company, parsed.data, listing, (session?.user as any)?.id);
    return formatResponse(true, { id: saved.id }, saved.repeated ? "We already have your request" : "Request received", saved.repeated ? 200 : 201);
  } catch (error) {
    console.error("[VEHICLE_REQUEST]", error);
    return formatResponse(false, null, "We could not send your request. Please try again", 500);
  }
}
