// typescript
// app/api/post/route.ts
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function handleInventory(req: Request, context: any) {

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    productId,
    quantity,
    damaged,
    action,
    companyId: rawCompanyId,
    salesAgentId,
    reason,
    adminId,
    commissionRate,
    target,
  } = body;
  const companyId = context.companyId || context.user?.companyId || rawCompanyId;

  // Validation
  if (!productId || !action || !quantity || quantity <= 0) {
    return formatResponse(false, null, "Invalid product ID or quantity", 400);
  }

  try {
    let inventoryItem = await prisma.inventoryItem.findFirst({
      where: { productId },
    });

    // Handle NEWSTOCK
    if (!inventoryItem && (action === "RESTOCK" || action === "NEWSTOCK")) {
      inventoryItem = await prisma.inventoryItem.create({
        data: {
          product: { connect: { id: productId } },
          company: { connect: { id: companyId } },
          quantity,
          reorderThreshold: 10,
        },
      });

      await prisma.inventoryLog.create({
        data: {
          inventoryId: inventoryItem.id,
          action: "NEWSTOCK",
          damaged,
          quantity,
        },
      });

      return formatResponse(true, inventoryItem, "New inventory item added", 201);
    }

    if (!inventoryItem) {
      return formatResponse(false, null, "Inventory item not found", 404);
    }

    // Handle RESTOCK
    if (action === "RESTOCK") {
      const updatedInventory = await prisma.inventoryItem.update({
        where: { id: inventoryItem.id },
        data: {
          quantity: inventoryItem.quantity + quantity,
          updatedAt: new Date(),
        },
      });

      await prisma.inventoryLog.create({
        data: {
          inventoryId: inventoryItem.id,
          action,
          damaged,
          quantity,
        },
      });

      return formatResponse(true, updatedInventory, "Product restocked successfully", 200);
    }

    // Handle ASSIGN
    if (action === "ASSIGN") {
      if (inventoryItem.quantity < quantity) {
        return formatResponse(false, null, "Insufficient inventory quantity", 400);
      }

      let agentInventoryItem = await prisma.agentInventory.findFirst({
        where: { inventoryItemId: inventoryItem.id },
      });

      const updatedInventory = await prisma.inventoryItem.update({
        where: { id: inventoryItem.id },
        data: {
          quantity: inventoryItem.quantity - quantity,
          updatedAt: new Date(),
        },
      });

      const commission = await prisma.commission.upsert({
        where: { salesAgentId_productId: { salesAgentId, productId: inventoryItem.productId } },
        update: {
          commissionEarned: { increment: quantity * commissionRate },
          updatedAt: new Date(),
        },
        create: {
          salesAgentId,
          productId: inventoryItem.productId,
          commissionRate,
          commissionEarned: quantity * commissionRate,
          basedOn: "QUANTITY",
        },
      });

      const targetP = await prisma.target.upsert({
        where: { agent_product_unique: { agentId: salesAgentId, productId: inventoryItem.productId } },
        update: { achievedValue: { increment: quantity }, updatedAt: new Date() },
        create: {
          agentId: salesAgentId,
          productId: inventoryItem.productId,
          targetType: target?.type,
          targetValue: target?.value,
          achievedValue: quantity,
          periodStart: new Date(),
          periodEnd: new Date(new Date().setMonth(new Date().getMonth() + 1)),
          startDate: new Date(),
          endDate: new Date(new Date().setMonth(new Date().getMonth() + 1)),
        },
      });

      if (!agentInventoryItem) {
        agentInventoryItem = await prisma.agentInventory.create({
          data: { salesAgentId, inventoryItemId: inventoryItem.id, quantity },
        });

        await prisma.inventoryLog.create({
          data: { inventoryId: inventoryItem.id, action: "ASSIGN", damaged, quantity },
        });

        return formatResponse(
          true,
          { inventory: updatedInventory, commission, targetP },
          "Product assigned successfully",
          200
        );
      }

      await prisma.agentInventory.update({
        where: { id: agentInventoryItem.id },
        data: { quantity: agentInventoryItem.quantity + quantity, updatedAt: new Date() },
      });

      await prisma.agentInventoryLog.create({
        data: {
          agentInventoryId: agentInventoryItem.id,
          action,
          damaged,
          totalPrice: 100, // TODO: calculate actual total price
          quantity,
        },
      });

      return formatResponse(
        true,
        { inventory: updatedInventory, commission, targetP },
        "Product assigned successfully",
        200
      );
    }

    // Handle RETURN
    if (action === "RETURN") {
      const agentInventoryItem = await prisma.agentInventory.findFirst({
        where: { inventoryItemId: inventoryItem.id },
      });

      if (!agentInventoryItem || agentInventoryItem.quantity < quantity) {
        return formatResponse(false, null, "Insufficient agent inventory quantity", 400);
      }

      const updatedInventory = await prisma.inventoryItem.update({
        where: { id: inventoryItem.id },
        data: {
          quantity: inventoryItem.quantity + quantity,
          updatedAt: new Date(),
        },
      });

      await prisma.agentInventory.update({
        where: { id: agentInventoryItem.id },
        data: { quantity: agentInventoryItem.quantity - quantity, updatedAt: new Date() },
      });

      await prisma.agentInventoryLog.create({
        data: {
          agentInventoryId: agentInventoryItem.id,
          action,
          damaged,
          totalPrice: 100,
          quantity,
        },
      });

      await prisma.return.create({
        data: {
          inventoryId: inventoryItem.id,
          returnedBy: { connect: { id: salesAgentId } },
          quantity,
          reason,
          ReturnApprovedBy: { connect: { id: adminId } },
        },
      });

      await prisma.inventoryLog.create({
        data: { inventoryId: inventoryItem.id, action, damaged, quantity },
      });

      return formatResponse(true, updatedInventory, "Product returned successfully", 200);
    }

    return formatResponse(false, null, "Invalid action or quantity", 400);
  } catch (error: any) {
    console.error("Inventory Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export const POST = withApiHandler(handleInventory);

