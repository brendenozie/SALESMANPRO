import { formatResponse } from "@/lib/formatResponse";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { restaurantApi } from "@/lib/restaurant/api";
import {
  listRestaurantTables,
  createRestaurantTable,
  updateTableStatus,
  updateRestaurantTable,
  deleteRestaurantTable,
} from "@/lib/pos/restaurantService";
import { TableStatus } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

async function handleGetTables(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const { searchParams } = new URL(req.url);
  const areaId = searchParams.get("areaId") || undefined;

  const tables = await listRestaurantTables(companyId, areaId);
  return formatResponse(true, tables, "Restaurant tables retrieved", 200);
}

async function handlePostTables(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const {
    tableNumber,
    name,
    capacity,
    areaId,
    tableId,
    status,
    batch,
  } = body;

  if (tableId && status) {
    const updated = await updateTableStatus(companyId, tableId, status as TableStatus);
    return formatResponse(true, updated, "Table status updated", 200);
  }

  // Whoever serves tables may change a table's status. Laying out the floor needs more.
  const staff = context.authContext;
  if (!staff?.isSuperAdmin && !staff?.isCompanyOwner && !["restaurant.manage", "settings.store"].some((p) => (staff?.permissions as string[])?.includes(p))) {
    return formatResponse(false, null, "You do not have permission to change the floor plan.", 403);
  }

  if (Array.isArray(batch) && batch.length > 0) {
    const createdTables = [];
    for (const item of batch) {
      if (!item.tableNumber) continue;
      const t = await createRestaurantTable({
        companyId,
        tableNumber: item.tableNumber,
        name: item.name,
        capacity: item.capacity || 1,
        areaId: item.areaId || areaId,
      });
      createdTables.push(t);
    }
    return formatResponse(true, createdTables, `Successfully created ${createdTables.length} tables`, 201);
  }

  if (!tableNumber) {
    return formatResponse(false, null, "tableNumber is required", 400);
  }

  const table = await createRestaurantTable({
    companyId,
    tableNumber,
    name,
    capacity,
    areaId,
  });

  return formatResponse(true, table, "Table created successfully", 201);
}

async function handlePutTables(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const {
    tableId,
    tableNumber,
    name,
    capacity,
    areaId,
    status,
    isActive,
    qrCode,
  } = body;

  if (!tableId) {
    return formatResponse(false, null, "tableId is required", 400);
  }

  const updated = await updateRestaurantTable(companyId, tableId, {
    tableNumber,
    name,
    capacity,
    areaId,
    status,
    isActive,
    qrCode,
  });

  return formatResponse(true, updated, "Table updated successfully", 200);
}

async function handleDeleteTables(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const { searchParams } = new URL(req.url);
  const tableId = searchParams.get("tableId");

  if (!tableId) {
    return formatResponse(false, null, "tableId parameter is required", 400);
  }

  await deleteRestaurantTable(companyId, tableId);
  return formatResponse(true, null, "Table deleted successfully", 200);
}

export const GET = restaurantApi(["restaurant.view", "restaurant.manage", "pos.access"], handleGetTables, { requireAuth: true, requireTenant: true });
export const POST = restaurantApi(["restaurant.manage", "settings.store", "pos.access"], handlePostTables, { requireAuth: true, requireTenant: true });
export const PUT = restaurantApi(["restaurant.manage", "settings.store"], handlePutTables, { requireAuth: true, requireTenant: true });
export const DELETE = restaurantApi(["restaurant.manage", "settings.store"], handleDeleteTables, { requireAuth: true, requireTenant: true });
