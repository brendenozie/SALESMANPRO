import prisma from "@/server/db/prismadb";
import { NotificationService } from "@/lib/notifications/notificationService";

const MASS_TO_G: Record<string, number> = {
  mg: 0.001,
  g: 1,
  kg: 1000,
};

const VOL_TO_ML: Record<string, number> = {
  ml: 1,
  l: 1000,
  tsp: 5,
  tbsp: 15,
  cup: 240,
};

/**
 * Converts a quantity from `fromUnit` to `toUnit` when both belong to the
 * same physical dimension (mass or volume). Falls back to `qty` if units match
 * or are incompatible (e.g. `pcs` vs `g`).
 */
export function convertIngredientQuantity(
  qty: number,
  fromUnit?: string | null,
  toUnit?: string | null
): number {
  const amount = Number(qty) || 0;
  if (!fromUnit || !toUnit) return amount;
  const f = fromUnit.trim().toLowerCase();
  const t = toUnit.trim().toLowerCase();
  if (f === t) return amount;

  if (f in MASS_TO_G && t in MASS_TO_G) {
    return (amount * MASS_TO_G[f]) / MASS_TO_G[t];
  }
  if (f in VOL_TO_ML && t in VOL_TO_ML) {
    return (amount * VOL_TO_ML[f]) / VOL_TO_ML[t];
  }
  return amount;
}

export async function listIngredients(companyId: string, branchId?: string) {
  return prisma.restaurantIngredient.findMany({
    where: { companyId, isActive: true, ...(branchId ? { branchId } : {}) },
    orderBy: { name: "asc" },
  });
}

