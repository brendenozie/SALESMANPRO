import { formatResponse } from "@/lib/formatResponse";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { restaurantApi } from "@/lib/restaurant/api";
import {
  listIngredients,
  listIngredientStockLogs,
  createIngredient,
  updateIngredient,
  adjustIngredientStock,
} from "@/lib/pos/restaurantInventoryService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

async function handleGetIngredients(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const { searchParams } = new URL(req.url);
  const logsOnly = searchParams.get("logs") === "true";
  const ingredientId = searchParams.get("ingredientId") || undefined;

  if (logsOnly) {
    const logs = await listIngredientStockLogs(companyId, ingredientId, 150);
    return formatResponse(true, logs, "Ingredient stock logs retrieved", 200);
  }

  const items = await listIngredients(companyId);
  return formatResponse(true, items, "Ingredients retrieved", 200);
}

async function handlePostIngredient(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  if (!body.name) {
    return formatResponse(false, null, "Ingredient name is required", 400);
  }
  const created = await createIngredient(companyId, body);
  return formatResponse(true, created, "Ingredient created", 201);
}

async function handlePutIngredient(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { ingredientId, ...updates } = body;

  if (!ingredientId) {
    return formatResponse(false, null, "ingredientId is required", 400);
  }

  const updated = await updateIngredient(companyId, ingredientId, updates);
  return formatResponse(true, updated, "Ingredient updated", 200);
}

async function handlePatchIngredient(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { ingredientId, delta, changeType = "ADJUSTMENT", reason } = body;

  if (!ingredientId || typeof delta !== "number" || !Number.isFinite(delta) || !["RESTOCK", "WASTAGE", "ADJUSTMENT"].includes(changeType)) {
    return formatResponse(false, null, "ingredientId and numeric delta are required", 400);
  }

  const updated = await adjustIngredientStock(
    companyId,
    ingredientId,
    delta,
    changeType,
    reason,
    context.user?.name
  );
  return formatResponse(true, updated, "Ingredient stock adjusted", 200);
}

export const GET = restaurantApi(["restaurant.view", "restaurant.manage", "inventory.view"], handleGetIngredients, { requireAuth: true, requireTenant: true });
export const POST = restaurantApi(["restaurant.manage", "inventory.create"], handlePostIngredient, { requireAuth: true, requireTenant: true });
export const PUT = restaurantApi(["restaurant.manage", "inventory.edit"], handlePutIngredient, { requireAuth: true, requireTenant: true });
export const PATCH = restaurantApi(["restaurant.manage", "inventory.adjust"], handlePatchIngredient, { requireAuth: true, requireTenant: true });
