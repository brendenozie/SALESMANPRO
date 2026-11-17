import prisma from "@/server/db/prismadb";

export async function listIngredients(companyId: string, branchId?: string) {
  return prisma.restaurantIngredient.findMany({
    where: { companyId, isActive: true, ...(branchId ? { branchId } : {}) },
    orderBy: { name: "asc" },
  });
}

export async function createIngredient(
  companyId: string,
  input: {
    branchId?: string | null;
    name: string;
    sku?: string;
    category?: string;
    unit?: string;
    currentStock?: number;
    minStock?: number;
    costPerUnit?: number;
    supplierName?: string;
    storageLocation?: string;
  }
) {
  const initialStock = Math.max(0, Number(input.currentStock) || 0);
  const created = await prisma.restaurantIngredient.create({
    data: {
      companyId,
      branchId: input.branchId || null,
      name: input.name.trim(),
      sku: input.sku?.trim() || null,
      category: input.category?.trim() || "General",
      unit: input.unit?.trim() || "pcs",
      currentStock: initialStock,
      minStock: Math.max(0, Number(input.minStock) || 0),
      costPerUnit: Math.max(0, Number(input.costPerUnit) || 0),
      supplierName: input.supplierName?.trim() || null,
      storageLocation: input.storageLocation?.trim() || null,
      isActive: true,
    },
  });

  if (initialStock > 0) {
    await prisma.ingredientStockLog.create({
      data: {
        companyId,
        ingredientId: created.id,
        changeType: "RESTOCK",
        quantityDelta: initialStock,
        stockBefore: 0,
        stockAfter: initialStock,
        reason: "Opening stock",
      },
    });
  }

  return created;
}

export async function adjustIngredientStock(
  companyId: string,
  ingredientId: string,
  delta: number,
  changeType: "RESTOCK" | "WASTAGE" | "ADJUSTMENT",
  reason?: string,
  staffName?: string
) {
  const ingredient = await prisma.restaurantIngredient.findFirst({
    where: { id: ingredientId, companyId },
  });
  if (!ingredient) {
    throw new Error("Ingredient not found for this restaurant");
  }

  const stockBefore = ingredient.currentStock;
  const stockAfter = Math.max(0, stockBefore + Number(delta));

  const [updated] = await prisma.$transaction([
    prisma.restaurantIngredient.update({
      where: { id: ingredient.id },
      data: { currentStock: stockAfter },
    }),
    prisma.ingredientStockLog.create({
      data: {
        companyId,
        ingredientId: ingredient.id,
        changeType,
        quantityDelta: Number(delta),
        stockBefore,
        stockAfter,
        reason: reason || changeType,
        staffName: staffName || "Staff",
      },
    }),
  ]);

  return updated;
}

