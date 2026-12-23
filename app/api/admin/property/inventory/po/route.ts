import { ownsRecords } from "@/lib/auth/tenantRecords";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function createPO(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Tenant context is required" }, { status: 403 });
    }

    try {
      const parsedBody = await parseJsonBody(req, portalPayloadSchema);
      if (!parsedBody.success) return parsedBody.response;
      const { vendorId, items } = parsedBody.data as any;
      if (!isValidObjectId(vendorId) || !Array.isArray(items) || items.length === 0) {
        return NextResponse.json({ error: "Valid vendorId and items are required" }, { status: 400 });
      }

      const [company, vendor] = await Promise.all([
        prisma.company.findUnique({ where: { id: companyId } }),
      prisma.hostelVendor.findFirst({ where: { id: vendorId, companyId } }),
      ]);

      if (!vendor) {
        return NextResponse.json({ error: "Vendor not found for this tenant" }, { status: 404 });
      }

      if (!(await ownsRecords(companyId, "hostelInventory", items.map((item: any) => item.dbId)))) {
      return NextResponse.json({ error: "One or more inventory items not found" }, { status: 404 });
    }

    const poNumber = `PO-${Date.now().toString().slice(-6)}`;
      const totalAmount = items.reduce(
        (sum: number, item: any) => sum + item.orderQty * (item.unitPrice || 0),
        0
      );

      const poRecord = await prisma.purchaseOrder.create({
        data: {
          poNumber,
          vendorId,
          companyId,
          totalAmount,
          status: "SENT",
          items: {
            create: items.map((item: any) => ({
              inventoryId: item.dbId,
              quantity: item.orderQty,
            unitPrice: item.unitPrice || 0,
      })),
    },
  },
});

    return NextResponse.json({
    success: true,
    poData: { ...poRecord, company, vendor, items },
  });
} catch (error) {
  return NextResponse.json({ error: "Failed to generate PO" }, { status: 500 });
}
}

export const POST = withApiHandler(createPO, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.manage"],
});
