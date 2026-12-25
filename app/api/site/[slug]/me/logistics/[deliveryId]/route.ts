import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getOrderViewer } from "@/lib/orders/orderViewer";
import prisma from "@/server/db/prismadb";
import { customerAct, findLogisticsCompany, ShipmentError } from "@/lib/logistics/shipments";
import { shipmentsOf } from "@/lib/logistics/customerShipments";

const bodySchema = z.object({}).passthrough();

/** A signed-in customer changes, cancels or writes about their own shipment. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ slug: string; deliveryId: string }> }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }
  try {
    const session = await getAuthSession();
    const viewer = await getOrderViewer(session?.user as any);
    if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { slug, deliveryId } = await params;
    if (!isValidObjectId(deliveryId)) return NextResponse.json({ error: "Invalid ID format" }, { status: 400 });
    const parsed = await parseJsonBody(req, bodySchema);
    if (!parsed.success) return parsed.response;
    const company = await findLogisticsCompany(slug);
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });
    const d = await prisma.delivery.findFirst({ where: { id: deliveryId, companyId: company.id, ...shipmentsOf(viewer) }, select: { id: true, companyId: true, customerName: true } });
    if (!d) return NextResponse.json({ error: "Delivery not found or access denied" }, { status: 404 });
    return NextResponse.json({ success: true, ...(await customerAct(d, parsed.data)) });
  } catch (error: any) {
    if (error instanceof ShipmentError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (String(error?.message).startsWith("Invalid delivery status")) return NextResponse.json({ error: "This shipment has moved on. Refresh the page." }, { status: 409 });
    console.error("[CUSTOMER_LOGISTICS_ACTION_ERROR]", error);
    return NextResponse.json({ error: "Failed to update booking" }, { status: 500 });
  }
}
