import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { visibleDeliveries } from "@/lib/logistics/staffAccess";
import { bookShipment, findLogisticsCompany, ShipmentError } from "@/lib/logistics/shipments";
import { listShipments } from "@/lib/logistics/shipmentList";

const bodySchema = z.object({}).passthrough();
const GUARD = { requireAuth: true, requireTenant: true, requireRateLimit: true, companyRecords: { consumerId: "consumer" } } as const;

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const q = new URL(req.url).searchParams;
      const data = await listShipments(context.companyId!, {
        bucket: q.get("bucket"), search: q.get("search"), page: Number(q.get("page")) || 1, scope: visibleDeliveries(context),
      });
      return NextResponse.json({ success: true, ...data });
    } catch (error) {
      console.error("[SHIPMENTS_GET_ERROR]", error);
      return NextResponse.json({ success: false, message: "Failed to fetch shipments" }, { status: 500 });
    }
  },
  { ...GUARD, requiredPermissions: ["logistics.view", "logistics.manage"] },
);

/** A booking taken by phone or at the counter. Priced by the same rates as the website, unless a price was agreed. */
export const POST = withApiHandler(
  async (req, context) => {
    try {
      const parsed = await parseJsonBody(req, bodySchema);
      if (!parsed.success) return parsed.response;
      const body = parsed.data as any;
      const company = await findLogisticsCompany(context.companyId);
      if (!company) return NextResponse.json({ success: false, message: "Business not found" }, { status: 404 });
      const booked = await bookShipment({
        company, body, staff: { id: context.user!.id, name: context.user!.name || "Our team" },
        agreedPrice: body.agreedPrice === "" || body.agreedPrice === undefined ? null : body.agreedPrice,
      });
      return NextResponse.json({
        success: true, duplicate: booked.duplicate,
        message: booked.delivery.totalAmount === null ? "Shipment saved. Send the customer a price to continue." : "Shipment created successfully",
        data: { id: booked.delivery.id, trackingNumber: booked.delivery.trackingNumber, status: booked.delivery.status, total: booked.delivery.totalAmount },
      }, { status: 201 });
    } catch (error: any) {
      if (error instanceof ShipmentError) return NextResponse.json({ success: false, message: error.message }, { status: error.status });
      console.error("[SHIPMENTS_POST_ERROR]", error);
      return NextResponse.json({ success: false, message: "Failed to create shipment" }, { status: 500 });
    }
  },
  { ...GUARD, requiredPermissions: ["logistics.manage"] },
);

export const dynamic = "force-dynamic";
