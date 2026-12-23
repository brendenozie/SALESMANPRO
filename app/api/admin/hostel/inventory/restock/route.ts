import { NextResponse } from "next/server";
import { z } from "zod";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const restockSchema = z.object({
  items: z
    .array(
      z.object({
        dbId: objectIdSchema,
        orderQty: z.number().positive(),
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

      const parsed = await parseJsonBody(req, restockSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { items } = parsed.data;
      const itemIds = items.map((i) => i.dbId);

      const validItems = await prisma.hostelInventory.findMany({
        where: { id: { in: itemIds }, companyId },
        select: { id: true },
        take: 500,
      });

      if (validItems.length !== new Set(itemIds).size) {
        return NextResponse.json({ error: "One or more inventory items not found" }, { status: 404 });
      }

      const updates = items.map((item) =>
        prisma.hostelInventory.update({
          where: { id: item.dbId },
          data: { currentStock: { increment: item.orderQty } },
        })
      );

      await prisma.$transaction(updates);

      try {
        await cacheDel(`tenant:${companyId}:restock:*`);
        await cacheDel(`admin:restock:*`);
      } catch { }

      return NextResponse.json({ message: "Restock successful" }, { status: 200 });
    } catch (error) {
      console.error("[HOSTEL_RESTOCK_ERROR]", error);
      return NextResponse.json({ error: "Restock failed" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