export async function listIngredientStockLogs(
  companyId: string,
  ingredientId?: string,
  limit = 100
) {
  return prisma.ingredientStockLog.findMany({
    where: {
      companyId,
      ...(ingredientId ? { ingredientId } : {}),
    },
    include: {
      ingredient: { select: { id: true, name: true, unit: true } },
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(1, limit), 300),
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
    expiryDate?: string | Date | null;
  }
) {
  const initialStock = Math.max(0, Number(input.currentStock) || 0);
  const parsedExpiry = input.expiryDate ? new Date(input.expiryDate) : null;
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
      expiryDate: parsedExpiry && !isNaN(parsedExpiry.getTime()) ? parsedExpiry : null,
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

export async function updateIngredient(
  companyId: string,
  ingredientId: string,
  input: {
    name?: string;
    category?: string;
    unit?: string;
    minStock?: number;
    costPerUnit?: number;
    supplierName?: string | null;
    storageLocation?: string | null;
    expiryDate?: string | Date | null;
  }
) {
  const existing = await prisma.restaurantIngredient.findFirst({
    where: { id: ingredientId, companyId },
  });
  if (!existing) {
    throw new Error("Ingredient not found for this restaurant");
  }
  const parsedExpiry =
    input.expiryDate === null
      ? null
      : input.expiryDate
        ? new Date(input.expiryDate)
        : undefined;

  return prisma.restaurantIngredient.update({
    where: { id: existing.id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.category !== undefined ? { category: input.category.trim() || "General" } : {}),
      ...(input.unit !== undefined ? { unit: input.unit.trim() || existing.unit } : {}),
      ...(input.minStock !== undefined ? { minStock: Math.max(0, Number(input.minStock) || 0) } : {}),
      ...(input.costPerUnit !== undefined ? { costPerUnit: Math.max(0, Number(input.costPerUnit) || 0) } : {}),
      ...(input.supplierName !== undefined ? { supplierName: input.supplierName?.trim() || null } : {}),
      ...(input.storageLocation !== undefined ? { storageLocation: input.storageLocation?.trim() || null } : {}),
      ...(parsedExpiry !== undefined
        ? { expiryDate: parsedExpiry && !isNaN(parsedExpiry.getTime()) ? parsedExpiry : null }
        : {}),
    },
  });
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

export async function listRecipes(companyId: string, marketplaceListingId?: string, productId?: string) {
  return prisma.recipeItem.findMany({
    where: {
      companyId,
      ...(marketplaceListingId ? { marketplaceListingId } : {}),
      ...(productId ? { productId } : {}),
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
    marketplaceListingId?: string | null;
    productId?: string | null;
    ingredientId: string;
    quantityRequired: number;
    unit?: string;
    notes?: string;
  }
) {
  if (!input.marketplaceListingId && !input.productId) {
    throw new Error("Either productId or marketplaceListingId is required");
  }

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
      ingredientId: input.ingredientId,
      OR: [
        ...(input.productId ? [{ productId: input.productId }] : []),
        ...(input.marketplaceListingId ? [{ marketplaceListingId: input.marketplaceListingId }] : []),
      ],
    },
  });

  if (existing) {
    return prisma.recipeItem.update({
      where: { id: existing.id },
      data: {
        quantityRequired: qty,
        unit: input.unit || ingredient.unit,
        notes: input.notes ?? existing.notes,
        ...(input.productId && !existing.productId ? { productId: input.productId } : {}),
        ...(input.marketplaceListingId && !existing.marketplaceListingId
          ? { marketplaceListingId: input.marketplaceListingId }
          : {}),
      },
      include: { ingredient: true },
    });
  }

  return prisma.recipeItem.create({
    data: {
      companyId,
      marketplaceListingId: input.marketplaceListingId || null,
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
 * Computes total ingredient deductions needed for an order's items,
 * converting recipe units to ingredient stock units when compatible.
 * Pure helper exported for unit testing as well as transactional execution.
 */
export function computeRecipeDeductions(
  orderItems: Array<{
    marketplaceListingId?: string | null;
    productId?: string | null;
    quantity: number;
    selectedOptions?: unknown;
  }>,
  recipes: Array<{
    id?: string;
    marketplaceListingId?: string | null;
    productId?: string | null;
    ingredientId: string;
    quantityRequired: number;
    unit?: string | null;
    ingredient?: { unit?: string | null } | null;
  }>,
  modifierProductMap?: Map<string, string>
): Map<string, number> {
  const totals = new Map<string, number>();

  for (const item of orderItems) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const seenIngredientsForItem = new Set<string>();

    const matchingRecipes = recipes.filter(
      (r) =>
        (item.productId && r.productId === item.productId) ||
        (item.marketplaceListingId && r.marketplaceListingId === item.marketplaceListingId)
    );

    for (const rec of matchingRecipes) {
      // Prevent double-deduction if duplicate recipe rows exist for the same dish & ingredient
      if (seenIngredientsForItem.has(rec.ingredientId)) continue;
      seenIngredientsForItem.add(rec.ingredientId);

      const convertedQty = convertIngredientQuantity(
        rec.quantityRequired,
        rec.unit,
        rec.ingredient?.unit
      );
      const prev = totals.get(rec.ingredientId) || 0;
      totals.set(rec.ingredientId, prev + convertedQty * qty);
    }

    // Add-on / Modifier-level recipe deductions (e.g. "Extra Cheese", "Extra Patty")
    if (modifierProductMap && modifierProductMap.size > 0 && Array.isArray(item.selectedOptions)) {
      for (const opt of item.selectedOptions as Array<{ name?: string }>) {
        const optName = typeof opt?.name === "string" ? opt.name.trim().toLowerCase() : "";
        if (!optName) continue;
        const modProductId = modifierProductMap.get(optName);
        if (!modProductId || modProductId === item.productId) continue;

        const modRecipes = recipes.filter((r) => r.productId === modProductId);
        for (const rec of modRecipes) {
          const convertedQty = convertIngredientQuantity(
            rec.quantityRequired,
            rec.unit,
            rec.ingredient?.unit
          );
          const prev = totals.get(rec.ingredientId) || 0;
          totals.set(rec.ingredientId, prev + convertedQty * qty);
        }
      }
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
        select: {
          marketplaceListingId: true,
          productId: true,
          quantity: true,
          selectedOptions: true,
          // Recipes are usually written for the product, while a sale may name only its listing.
          marketplaceListing: { select: { productId: true } },
        },
      },
    },
  });

  if (!order || order.inventoryDeducted) {
    return { deducted: false, ingredientsUpdated: 0 };
  }
  for (const item of order.items) item.productId ??= item.marketplaceListing?.productId ?? null;

  const listingIds = order.items
    .map((i) => i.marketplaceListingId)
    .filter((id): id is string => Boolean(id));
  const productIds = order.items
    .map((i) => i.productId)
    .filter((id): id is string => Boolean(id));

  // Resolve any selectedOptions (add-ons/modifiers) to matching add-on Product IDs
  const optionNames = Array.from(
    new Set(
      order.items.flatMap((i) =>
        Array.isArray(i.selectedOptions)
          ? (i.selectedOptions as Array<{ name?: string }>)
              .map((o) => (typeof o?.name === "string" ? o.name.trim() : ""))
              .filter(Boolean)
          : []
      )
    )
  );

  const modifierProductMap = new Map<string, string>();
  if (optionNames.length > 0) {
    const matchedModProducts = await prisma.product
      .findMany({
        where: {
          companyId,
          OR: optionNames.map((n) => ({ name: { equals: n, mode: "insensitive" } })),
        },
        select: { id: true, name: true },
      })
      .catch(() => []);
    for (const mp of matchedModProducts) {
      modifierProductMap.set(mp.name.trim().toLowerCase(), mp.id);
    }
  }

  const allProductIds = Array.from(
    new Set([...productIds, ...Array.from(modifierProductMap.values())])
  );

  if (listingIds.length === 0 && allProductIds.length === 0) {
    return { deducted: false, ingredientsUpdated: 0 };
  }

  const recipes = await prisma.recipeItem.findMany({
    where: {
      companyId,
      OR: [
        ...(listingIds.length > 0 ? [{ marketplaceListingId: { in: listingIds } }] : []),
        ...(allProductIds.length > 0 ? [{ productId: { in: allProductIds } }] : []),
      ],
    },
    include: {
      ingredient: { select: { unit: true } },
    },
  });

  if (recipes.length === 0) {
    return { deducted: false, ingredientsUpdated: 0 };
  }

  const deductions = computeRecipeDeductions(order.items, recipes, modifierProductMap);
  if (deductions.size === 0) {
    return { deducted: false, ingredientsUpdated: 0 };
  }

  const low: Array<{ id: string; name: string; unit: string; left: number }> = [];
  await prisma.$transaction(async (tx) => {
    low.length = 0;
    const claim = await tx.customerOrder.updateMany({
      where: { id: orderId, companyId, inventoryDeducted: false },
      data: { inventoryDeducted: true },
    });
    if (claim.count === 0) return;

    for (const [ingredientId, amount] of deductions.entries()) {
      const ing = await tx.restaurantIngredient.findUnique({
        where: { id: ingredientId },
        select: { id: true, currentStock: true, name: true, unit: true, minStock: true },
      });
      if (!ing) continue;
      const stockBefore = ing.currentStock;
      const stockAfter = Math.max(0, stockBefore - amount);
      // Told once, when it crosses the line.
      if ((stockBefore > ing.minStock && stockAfter <= ing.minStock) || (stockBefore > 0 && stockAfter === 0)) {
        low.push({ id: ing.id, name: ing.name, unit: ing.unit, left: stockAfter });
      }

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
          // What actually left the shelf, so a cancellation never gives back more.
          quantityDelta: stockAfter - stockBefore,
          stockBefore,
          stockAfter,
          reason: `Order ${order.trackingNumber || order.id.slice(-6)}`,
          staffName: staffName || "System",
        },
      });
    }
  });

  for (const item of low) {
    await NotificationService.publishEvent({
      companyId, eventType: item.left === 0 ? "STOCKOUT_WARNING" : "LOW_STOCK_WARNING", severity: item.left === 0 ? "CRITICAL" : "WARNING",
      title: item.left === 0 ? `Out of ${item.name}` : `${item.name} is running low`,
      message: item.left === 0 ? `There is no ${item.name} left. Dishes that use it cannot be made.` : `${Number(item.left.toFixed(3))} ${item.unit} left.`,
      resourceType: "inventory", resourceId: item.id, actionUrl: "/admin/recipes", recipientPolicy: { type: "STORE_ADMINS" },
      channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"], idempotencyKey: `ingredient_${item.id}_${item.left === 0 ? "out" : "low"}_${orderId}`,
    }).catch(() => null);
  }
  return { deducted: true, ingredientsUpdated: deductions.size };
}