export async function listRecipes(companyId: string, marketplaceListingId?: string) {
  return prisma.recipeItem.findMany({
    where: {
      companyId,
      ...(marketplaceListingId ? { marketplaceListingId } : {}),
    },
    include: {
      ingredient: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function upsertRecipeItem(
  companyId: string,
  input: {
    marketplaceListingId: string;
    productId?: string | null;
    ingredientId: string;
    quantityRequired: number;
    unit?: string;
    notes?: string;
  }
) {
  const ingredient = await prisma.restaurantIngredient.findFirst({
    where: { id: input.ingredientId, companyId },
  });
  if (!ingredient) {
    throw new Error("Ingredient not found for this restaurant");
  }

  const qty = Number(input.quantityRequired);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error("quantityRequired must be greater than 0");
  }

  const existing = await prisma.recipeItem.findFirst({
    where: {
      companyId,
      marketplaceListingId: input.marketplaceListingId,
      ingredientId: input.ingredientId,
    },
  });

  if (existing) {
    return prisma.recipeItem.update({
      where: { id: existing.id },
      data: {
        quantityRequired: qty,
        unit: input.unit || ingredient.unit,
        notes: input.notes ?? existing.notes,
      },
      include: { ingredient: true },
    });
  }

  return prisma.recipeItem.create({
    data: {
      companyId,
      marketplaceListingId: input.marketplaceListingId,
      productId: input.productId || null,
      ingredientId: input.ingredientId,
      quantityRequired: qty,
      unit: input.unit || ingredient.unit,
      notes: input.notes || null,
    },
    include: { ingredient: true },
  });
}

export async function deleteRecipeItem(companyId: string, recipeItemId: string) {
  const existing = await prisma.recipeItem.findFirst({
    where: { id: recipeItemId, companyId },
    select: { id: true },
  });
  if (!existing) {
    throw new Error("Recipe item not found");
  }
  return prisma.recipeItem.delete({ where: { id: recipeItemId } });
}

/**
 * Computes total ingredient deductions needed for an order's items.
 * Pure helper exported for unit testing as well as transactional execution.
 */
export function computeRecipeDeductions(
  orderItems: Array<{ marketplaceListingId?: string | null; productId?: string | null; quantity: number }>,
  recipes: Array<{ marketplaceListingId?: string | null; productId?: string | null; ingredientId: string; quantityRequired: number }>
): Map<string, number> {
  const totals = new Map<string, number>();

  for (const item of orderItems) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const matchingRecipes = recipes.filter(
      (r) =>
        (item.marketplaceListingId && r.marketplaceListingId === item.marketplaceListingId) ||
        (item.productId && r.productId === item.productId)
    );
    for (const rec of matchingRecipes) {
      const prev = totals.get(rec.ingredientId) || 0;
      totals.set(rec.ingredientId, prev + rec.quantityRequired * qty);
    }
  }

  return totals;
}

/**
 * Idempotently deducts ingredient stock for a restaurant order based on defined recipes.
 * Never double-deducts if `order.inventoryDeducted` is already true.
 */
export async function deductRecipeInventoryForOrder(
  companyId: string,
  orderId: string,
  staffName?: string
): Promise<{ deducted: boolean; ingredientsUpdated: number }> {
  const order = await prisma.customerOrder.findFirst({
    where: { id: orderId, companyId },
    include: {
      items: {
        select: { marketplaceListingId: true, productId: true, quantity: true },
      },
    },
  });

  if (!order || order.inventoryDeducted) {
    return { deducted: false, ingredientsUpdated: 0 };
  }

  const listingIds = order.items
    .map((i) => i.marketplaceListingId)
    .filter((id): id is string => Boolean(id));
  const productIds = order.items
    .map((i) => i.productId)
    .filter((id): id is string => Boolean(id));

  if (listingIds.length === 0 && productIds.length === 0) {
    return { deducted: false, ingredientsUpdated: 0 };
  }

  const recipes = await prisma.recipeItem.findMany({
    where: {
      companyId,
      OR: [
        ...(listingIds.length > 0 ? [{ marketplaceListingId: { in: listingIds } }] : []),
        ...(productIds.length > 0 ? [{ productId: { in: productIds } }] : []),
      ],
    },
  });

  if (recipes.length === 0) {
    return { deducted: false, ingredientsUpdated: 0 };
  }

  const deductions = computeRecipeDeductions(order.items, recipes);
  if (deductions.size === 0) {
    return { deducted: false, ingredientsUpdated: 0 };
  }

  await prisma.$transaction(async (tx) => {
    const claim = await tx.customerOrder.updateMany({
      where: { id: orderId, companyId, inventoryDeducted: false },
      data: { inventoryDeducted: true },
    });
    if (claim.count === 0) return;

    for (const [ingredientId, amount] of deductions.entries()) {
      const ing = await tx.restaurantIngredient.findUnique({
        where: { id: ingredientId },
        select: { id: true, currentStock: true },
      });
      if (!ing) continue;
      const stockBefore = ing.currentStock;
      const stockAfter = Math.max(0, stockBefore - amount);

      await tx.restaurantIngredient.update({
        where: { id: ingredientId },
        data: { currentStock: stockAfter },
      });
      await tx.ingredientStockLog.create({
        data: {
          companyId,
          ingredientId,
          orderId,
          changeType: "SALE_DEDUCTION",
          quantityDelta: -amount,
          stockBefore,
          stockAfter,
          reason: `Order ${order.trackingNumber || order.id.slice(-6)}`,
          staffName: staffName || "System",
        },
      });
    }
  });

  return { deducted: true, ingredientsUpdated: deductions.size };
}
