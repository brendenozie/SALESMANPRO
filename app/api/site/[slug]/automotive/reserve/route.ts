import { NextRequest } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { cacheDel } from "@/lib/cache";
import { findLeadCompany, resolveLeadListing } from "@/lib/properties/leads";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { requestReservation } from "@/lib/automotive/deals";
import { resolveBuyer, resolveDealAgent } from "@/lib/automotive/requests";
import { vehiclePrice } from "@/lib/automotive/vehicleStatus";

const METHODS = { MPESA: "M-Pesa", BANK_TRANSFER: "bank transfer", CARD: "card", CASH: "cash at the showroom" } as const;
const schema = z.object({
  vehicleId: z.string().trim().min(1, "Choose a vehicle").max(60),
  customerName: z.string().trim().min(1, "Enter your name").max(150),
  customerPhone: z.string().trim().min(7, "Enter your phone number").max(40),
  customerEmail: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  /** How they would like to pay the deposit. Nothing is charged here. */
  paymentMethod: z.enum(["MPESA", "BANK_TRANSFER", "CARD", "CASH"]).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  website: z.string().max(500).optional().nullable(),
});

/**
 * POST /api/site/[slug]/automotive/reserve
 * Asks the dealership to hold a vehicle. The vehicle stays on sale until staff confirm (lib/automotive/deals.ts).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`vehicle-reserve:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) return formatResponse(false, null, "Too many requests. Try again in a minute", 429);
  try {
    const parsed = await parseJsonBody(req, schema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;
    if (body.website) return formatResponse(true, null, "Reservation requested", 201);

    const company = await findLeadCompany((await params).slug);
    if (!company || !isVehicleBusiness(company)) return formatResponse(false, null, "Dealership not found", 404);
    const { listing, problem } = await resolveLeadListing(company, body.vehicleId, "BUY");
    if (problem) return formatResponse(false, null, problem.message, problem.status);
    if (!listing) return formatResponse(false, null, "Vehicle not found", 404);

    const session = await getServerSession(authOptions).catch(() => null);
    const [clientId, handler] = await Promise.all([
      resolveBuyer({ userId: (session?.user as any)?.id, name: body.customerName, email: body.customerEmail }),
      resolveDealAgent(company, listing),
    ]);
    if (!handler) return formatResponse(false, null, "This dealership cannot take reservations online yet. Please contact them", 409);

    const { deal, repeated } = await requestReservation(company, {
      vehicle: { id: listing.id, name: listing.name, price: vehiclePrice(listing) },
      client: { id: clientId, name: body.customerName, email: body.customerEmail, phone: body.customerPhone },
      agent: handler.agent,
      listingAgentId: handler.listed,
      notes: [body.paymentMethod ? `Would like to pay the deposit by ${METHODS[body.paymentMethod]}.` : "", body.notes || ""].filter(Boolean).join("\n") || null,
    });
    await cacheDel(`tenant:${company.id}:offers:*`).catch(() => {});
    return formatResponse(true, { reference: deal.reference, status: deal.status, vehicleName: deal.propertyName }, repeated ? "We already have your request" : "Reservation requested", repeated ? 200 : 201);
  } catch (error) {
    console.error("[VEHICLE_RESERVE]", error);
    return formatResponse(false, null, "We could not send your request. Please try again", 500);
  }
}
