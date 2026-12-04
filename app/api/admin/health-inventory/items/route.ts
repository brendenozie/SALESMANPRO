import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";
import { clampLimit } from "@/lib/api/pagination";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

async function getInventoryItems(
  request: Request,
  context: { params?: { adminSlug?: string }; companyId?: string; user?: any },
) {
  const { searchParams } = new URL(request.url);
  const requestedIdentifier =
    context.params?.adminSlug ||
    searchParams.get("companyId") ||
    searchParams.get("slug");

  const resolved = await resolveAuthorizedHealthcareCompany(
    context.companyId,
    requestedIdentifier,
    context.user?.role,
  );
  if (resolved.error) return resolved.error;
  const companyId = resolved.company.id;

  const filterCategory = searchParams.get("category");
  const lowStockFilter = searchParams.get("lowStock");
  const searchKeyword = searchParams.get("search");
  const page = parseInt(searchParams.get("page") || "1", 10);
  const limit = clampLimit(searchParams.get("limit"), 10, 100);
  const sortBy = searchParams.get("sortBy") || "name";
  const sortOrder = searchParams.get("sortOrder") || "asc";

  const validSortBy = ["name", "quantity", "updatedAt"];
  if (!validSortBy.includes(sortBy)) {
    return formatResponse(false, null, "Invalid sortBy parameter", 400);
  }
  const validSortOrder = ["asc", "desc"];
  if (!validSortOrder.includes(sortOrder)) {
    return formatResponse(false, null, "Invalid sortOrder parameter", 400);
  }

  const cacheKey = buildTenantCacheKey(companyId, "items", {
    limit,
    page,
    sortBy,
    sortOrder,
    filterCategory,
    lowStockFilter,
    searchKeyword,
  });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const whereClause: any = { companyId };

  if (filterCategory && filterCategory !== "All") {
    whereClause.product = {
      productCategory: { name: filterCategory },
    };
  }

  if (lowStockFilter === "true") {
    whereClause.quantity = {
      lte: prisma.inventoryItem.fields.reorderThreshold,
    };
  }

  if (searchKeyword) {
    whereClause.product = {
      ...whereClause.product,
      OR: [
        { name: { contains: searchKeyword, mode: "insensitive" } },
        { description: { contains: searchKeyword, mode: "insensitive" } },
      ],
    };
  }

  let orderByClause: any = {};
  if (sortBy === "name") {
    orderByClause = { product: { name: sortOrder } };
  } else {
    orderByClause = { [sortBy]: sortOrder };
  }

  const [inventoryItems, totalItems] = await prisma.$transaction([
    prisma.inventoryItem.findMany({
      where: whereClause,
      orderBy: orderByClause,
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        quantity: true,
        reorderThreshold: true,
        updatedAt: true,
        product: {
          select: {
            name: true,
            productCategory: { select: { name: true } },
          },
        },
      },
    }),
    prisma.inventoryItem.count({ where: whereClause }),
  ]);

  const formattedInventory = inventoryItems.map((item) => ({
    id: item.id,
    name: item.product?.name || "N/A Product",
    category: item.product?.productCategory?.name || "Uncategorized",
    stock: item.quantity,
    minStock: item.reorderThreshold || 0,
    lastUpdated: item.updatedAt
      ? new Date(item.updatedAt).toISOString().split("T")[0]
      : "N/A",
  }));

  const payload = {
    inventory: formattedInventory,
    totalItems,
    totalPages: Math.ceil(totalItems / limit),
    currentPage: page,
  };

  try {
    await cacheSet(cacheKey, payload, 60);
  } catch (e) {
    console.error("Error caching inventory items:", e);
  }

  return formatResponse(true, payload, "Inventory items fetched successfully", 200);
}

async function createOrRestockItem(
  request: Request,
  context: { params?: { adminSlug?: string }; companyId?: string; user?: any },
) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  const { productId, quantity, reorderThreshold, companyId: bodyCompanyId } = body;
  const resolved = await resolveAuthorizedHealthcareCompany(
    context.companyId,
    context.params?.adminSlug || bodyCompanyId,
    context.user?.role,
  );
  if (resolved.error) return resolved.error;
  const companyId = resolved.company.id;

  if (!productId || quantity === undefined) {
    return formatResponse(false, null, "Missing required fields: productId, quantity", 400);
  }
  const parsedQuantity = parseInt(quantity, 10);
  if (isNaN(parsedQuantity) || parsedQuantity < 0) {
    return formatResponse(false, null, "Quantity must be a non-negative number.", 400);
  }

  const product = await prisma.product.findUnique({
    where: { id: productId, companyId },
    select: { id: true, name: true },
  });
  if (!product) {
    return formatResponse(
      false,
      null,
      "Product not found or not associated with this company",
      404,
    );
  }

  let inventoryItem = await prisma.inventoryItem.findFirst({
    where: { productId: product.id, companyId },
  });

  let logEntry;
  let responseMessage = "";
  const actorUserId = context.user?.id;

  if (inventoryItem) {
    const transactionResult = await prisma.$transaction(async (tx) => {
      const updatedItem = await tx.inventoryItem.update({
        where: { id: inventoryItem!.id },
        data: {
          quantity: { increment: parsedQuantity },
          reorderThreshold:
            reorderThreshold !== undefined
              ? parseInt(reorderThreshold, 10)
              : inventoryItem!.reorderThreshold,
          updatedAt: new Date(),
        },
      });
      const log = await tx.inventoryLog.create({
        data: {
          inventoryId: updatedItem.id,
          action: "RESTOCK",
          quantity: parsedQuantity,
          userId: actorUserId,
          details: `Stock increased by ${parsedQuantity}`,
        },
      });
      return { updatedItem, log };
    });
    inventoryItem = transactionResult.updatedItem;
    logEntry = transactionResult.log;
    responseMessage = "Inventory item restocked successfully";
  } else {
    const transactionResult = await prisma.$transaction(async (tx) => {
      const newItem = await tx.inventoryItem.create({
        data: {
          productId: product.id,
          companyId,
          quantity: parsedQuantity,
          reorderThreshold: reorderThreshold !== undefined ? parseInt(reorderThreshold, 10) : 0,
        },
      });
      const log = await tx.inventoryLog.create({
        data: {
          inventoryId: newItem.id,
          action: "INITIAL_ADD",
          quantity: parsedQuantity,
          userId: actorUserId,
          details: "New product added to inventory",
        },
      });
      return { newItem, log };
    });
    inventoryItem = transactionResult.newItem;
    logEntry = transactionResult.log;
    responseMessage = "New inventory item added successfully";
  }

  try {
    await cacheDel(`tenant:${companyId}:items:*`);
    await cacheDel(`tenant:${companyId}:health-inventory:*`);
    await cacheDel(`admin:items:*`);
  } catch (e) {}

  return formatResponse(
    true,
    { item: inventoryItem, logId: logEntry.id },
    responseMessage,
    201,
  );
}

export const GET = withApiHandler(getInventoryItems, {
  requireAuth: true,
  allowedRoles: HEALTHCARE_STAFF_ROLES,
});
export const POST = withApiHandler(createOrRestockItem, {
  requireAuth: true,
  allowedRoles: HEALTHCARE_STAFF_ROLES,
});
