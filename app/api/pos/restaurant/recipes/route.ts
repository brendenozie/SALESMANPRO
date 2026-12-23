import { formatResponse } from "@/lib/formatResponse";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { restaurantApi } from "@/lib/restaurant/api";
import {
  listRecipes,
  upsertRecipeItem,
  deleteRecipeItem,
} from "@/lib/pos/restaurantInventoryService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

async function handleGetRecipes(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const { searchParams } = new URL(req.url);
  const marketplaceListingId = searchParams.get("marketplaceListingId") || undefined;
  const productId = searchParams.get("productId") || undefined;

  const recipes = await listRecipes(companyId, marketplaceListingId, productId);
  return formatResponse(true, recipes, "Recipes retrieved", 200);
}

async function handlePostRecipe(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { marketplaceListingId, productId, ingredientId, quantityRequired, unit, notes } = body;

  if ((!marketplaceListingId && !productId) || !ingredientId || !quantityRequired) {
    return formatResponse(
      false,
      null,
      "productId or marketplaceListingId, ingredientId, and quantityRequired are required",
      400
    );
  }

  const item = await upsertRecipeItem(companyId, {
    marketplaceListingId,
    productId,
    ingredientId,
    quantityRequired: Number(quantityRequired),
    unit,
    notes,
  });
  return formatResponse(true, item, "Recipe item saved", 201);
}

async function handleDeleteRecipe(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const { searchParams } = new URL(req.url);
  const recipeItemId = searchParams.get("recipeItemId");
  if (!recipeItemId) {
    return formatResponse(false, null, "recipeItemId is required", 400);
  }

  await deleteRecipeItem(companyId, recipeItemId);
  return formatResponse(true, null, "Recipe item removed", 200);
}

export const GET = restaurantApi(["restaurant.view", "restaurant.manage", "inventory.view"], handleGetRecipes, { requireAuth: true, requireTenant: true });
export const POST = restaurantApi(["restaurant.manage", "inventory.edit"], handlePostRecipe, { requireAuth: true, requireTenant: true });
export const DELETE = restaurantApi(["restaurant.manage", "inventory.edit"], handleDeleteRecipe, { requireAuth: true, requireTenant: true });
