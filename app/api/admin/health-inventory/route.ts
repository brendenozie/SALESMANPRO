import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
  resolveScopedCompanyId,
} from "@/lib/healthcare/auth";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  async function getHealthInventory(
    request: Request,
  context: { params?: { adminSlug?: string }; companyId?: string; user?: any },
  ) {
  const { searchParams } = new URL(request.url);
  const resolved = await resolveAuthorizedHealthcareCompany(
    context.companyId,
    context.params?.adminSlug || searchParams.get("companyId"),
    context.user?.role,
  );
  if (resolved.error) return resolved.error;
  const companyId = resolved.company.id;

  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const statusFilter = searchParams.get("status") || "ALL";

  const cacheKey = buildTenantCacheKey(companyId, "health-inventory", {
    search,
    statusFilter,
  });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const items = await prisma.inventoryItem.findMany({
      take: 500,
      where: { companyId },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            costPrice: true,
            sellingPrice: true,
            productCategory: { select: { name: true } },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

  let formatted = items.map((item) => {
      const stock = item.quantity ?? 0;
      const minStock = item.reorderThreshold ?? 0;
      const status =
        stock <= 0 ? "OUT_OF_STOCK" : stock <= minStock ? "LOW_STOCK" : "IN_STOCK";
      return {
        id: item.id,
        productId: item.productId,
        name: item.product?.name || "Unnamed Item",
        sku: "",
        category: item.product?.productCategory?.name || "Medical Supplies",
        stock,
        minStock,
        status,
        costPrice: item.product?.costPrice ?? 0,
        sellingPrice: item.product?.sellingPrice ?? 0,
        lastUpdated: item.updatedAt
          ? new Date(item.updatedAt).toISOString().split("T")[0]
          : "N/A",
      };
    });

  if (search) {
    formatted = formatted.filter(
      (i) =>
        i.name.toLowerCase().includes(search) ||
        i.category.toLowerCase().includes(search) ||
        i.sku.toLowerCase().includes(search),
    );
  }

    if (statusFilter !== "ALL") {
      formatted = formatted.filter((i) => i.status === statusFilter);
    }

    try {
      await cacheSet(cacheKey, formatted, 60);
    } catch (e) { }

    return formatResponse(true, formatted, "Inventory fetched successfully", 200);
  }

    async function createHealthInventoryItem(
      request: Request,
  context: { params?: { adminSlug?: string }; companyId?: string; user?: any },
    ) {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, sku, stock, minStock, costPrice, sellingPrice, companyId: bodyCompanyId } =
      body;

    const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
    if (scoped.error) return scoped.error;
    const companyId = scoped.companyId;

      if (!name?.trim()) {
        return formatResponse(false, null, "Item name is required", 400);
      }

  const product = await prisma.product.create({
          data: {
            name: name.trim(),
            costPrice: Number(costPrice) || 0,
            sellingPrice: Number(sellingPrice) || 0,
            companyId,
          },
        });

          const inventoryItem = await prisma.inventoryItem.create({
            data: {
              companyId,
              productId: product.id,
              quantity: Number(stock) || 0,
              reorderThreshold: Number(minStock) || 10,
            },
          });

          try {
            await cacheDel(`tenant:${companyId}:health-inventory:*`);
          } catch (e) { }

          return formatResponse(
            true,
            {
              id: inventoryItem.id,
              productId: product.id,
              name: product.name,
              sku: sku?.trim() || "",
              category: "Medical Supplies",
              stock: inventoryItem.quantity,
              minStock: inventoryItem.reorderThreshold,
              status:
                inventoryItem.quantity <= 0
                  ? "OUT_OF_STOCK"
                  : inventoryItem.quantity <= (inventoryItem.reorderThreshold ?? 0)
                    ? "LOW_STOCK"
                    : "IN_STOCK",
              costPrice: product.costPrice,
              sellingPrice: product.sellingPrice,
              lastUpdated: new Date().toISOString().split("T")[0],
            },
            "Inventory item created",
            201,
          );
        }

async function restockOrAdjustInventory(
          request: Request,
          context: { companyId?: string },
        ) {
        const parsed_body = await parseJsonBody(request, portalPayloadSchema);
        if (!parsed_body.success) return parsed_body.response;
        const body = parsed_body.data as any;
        const { id, quantityDelta, reorderThreshold, companyId: bodyCompanyId } = body;

        const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
        if(scoped.error) return scoped.error;
      const companyId = scoped.companyId;

      if (!id) {
        return formatResponse(false, null, "Inventory item id is required", 400);
      }

  const existing = await prisma.inventoryItem.findUnique({
          where: { id },
          select: { id: true, companyId: true, quantity: true },
        });
          if (!existing || existing.companyId !== companyId) {
            return formatResponse(false, null, "Forbidden: Inventory item not found", 403);
          }

  const nextQuantity = Math.max(0, (existing.quantity ?? 0) + (Number(quantityDelta) || 0));

      const updated = await prisma.inventoryItem.update({
        where: { id },
        data: {
          quantity: nextQuantity,
          ...(reorderThreshold !== undefined
            ? { reorderThreshold: Number(reorderThreshold) }
            : {}),
        },
      });

      try {
        await cacheDel(`tenant:${companyId}:health-inventory:*`);
      } catch (e) { }

      return formatResponse(true, updated, "Inventory updated", 200);
    }

    export const GET = withApiHandler(getHealthInventory, {
      requiredPermissions: ["healthcare.view", "healthcare.manage"], companyRecords: { productId: "product" },
    });
    export const POST = withApiHandler(createHealthInventoryItem, {
      requiredPermissions: ["healthcare.manage"], companyRecords: { productId: "product" },
    });
    export const PATCH = withApiHandler(restockOrAdjustInventory, {
      requiredPermissions: ["healthcare.manage"], companyRecords: { productId: "product" },
    });
