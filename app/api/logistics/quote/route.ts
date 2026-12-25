import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { priceLines, priceShipment } from "@/lib/logistics/settings";
import { findLogisticsCompany, loadSettings, readShipment, ShipmentError } from "@/lib/logistics/shipments";

const bodySchema = z.object({}).passthrough();

/** The price a booking would have. Uses the same reading and rates as the booking itself. */
export async function POST(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  }
  try {
    const parsed = await parseJsonBody(req, bodySchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data as any;
    const company = await findLogisticsCompany(body.companyId || body.companySlug);
    if (!company) return NextResponse.json({ success: false, error: "Business not found" }, { status: 404 });
    const settings = await loadSettings(company.id);
    const currency = company.currency || "KES";
    const price = priceShipment(settings, currency, readShipment(settings, body));
    return NextResponse.json({
      success: true,
      currency,
      needsQuote: !price.priced,
      reason: price.priced ? null : price.reason,
      message: price.priced
        ? null
        : price.reason === "TOO_FAR"
          ? "This trip is longer than our standard rates cover. Send the request and we will reply with a price."
          : "Choose both addresses from the suggestions to see the price now, or send the request and we will reply with one.",
      zone: price.zone ? { name: price.zone.name, timing: price.zone.timing } : null,
      quote: price.priced ? price.quote : null,
      lines: price.priced ? priceLines(price.quote) : [],
    });
  } catch (error: any) {
    if (error instanceof ShipmentError) return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    console.error("[LOGISTICS_QUOTE_ERROR]", error);
    return NextResponse.json({ success: false, error: "Failed to calculate quote" }, { status: 500 });
  }
}
