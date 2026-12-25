import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { findLogisticsCompany } from "@/lib/logistics/shipments";
import { searchPlaces } from "@/lib/logistics/places";

/** Businesses do not record a country. The currency they trade in keeps suggestions near them. */
const COUNTRY_OF: Record<string, string> = { KES: "ke", UGX: "ug", TZS: "tz", RWF: "rw", ETB: "et", NGN: "ng", GHS: "gh", ZAR: "za" };

/** Address suggestions for the booking form. */
export async function GET(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`places:${ip}`, 40, 60_000)) return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  const params = new URL(req.url).searchParams;
  const company = await findLogisticsCompany(params.get("companySlug") || params.get("companyId"));
  if (!company) return NextResponse.json({ success: false, error: "Business not found" }, { status: 404 });
  // International services need addresses anywhere, so other countries are searched when the home country has nothing.
  const query = params.get("q") || "";
  const home = COUNTRY_OF[company.currency || "KES"] || "";
  let places = await searchPlaces(query, home);
  if (places?.length === 0 && home) places = await searchPlaces(query);
  return NextResponse.json({ success: places !== null, places: places || [] });
}
