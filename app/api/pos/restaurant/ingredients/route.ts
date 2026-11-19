import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import {
  listIngredients,
  createIngredient,
  adjustIngredientStock,
} from "@/lib/pos/restaurantInventoryService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

async function handleGetIngredients(_req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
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

async function handlePatchIngredient(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { ingredientId, delta, changeType = "ADJUSTMENT", reason } = body;

  if (!ingredientId || typeof delta !== "number") {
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

export const GET = withApiHandler(handleGetIngredients, { requireAuth: true, requireTenant: true });
export const POST = withApiHandler(handlePostIngredient, { requireAuth: true, requireTenant: true });
export const PATCH = withApiHandler(handlePatchIngredient, { requireAuth: true, requireTenant: true });
