import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const poSchema = z.object({
  vendorId: objectIdSchema,
  items: z
    .array(
      z.object({
        dbId: objectIdSchema,
        orderQty: z.number().positive(),
        unitPrice: z.number().nonnegative().optional(),
      })
    )
    .min(1, "At least one item is required"),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return NextResponse.json({ error: "Company ID is required" }, { status: 400 });
      }

      const parsed = await parseJsonBody(req, poSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { vendorId, items } = parsed.data;

      const [company, vendor] = await Promise.all([
        prisma.company.findUnique({ where: { id: companyId } }),
        prisma.hostelVendor.findFirst({ where: { id: vendorId, companyId } }),
      ]);

      if (!vendor) {
        return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
      }

      const itemIds = items.map((i) => i.dbId);
      const validItems = await prisma.hostelInventory.findMany({
        where: { id: { in: itemIds }, companyId },
        select: { id: true },
        take: 500,
      });
      if (validItems.length !== new Set(itemIds).size) {
        return NextResponse.json({ error: "One or more inventory items not found" }, { status: 404 });
      }

      const poNumber = `PO-${Date.now().toString().slice(-6)}`;
      const totalAmount = items.reduce(
        (sum, item) => sum + item.orderQty * (item.unitPrice || 0),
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
            create: items.map((item) => ({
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
      console.error("[HOSTEL_INVENTORY_PO_ERROR]", error);
      return NextResponse.json({ error: "Failed to generate PO" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