/**
 * Idempotently restores ingredient stock when a previously deducted restaurant
 * order is cancelled or voided.
 */
export async function restoreRecipeInventoryForOrder(
  companyId: string,
  orderId: string,
  staffName?: string
): Promise<{ restored: boolean; ingredientsUpdated: number }> {
  const order = await prisma.customerOrder.findFirst({
    where: { id: orderId, companyId },
    select: { id: true, trackingNumber: true, inventoryDeducted: true },
  });

  if (!order || !order.inventoryDeducted) {
    return { restored: false, ingredientsUpdated: 0 };
  }

  const saleLogs = await prisma.ingredientStockLog.findMany({
    where: { companyId, orderId, changeType: "SALE_DEDUCTION" },
  });

  if (saleLogs.length === 0) {
    return { restored: false, ingredientsUpdated: 0 };
  }

  let updatedCount = 0;

  await prisma.$transaction(async (tx) => {
    const claim = await tx.customerOrder.updateMany({
      where: { id: orderId, companyId, inventoryDeducted: true },
      data: { inventoryDeducted: false },
    });
    if (claim.count === 0) return;

    for (const log of saleLogs) {
      const restoreQty = Math.abs(Number(log.quantityDelta) || 0);
      if (restoreQty <= 0) continue;

      const ing = await tx.restaurantIngredient.findUnique({
        where: { id: log.ingredientId },
        select: { id: true, currentStock: true },
      });
      if (!ing) continue;

      const stockBefore = ing.currentStock;
      const stockAfter = stockBefore + restoreQty;

      await tx.restaurantIngredient.update({
        where: { id: ing.id },
        data: { currentStock: stockAfter },
      });
      await tx.ingredientStockLog.create({
        data: {
          companyId,
          ingredientId: ing.id,
          orderId,
          changeType: "ORDER_RESTORE",
          quantityDelta: restoreQty,
          stockBefore,
          stockAfter,
          reason: `Cancelled Order ${order.trackingNumber || order.id.slice(-6)}`,
          staffName: staffName || "System",
        },
      });
      updatedCount++;
    }
  });

  return { restored: updatedCount > 0, ingredientsUpdated: updatedCount };
}
