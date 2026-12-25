import { NextRequest, NextResponse } from "next/server";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { findLogisticsCompany, loadSettings } from "@/lib/logistics/shipments";
import { onlineMethods } from "@/lib/logistics/shipmentPayment";
import { isMovingService } from "@/lib/logistics/settings";

/** What a logistics business tells the public: services, areas and ways to pay. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  }
  try {
    const { slug } = await params;
    const company = await findLogisticsCompany(slug);
    if (!company) return NextResponse.json({ success: false, error: "Business not found" }, { status: 404 });
    const settings = await loadSettings(company.id);
    const online = settings.acceptOnlinePayment ? await onlineMethods(company.id) : [];
    return NextResponse.json({
      success: true,
      currency: company.currency || "KES",
      services: settings.services.filter((s) => s.enabled).map((s) => ({ id: s.id, name: s.name, description: s.description, timing: s.timing, moving: isMovingService(s.id) })),
      zones: settings.zones,
      rates: {
        baseFee: settings.rates.baseFee, includedKm: settings.rates.includedKm, perKmRate: settings.rates.perKmRate,
        includedKg: settings.rates.includedKg, perKgRate: settings.rates.perKgRate, taxPercent: Math.round(settings.rates.taxRate * 10_000) / 100,
      },
      payment: { onDelivery: settings.acceptPayOnDelivery, online },
    });
  } catch (error) {
    console.error("[LOGISTICS_INFO_ERROR]", error);
    return NextResponse.json({ success: false, error: "Could not load this right now" }, { status: 500 });
  }
}
