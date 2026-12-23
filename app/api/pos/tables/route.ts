import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { hasAnyPermission } from "@/lib/rbac/authorize";

const posBodySchema = z.object({}).passthrough();
// GET /api/pos/tables?companyId=...
export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) return NextResponse.json({ error: "Authorized companyId required" }, { status: 400 });

    try {
      let areas = await prisma.restaurantArea.findMany({
        where: { companyId, isActive: true },
        include: {
          tables: {
            where: { isActive: true },
            orderBy: { tableNumber: "asc" },
          },
        },
        orderBy: { sortOrder: "asc" },
        take: 50,
      });

      if (areas.length === 0) {
        const defaultArea = await prisma.restaurantArea.create({
          data: {
            companyId,
            name: "Main Dining",
            slug: "main-dining",
            sortOrder: 0,
          },
        });

        const tableData = [
          { companyId, areaId: defaultArea.id, tableNumber: "T1", name: "Table 1", capacity: 2, status: "AVAILABLE" as const },
          { companyId, areaId: defaultArea.id, tableNumber: "T2", name: "Table 2", capacity: 4, status: "AVAILABLE" as const },
          { companyId, areaId: defaultArea.id, tableNumber: "T3", name: "Table 3", capacity: 4, status: "AVAILABLE" as const },
          { companyId, areaId: defaultArea.id, tableNumber: "T4", name: "Table 4", capacity: 6, status: "AVAILABLE" as const },
          { companyId, areaId: defaultArea.id, tableNumber: "T5", name: "Table 5 (Booth)", capacity: 6, status: "AVAILABLE" as const },
          { companyId, areaId: defaultArea.id, tableNumber: "BAR1", name: "Bar Stool 1", capacity: 1, status: "AVAILABLE" as const },
          { companyId, areaId: defaultArea.id, tableNumber: "BAR2", name: "Bar Stool 2", capacity: 1, status: "AVAILABLE" as const },
        ];

        await prisma.restaurantTable.createMany({ data: tableData });

        areas = await prisma.restaurantArea.findMany({
          where: { companyId, isActive: true },
          include: {
            tables: { where: { isActive: true }, orderBy: { tableNumber: "asc" } },
          },
          orderBy: { sortOrder: "asc" },
          take: 50,
        });
      }

      return NextResponse.json({ areas });
    } catch (e: any) {
      console.error("[POS_TABLES_GET_ERROR]", e);
      return NextResponse.json({ error: "Failed to load tables" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["restaurant.view", "restaurant.manage", "pos.access"] },
);

// POST /api/pos/tables - Update status, open session, or create table
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const parsedBody = await parseJsonBody(req, posBodySchema);
      if (!parsedBody.success) return parsedBody.response;
      const body = parsedBody.data as any;
      const companyId = context.companyId;
      const { action, tableId, status, tableNumber, capacity, areaId, name } = body;

      if (!companyId) return NextResponse.json({ error: "Authorized companyId required" }, { status: 400 });

      if (action === "CREATE_TABLE" && !hasAnyPermission(context.authContext, ["restaurant.manage", "settings.store"])) {
        return NextResponse.json({ error: "Adding a table needs the restaurant or settings permission" }, { status: 403 });
      }
      if (action === "CREATE_TABLE") {
        const newTable = await prisma.restaurantTable.create({
          data: {
            companyId,
            tableNumber,
            name: name || `Table ${tableNumber}`,
            capacity: capacity || 4,
            areaId: areaId || null,
            status: "AVAILABLE",
          },
        });
        return NextResponse.json({ success: true, table: newTable }, { status: 201 });
      }

      if (action === "UPDATE_STATUS") {
        if (!tableId || !status) return NextResponse.json({ error: "tableId and status required" }, { status: 400 });

        const existing = await prisma.restaurantTable.findFirst({
          where: { id: tableId, companyId },
          select: { id: true },
        });
        if (!existing) {
          return NextResponse.json({ error: "Table not found" }, { status: 404 });
        }

        const updated = await prisma.restaurantTable.update({
          where: { id: existing.id },
          data: { status },
        });
        return NextResponse.json({ success: true, table: updated });
      }

      if (action === "TRANSFER_TABLE") {
        const { fromTableNumber, toTableNumber, orderId, staffId, staffName, reason } = body;
        if (!fromTableNumber || !toTableNumber) {
          return NextResponse.json({ error: "from and to table required" }, { status: 400 });
        }

        if (staffId && orderId) {
          await prisma.tableTransferAudit.create({
            data: {
              companyId,
              fromTableNumber,
              toTableNumber,
              orderId,
              staffId,
              staffName: staffName || "Staff",
              reason: reason || "Guest request",
            },
          }).catch(() => null);
        }

        await Promise.all([
          prisma.restaurantTable.updateMany({
            where: { companyId, tableNumber: fromTableNumber },
            data: { status: "AVAILABLE" },
          }),
          prisma.restaurantTable.updateMany({
            where: { companyId, tableNumber: toTableNumber },
            data: { status: "OCCUPIED" },
          }),
        ]);

        return NextResponse.json({ success: true, message: `Transferred from ${fromTableNumber} to ${toTableNumber}` });
      }

      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    } catch (e: any) {
      console.error("[POS_TABLES_POST_ERROR]", e);
      return NextResponse.json({ error: "Failed to process table action" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["restaurant.manage", "settings.store", "pos.access"] },
);
