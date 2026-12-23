import { formatResponse } from "@/lib/formatResponse";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { restaurantApi } from "@/lib/restaurant/api";
import {
  listRestaurantAreas,
  createRestaurantArea,
  updateRestaurantArea,
  deleteRestaurantArea,
} from "@/lib/pos/restaurantService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

async function handleGetAreas(_req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const areas = await listRestaurantAreas(companyId);
  return formatResponse(true, areas, "Restaurant areas retrieved", 200);
}

async function handlePostArea(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { name, description } = body;

  if (!name) {
    return formatResponse(false, null, "name is required", 400);
  }

  const area = await createRestaurantArea(companyId, name, description);
  return formatResponse(true, area, "Area created successfully", 201);
}

async function handlePutArea(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { areaId, name, description, sortOrder, isActive } = body;

  if (!areaId) {
    return formatResponse(false, null, "areaId is required", 400);
  }

  const updated = await updateRestaurantArea(companyId, areaId, {
    name,
    description,
    sortOrder,
    isActive,
  });

  return formatResponse(true, updated, "Area updated successfully", 200);
}

async function handleDeleteArea(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const { searchParams } = new URL(req.url);
  const areaId = searchParams.get("areaId");

  if (!areaId) {
    return formatResponse(false, null, "areaId parameter is required", 400);
  }

  await deleteRestaurantArea(companyId, areaId);
  return formatResponse(true, null, "Area deleted successfully", 200);
}

export const GET = restaurantApi(["restaurant.view", "restaurant.manage", "pos.access"], handleGetAreas, { requireAuth: true, requireTenant: true });
export const POST = restaurantApi(["restaurant.manage", "settings.store"], handlePostArea, { requireAuth: true, requireTenant: true });
export const PUT = restaurantApi(["restaurant.manage", "settings.store"], handlePutArea, { requireAuth: true, requireTenant: true });
export const DELETE = restaurantApi(["restaurant.manage", "settings.store"], handleDeleteArea, { requireAuth: true, requireTenant: true });
