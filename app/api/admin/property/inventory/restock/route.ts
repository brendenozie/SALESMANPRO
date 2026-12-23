import { cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function restockInventory(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Tenant context is required" }, { status: 403 });
    }

    try {
      const parsedBody = await parseJsonBody(req, portalPayloadSchema);
      if (!parsedBody.success) return parsedBody.response;
      const { items } = parsedBody.data as any;
      if (!Array.isArray(items) || items.length === 0) {
        return NextResponse.json({ error: "Items array is required" }, { status: 400 });
      }

      const updates = items
        .filter((item: any) => isValidObjectId(item.dbId) && Number(item.orderQty) > 0)
        .map((item: any) =>
          prisma.hostelInventory.updateMany({
            where: { id: item.dbId, companyId },
            data: { currentStock: { increment: Number(item.orderQty) } },
          })
        );

      await prisma.$transaction(updates);


      try {
        await cacheDel(`tenant:${companyId}:inventory:*`);
        await cacheDel(`tenant:${companyId}:restock:*`);
        await cacheDel(`admin:restock:*`);
      } catch (e) { }

      return NextResponse.json({ message: "Restock successful" }, { status: 200 });
    } catch (error) {
      return NextResponse.json({ error: "Restock failed" }, { status: 500 });
    }
  }

  export const POST = withApiHandler(restockInventory, {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["property.manage"],
  });
