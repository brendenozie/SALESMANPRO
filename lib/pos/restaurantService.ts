import prisma from "@/server/db/prismadb";
import { TableStatus } from "@prisma/client";
import { OrderRefusedError } from "@/lib/restaurant/orderPolicies";
import { awaitsPayment, withAudit } from "@/lib/restaurant/orderLifecycle";
import type {
  RestaurantAreaRecord,
  RestaurantTableRecord,
  TableSessionRecord,
  SplitBillGroup,
} from "@/types/pos";

/** Throws when a record is not this company's. Every change below matches it before writing by id. */
async function own(model: "restaurantArea" | "restaurantTable" | "tableSession", id: string, companyId: string) {
  const row = /^[0-9a-f]{24}$/i.test(String(id)) ? await (prisma[model] as any).findFirst({ where: { id, companyId } }) : null;
  if (!row) throw new OrderRefusedError(`${model === "restaurantArea" ? "Area" : model === "restaurantTable" ? "Table" : "Table session"} not found.`, 404);
  return row;
}

/** A bill that is paid or closed can no longer be moved, merged or split. */
function assertOpenBill(order: any, what: string) {
  if (order.paymentStatus === "COMPLETED" || ["PAID", "COMPLETED", "CANCELLED", "REFUNDED"].includes(order.status)) {
    throw new OrderRefusedError(`The ${what} bill is already paid or closed.`);
  }
}

/* -------------------------------------------------------------------------- */
/* AREA MANAGEMENT                                                            */
/* -------------------------------------------------------------------------- */

export async function listRestaurantAreas(companyId: string): Promise<RestaurantAreaRecord[]> {
  if (!companyId) return [];

  // Seed default areas if company has none
  const existing = await prisma.restaurantArea.findMany({
    where: { companyId },
    include: {
      _count: { select: { tables: true } },
    },
    orderBy: { sortOrder: "asc" },
  });

  if (existing.length === 0) {
    const defaults = [
      { name: "Main Dining", slug: "main-dining", sortOrder: 1 },
      { name: "Terrace / Outdoor", slug: "terrace", sortOrder: 2 },
      { name: "Bar & Lounge", slug: "bar", sortOrder: 3 },
      { name: "VIP / Private", slug: "vip", sortOrder: 4 },
    ];

    for (const d of defaults) {
      await prisma.restaurantArea.create({
        data: {
          companyId,
          name: d.name,
          slug: d.slug,
          sortOrder: d.sortOrder,
          isActive: true,
        },
      }).catch(() => null);
    }

    return listRestaurantAreas(companyId);
  }

  return existing.map((a) => ({
    id: a.id,
    companyId: a.companyId,
    name: a.name,
    slug: a.slug,
    description: a.description,
    sortOrder: a.sortOrder,
    isActive: a.isActive,
    tablesCount: a._count.tables,
  }));
}

export async function createRestaurantArea(companyId: string, name: string, description?: string) {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return prisma.restaurantArea.create({
    data: {
      companyId,
      name: name.trim(),
      slug,
      description,
      isActive: true,
    },
  });
}

export async function updateRestaurantArea(
  companyId: string,
  areaId: string,
  data: {
    name?: string;
    description?: string;
    sortOrder?: number;
    isActive?: boolean;
  }
) {
  await own("restaurantArea", areaId, companyId);
  const updateData: any = {};
  if (data.name !== undefined) {
    updateData.name = data.name.trim();
    updateData.slug = data.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
  }
  if (data.description !== undefined) updateData.description = data.description;
  if (data.sortOrder !== undefined) updateData.sortOrder = Number(data.sortOrder);
  if (data.isActive !== undefined) updateData.isActive = Boolean(data.isActive);

  return prisma.restaurantArea.update({
    where: { id: areaId },
    data: updateData,
  });
}

export async function deleteRestaurantArea(companyId: string, areaId: string) {
  await own("restaurantArea", areaId, companyId);
  // Disassociate tables from this area so tables aren't broken
  await prisma.restaurantTable.updateMany({
    where: { areaId, companyId },
    data: { areaId: null },
  });

  return prisma.restaurantArea.delete({
    where: { id: areaId },
  });
}

/* -------------------------------------------------------------------------- */
/* TABLE MANAGEMENT                                                           */
/* -------------------------------------------------------------------------- */

export async function listRestaurantTables(
  companyId: string,
  areaId?: string
): Promise<RestaurantTableRecord[]> {
  if (!companyId) return [];

  // Seed default tables if none exist
  const count = await prisma.restaurantTable.count({ where: { companyId } });
  if (count === 0) {
    const areas = await listRestaurantAreas(companyId);
    const mainAreaId = areas[0]?.id;
    const terraceAreaId = areas[1]?.id || mainAreaId;

    const defaultTables = [
      { number: "T1", capacity: 2, areaId: mainAreaId },
      { number: "T2", capacity: 4, areaId: mainAreaId },
      { number: "T3", capacity: 4, areaId: mainAreaId },
      { number: "T4", capacity: 6, areaId: mainAreaId },
      { number: "T5", capacity: 8, areaId: mainAreaId },
      { number: "B1", capacity: 2, areaId: terraceAreaId },
      { number: "B2", capacity: 4, areaId: terraceAreaId },
      { number: "B3", capacity: 4, areaId: terraceAreaId },
    ];

    for (const dt of defaultTables) {
      await prisma.restaurantTable.create({
        data: {
          companyId,
          tableNumber: dt.number,
          name: `Table ${dt.number}`,
          capacity: dt.capacity,
          areaId: dt.areaId,
          status: TableStatus.AVAILABLE,
        },
      }).catch(() => null);
    }
  }

  const whereClause: any = { companyId, isActive: true };
  if (areaId && areaId !== "all") {
    whereClause.areaId = areaId;
  }

  const tables = await prisma.restaurantTable.findMany({
    where: whereClause,
    include: {
      area: { select: { id: true, name: true } },
      sessions: {
        where: { status: "ACTIVE" },
        take: 1,
        orderBy: { openedAt: "desc" },
        include: {
          openedBy: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { tableNumber: "asc" },
  });

  // Fetch active orders for occupied tables
  const orderIds = tables
    .map((t) => t.currentOrderId || t.sessions[0]?.orderId)
    .filter(Boolean) as string[];

  const orders = orderIds.length > 0
    ? await prisma.customerOrder.findMany({
        where: { id: { in: orderIds }, companyId },
        include: {
          items: {
            include: {
              marketplaceListing: {
                select: { id: true, name: true, sellingPrice: true, images: true },
              },
            },
          },
        },
      })
    : [];

  const orderMap = new Map(orders.map((o) => [o.id, o]));

  // Every unpaid order on a table. A table that orders twice has two until the bill is paid.
  const unpaid = await prisma.customerOrder.findMany({
    where: { companyId, tableId: { in: tables.map((t) => t.id) }, paymentStatus: { not: "COMPLETED" }, status: { notIn: ["CANCELLED", "FAILED", "REFUNDED"] }, createdAt: { gte: new Date(Date.now() - 48 * 60 * 60_000) } },
    include: { items: { include: { marketplaceListing: { select: { id: true, name: true, images: true } } } } },
    orderBy: { createdAt: "asc" },
  });

  return tables.map((t) => {
    const activeSession = t.sessions[0];
    const activeOrder = (t.currentOrderId && orderMap.get(t.currentOrderId)) ||
      (activeSession?.orderId && orderMap.get(activeSession.orderId)) ||
      null;

    const openedDate = activeSession?.openedAt || (activeOrder?.createdAt ? new Date(activeOrder.createdAt) : null);
    const elapsedMinutes = openedDate
      ? Math.max(0, Math.floor((Date.now() - openedDate.getTime()) / 60000))
      : undefined;

    return {
      id: t.id,
      companyId: t.companyId,
      areaId: t.areaId,
      areaName: t.area?.name,
      tableNumber: t.tableNumber,
      name: t.name || `Table ${t.tableNumber}`,
      capacity: t.capacity,
      status: t.status as any,
      currentOrderId: activeOrder?.id || t.currentOrderId || null,
      currentSessionId: activeSession?.id || t.currentSessionId || null,
      currentOrder: activeOrder,
      openOrders: unpaid.filter((o) => o.tableId === t.id && (!activeSession || !o.tableSessionId || o.tableSessionId === activeSession.id)),
      currentSession: activeSession
        ? {
            id: activeSession.id,
            guestCount: activeSession.guestCount,
            serviceMode: activeSession.serviceMode,
            openedByName: activeSession.openedBy?.name,
            notes: activeSession.notes,
          }
        : null,
      isActive: t.isActive,
      guestCount: activeSession?.guestCount || activeOrder?.guestCount || undefined,
      openedAt: openedDate ? openedDate.toISOString() : null,
      elapsedMinutes,
    };
  });
}

export async function createRestaurantTable(input: {
  companyId: string;
  tableNumber: string;
  name?: string;
  capacity?: number;
  areaId?: string;
}) {
  const { companyId, tableNumber, name, capacity = 4, areaId } = input;
  if (areaId) await own("restaurantArea", areaId, companyId);
  return prisma.restaurantTable.create({
    data: {
      companyId,
      tableNumber: tableNumber.trim(),
      name: name?.trim() || `Table ${tableNumber.trim()}`,
      capacity: Number(capacity) || 4,
      areaId: areaId || undefined,
      status: TableStatus.AVAILABLE,
    },
  });
}

export async function updateTableStatus(
  companyId: string,
  tableId: string,
  status: TableStatus
) {
  await own("restaurantTable", tableId, companyId);
  return prisma.restaurantTable.update({
    where: { id: tableId },
    data: { status },
  });
}

export async function updateRestaurantTable(
  companyId: string,
  tableId: string,
  data: {
    tableNumber?: string;
    name?: string;
    capacity?: number;
    areaId?: string | null;
    status?: TableStatus;
    isActive?: boolean;
    qrCode?: string | null;
  }
) {
  await own("restaurantTable", tableId, companyId);
  if (data.areaId) await own("restaurantArea", data.areaId, companyId);
  const updateData: any = {};
  if (data.tableNumber !== undefined) updateData.tableNumber = data.tableNumber.trim();
  if (data.name !== undefined) updateData.name = data.name.trim();
  if (data.capacity !== undefined) updateData.capacity = Number(data.capacity);
  if (data.areaId !== undefined) updateData.areaId = data.areaId || null;
  if (data.status !== undefined) updateData.status = data.status;
  if (data.isActive !== undefined) updateData.isActive = Boolean(data.isActive);
  if (data.qrCode !== undefined) updateData.qrCode = data.qrCode;

  return prisma.restaurantTable.update({
    where: { id: tableId },
    data: updateData,
  });
}

export async function deleteRestaurantTable(companyId: string, tableId: string) {
  await own("restaurantTable", tableId, companyId);
  // Past sessions and reservations refer to the table, so one that has been used is retired instead.
  const [sessions, reservations] = await Promise.all([
    prisma.tableSession.count({ where: { tableId } }),
    prisma.restaurantReservation.count({ where: { tableId } }),
  ]);
  if (sessions + reservations > 0) {
    return prisma.restaurantTable.update({ where: { id: tableId }, data: { isActive: false, tableNumber: `retired-${tableId.slice(-6)}`, currentOrderId: null, currentSessionId: null } });
  }
  return prisma.restaurantTable.delete({
    where: { id: tableId },
  });
}

/* -------------------------------------------------------------------------- */
/* TABLE SESSIONS                                                             */
/* -------------------------------------------------------------------------- */

export async function openTableSession(input: {
  companyId: string;
  tableId: string;
  openedById: string;
  guestCount?: number;
  serviceMode?: "DINE_IN" | "TAKEAWAY" | "DELIVERY" | "COUNTER";
  notes?: string;
}) {
  const {
    companyId,
    tableId,
    openedById,
    guestCount = 2,
    serviceMode = "DINE_IN",
    notes,
  } = input;

  const table = await prisma.restaurantTable.findFirst({
    where: { id: tableId, companyId },
  });

  if (!table) throw new OrderRefusedError("Table not found.", 404);
  const active = await prisma.tableSession.findFirst({ where: { tableId, companyId, status: "ACTIVE" } });
  if (active) return active; // Two waiters opening the same table share it

  // Create active session
  const session = await prisma.tableSession.create({
    data: {
      companyId,
      tableId,
      openedById,
      guestCount: Number(guestCount) || 1,
      serviceMode,
      notes: notes || undefined,
      status: "ACTIVE",
      openedAt: new Date(),
    },
  });

  // Mark table occupied
  await prisma.restaurantTable.update({
    where: { id: tableId },
    data: {
      status: TableStatus.OCCUPIED,
      currentSessionId: session.id,
    },
  });

  return session;
}

export async function updateTableSession(input: {
  companyId: string;
  sessionId: string;
  guestCount?: number;
  notes?: string;
}) {
  const { companyId, sessionId, guestCount, notes } = input;
  await own("tableSession", sessionId, companyId);
  return prisma.tableSession.update({
    where: { id: sessionId },
    data: {
      ...(guestCount !== undefined ? { guestCount: Number(guestCount) } : {}),
      ...(notes !== undefined ? { notes } : {}),
    },
  });
}

export async function closeTableSession(companyId: string, sessionId: string) {
  const session = await prisma.tableSession.findFirst({
    where: { id: sessionId, companyId },
  });

  if (!session) throw new OrderRefusedError("Table session not found.", 404);
  const unpaid = await prisma.customerOrder.count({
    where: { companyId, tableSessionId: sessionId, paymentStatus: { not: "COMPLETED" }, status: { notIn: ["CANCELLED", "FAILED", "REFUNDED"] } },
  });
  if (unpaid > 0) throw new OrderRefusedError("This table still has an unpaid bill.");

  await prisma.tableSession.update({
    where: { id: sessionId },
    data: {
      status: "CLOSED",
      closedAt: new Date(),
    },
  });

  await prisma.restaurantTable.update({
    where: { id: session.tableId },
    data: {
      status: TableStatus.AVAILABLE,
      currentOrderId: null,
      currentSessionId: null,
    },
  });

  return { success: true };
}

/* -------------------------------------------------------------------------- */
/* MOVE / TRANSFER TABLE                                                      */
/* -------------------------------------------------------------------------- */

export async function transferTable(input: {
  companyId: string;
  fromTableId: string;
  toTableId: string;
  staffId: string;
  staffName: string;
  reason?: string;
}) {
  const { companyId, fromTableId, toTableId, staffId, staffName, reason } = input;

  if (fromTableId === toTableId) {
    throw new OrderRefusedError("Source and target tables cannot be the same");
  }

  const [fromTable, toTable] = await Promise.all([
    prisma.restaurantTable.findFirst({
      where: { id: fromTableId, companyId },
      include: {
        sessions: { where: { status: "ACTIVE" }, take: 1 },
      },
    }),
    prisma.restaurantTable.findFirst({
      where: { id: toTableId, companyId },
      include: {
        sessions: { where: { status: "ACTIVE" }, take: 1 },
      },
    }),
  ]);

  if (!fromTable) throw new OrderRefusedError("Source table not found.", 404);
  if (!toTable) throw new OrderRefusedError("Target table not found.", 404);

  if (toTable.status === TableStatus.OCCUPIED && toTable.sessions.length > 0) {
    throw new OrderRefusedError(`Target table ${toTable.tableNumber} is currently occupied. Please choose an available table or merge the orders.`);
  }

  const activeSession = fromTable.sessions[0];
  const orderId = fromTable.currentOrderId || activeSession?.orderId;

  // Perform atomic transfer
  await prisma.$transaction(async (tx) => {
    // 1. Move active session to new table
    if (activeSession) {
      await tx.tableSession.update({
        where: { id: activeSession.id },
        data: { tableId: toTableId },
      });
    }

    // 2. Update CustomerOrder table references
    if (orderId) {
      await tx.customerOrder.update({
        where: { id: orderId },
        data: {
          tableId: toTableId,
          tableNumber: toTable.tableNumber,
        },
      });
      // Earlier rounds of the same bill move too.
      await tx.customerOrder.updateMany({
        where: { companyId, tableId: fromTableId, id: { not: orderId }, paymentStatus: { not: "COMPLETED" }, status: { notIn: ["CANCELLED", "FAILED", "REFUNDED"] } },
        data: { tableId: toTableId, tableNumber: toTable.tableNumber },
      });
    }

    // 3. Mark fromTable as AVAILABLE
    await tx.restaurantTable.update({
      where: { id: fromTableId },
      data: {
        status: TableStatus.AVAILABLE,
        currentOrderId: null,
        currentSessionId: null,
      },
    });

    // 4. Mark toTable as OCCUPIED
    await tx.restaurantTable.update({
      where: { id: toTableId },
      data: {
        status: TableStatus.OCCUPIED,
        currentOrderId: orderId || null,
        currentSessionId: activeSession?.id || null,
      },
    });

    // 5. Create audit record
    if (orderId) {
      await tx.tableTransferAudit.create({
        data: {
          companyId,
          fromTableNumber: fromTable.tableNumber,
          toTableNumber: toTable.tableNumber,
          orderId,
          staffId,
          staffName,
          reason: reason || "Customer request to relocate",
          timestamp: new Date(),
        },
      });
    }
  });

  return {
    success: true,
    message: `Transferred successfully from Table ${fromTable.tableNumber} to Table ${toTable.tableNumber}`,
  };
}

/* -------------------------------------------------------------------------- */
/* MERGE BILLS / ORDERS                                                       */
/* -------------------------------------------------------------------------- */

export async function mergeBills(input: {
  companyId: string;
  sourceOrderId: string;
  targetOrderId: string;
  staffId: string;
  staffName: string;
  reason?: string;
}) {
  const { companyId, sourceOrderId, targetOrderId, staffId, staffName, reason } = input;

  if (sourceOrderId === targetOrderId) {
    throw new OrderRefusedError("Cannot merge an order into itself");
  }

  const [sourceOrder, targetOrder] = await Promise.all([
    prisma.customerOrder.findFirst({
      where: { id: sourceOrderId, companyId },
      include: { items: true },
    }),
    prisma.customerOrder.findFirst({
      where: { id: targetOrderId, companyId },
      include: { items: true },
    }),
  ]);

  if (!sourceOrder) throw new OrderRefusedError("Source order not found.", 404);
  if (!targetOrder) throw new OrderRefusedError("Target order not found.", 404);

  assertOpenBill(sourceOrder, "first");
  assertOpenBill(targetOrder, "second");

  await prisma.$transaction(async (tx) => {
    // 1. Move all items from sourceOrder to targetOrder
    for (const item of sourceOrder.items) {
      await tx.orderItem.update({
        where: { id: item.id },
        data: { orderId: targetOrderId },
      });
    }

    // 2. Recalculate targetOrder totals
    const newTotalPrice = (targetOrder.totalPrice || 0) + (sourceOrder.totalPrice || 0);
    const newTotalDiscount = (targetOrder.totalDiscount || 0) + (sourceOrder.totalDiscount || 0);
    const newTotalTax = (targetOrder.totalTax || 0) + (sourceOrder.totalTax || 0);
    const newFinalPrice = (targetOrder.totalFinalPrice || 0) + (sourceOrder.totalFinalPrice || 0);

    const mergedFrom = Array.isArray(targetOrder.mergedFromIds) ? targetOrder.mergedFromIds : [];
    mergedFrom.push(sourceOrderId);

    await tx.customerOrder.update({
      where: { id: targetOrderId },
      data: {
        totalPrice: newTotalPrice,
        totalDiscount: newTotalDiscount,
        totalTax: newTotalTax,
        totalFinalPrice: newFinalPrice,
        mergedFromIds: mergedFrom,
        orderAudits: withAudit(targetOrder, { id: `AUD-${Date.now()}`, timestamp: new Date().toISOString(), actor: { id: staffId, name: staffName, role: "STAFF" }, action: "MERGE", newState: targetOrder.status, description: `Merged in ${sourceOrder.trackingNumber || sourceOrderId}` }),
      },
    });

    // 3. Close out sourceOrder non-destructively
    await tx.customerOrder.update({
      where: { id: sourceOrderId },
      data: {
        status: "CANCELLED",
        mergedIntoId: targetOrderId,
        notes: `Merged into Order #${targetOrderId}. Staff: ${staffName}. ${reason || ""}`,
      },
    });

    await tx.payment.updateMany({ where: { orderId: sourceOrderId, status: "PENDING" }, data: { status: "CANCELLED" } });

    // 4. Release source table if linked. Two rounds of one table's bill leave the table as it is.
    if (sourceOrder.tableId && sourceOrder.tableId !== targetOrder.tableId) {
      await tx.restaurantTable.update({
        where: { id: sourceOrder.tableId },
        data: {
          status: TableStatus.AVAILABLE,
          currentOrderId: null,
          currentSessionId: null,
        },
      }).catch(() => null);

      if (sourceOrder.tableSessionId) {
        await tx.tableSession.update({
          where: { id: sourceOrder.tableSessionId },
          data: { status: "CLOSED", closedAt: new Date() },
        }).catch(() => null);
      }
    }

    // 5. Audit record
    await tx.billMergeAudit.create({
      data: {
        companyId,
        sourceOrderId,
        targetOrderId,
        staffId,
        staffName,
        reason: reason || "Table bill consolidation",
        timestamp: new Date(),
      },
    });
  });

  return {
    success: true,
    message: `Merged Order #${sourceOrderId} into #${targetOrderId}`,
  };
}

/* -------------------------------------------------------------------------- */
/* SPLIT BILLS                                                                */
/* -------------------------------------------------------------------------- */

export async function splitBill(input: {
  companyId: string;
  orderId: string;
  splitType: "EQUAL" | "BY_ITEM" | "CUSTOM";
  splits: SplitBillGroup[];
  staffId?: string;
}) {
  const { companyId, orderId, splitType, splits } = input;

  const order = await prisma.customerOrder.findFirst({
    where: { id: orderId, companyId },
    include: { items: true },
  });

  if (!order) throw new OrderRefusedError("Order not found.", 404);
  if (!Array.isArray(splits) || splits.length < 2) {
    throw new OrderRefusedError("Splitting a bill requires at least 2 split shares");
  }

  assertOpenBill(order, "table's");
  if (splits.some((s) => !Number.isFinite(Number(s.amount)) || Number(s.amount) <= 0)) {
    throw new OrderRefusedError("Every share must be more than zero.", 400);
  }
  const totalBill = order.totalFinalPrice || 0;
  const splitTotal = splits.reduce((sum, s) => sum + s.amount, 0);

  // Strict check: sum(splits) must match original bill (tolerance 0.05 for rounding)
  if (Math.abs(splitTotal - totalBill) > 0.05) {
    throw new OrderRefusedError(
      `Sum of split amounts (${splitTotal.toFixed(2)}) must equal the order total (${totalBill.toFixed(2)})`
    );
  }

  // Delete previous split drafts for this order if unpaid
  await prisma.billSplitRecord.deleteMany({
    where: { companyId, originalOrderId: orderId, paymentStatus: "PENDING" },
  });

  const records = await prisma.$transaction(
    splits.map((s, idx) =>
      prisma.billSplitRecord.create({
        data: {
          companyId,
          originalOrderId: orderId,
          splitIndex: idx + 1,
          splitType,
          amount: s.amount,
          items: (s.items as any) ?? undefined,
          paymentStatus: "PENDING",
        },
      })
    )
  );

  return {
    success: true,
    splitRecords: records,
    totalBill,
    totalSplits: splits.length,
  };
}

/* -------------------------------------------------------------------------- */
/* TRANSFER ITEMS BETWEEN TABLES                                              */
/* -------------------------------------------------------------------------- */

export async function transferOrderItems(input: {
  companyId: string;
  sourceOrderId: string;
  targetOrderId: string;
  itemIds: string[];
  staffId: string;
  staffName: string;
}) {
  const { companyId, sourceOrderId, targetOrderId, itemIds, staffName } = input;

  if (sourceOrderId === targetOrderId) {
    throw new OrderRefusedError("Source and target order must be different");
  }

  const [sourceOrder, targetOrder] = await Promise.all([
    prisma.customerOrder.findFirst({
      where: { id: sourceOrderId, companyId },
      include: { items: true },
    }),
    prisma.customerOrder.findFirst({
      where: { id: targetOrderId, companyId },
      include: { items: true },
    }),
  ]);

  if (!sourceOrder || !targetOrder) throw new OrderRefusedError("Order not found.", 404);
  assertOpenBill(sourceOrder, "first");
  assertOpenBill(targetOrder, "second");

  const itemsToMove = sourceOrder.items.filter((i) => itemIds.includes(i.id));
  if (itemsToMove.length === 0) {
    throw new OrderRefusedError("No matching items found to transfer");
  }

  const moveSum = itemsToMove.reduce((sum, i) => sum + (i.totalPrice || (i.price * i.quantity)), 0);

  await prisma.$transaction(async (tx) => {
    // 1. Move items to targetOrder
    for (const item of itemsToMove) {
      await tx.orderItem.update({
        where: { id: item.id },
        data: { orderId: targetOrderId },
      });
    }

    // 2. Decrement sourceOrder totals
    const newSourceTotal = Math.max(0, (sourceOrder.totalFinalPrice || 0) - moveSum);
    await tx.customerOrder.update({
      where: { id: sourceOrderId },
      data: {
        totalPrice: Math.max(0, (sourceOrder.totalPrice || 0) - moveSum),
        totalFinalPrice: newSourceTotal,
      },
    });

    // 3. Increment targetOrder totals
    const newTargetTotal = (targetOrder.totalFinalPrice || 0) + moveSum;
    await tx.customerOrder.update({
      where: { id: targetOrderId },
      data: {
        totalPrice: (targetOrder.totalPrice || 0) + moveSum,
        totalFinalPrice: newTargetTotal,
      },
    });
  });

  return {
    success: true,
    movedItemsCount: itemsToMove.length,
    movedAmount: moveSum,
  };
}

/* -------------------------------------------------------------------------- */
/* KITCHEN DISPATCH                                                           */
/* -------------------------------------------------------------------------- */

export async function sendOrderToKitchen(
  companyId: string,
  orderId: string,
  staffName?: string
) {
  const order = await prisma.customerOrder.findFirst({
    where: { id: orderId, companyId },
  });

  if (!order) throw new OrderRefusedError("Order not found.", 404);
  if (awaitsPayment(order)) throw new OrderRefusedError("The customer has not paid yet.");
  if (["CANCELLED", "COMPLETED", "REFUNDED"].includes(order.status)) throw new OrderRefusedError("This order is closed.");
  // Sending it again must not take a ticket the kitchen is working on back to the start.
  if (!["", "NOT_SENT", "PENDING"].includes(order.kitchenStatus || "")) return { success: true, orderId, kitchenStatus: order.kitchenStatus };

  await prisma.$transaction([
    prisma.customerOrder.update({
      where: { id: orderId },
      data: {
        kitchenStatus: "SENT",
        kitchenSentAt: new Date(),
        orderAudits: withAudit(order, { id: `AUD-${Date.now()}`, timestamp: new Date().toISOString(), actor: { id: null, name: staffName || "Staff", role: "STAFF" }, action: "SEND_TO_KITCHEN", newState: "SENT", description: "Sent to the kitchen" }),
      },
    }),
    prisma.orderItem.updateMany({
      where: { orderId, kitchenStatus: "PENDING" },
      data: { kitchenStatus: "SENT" },
    }),
  ]);

  return { success: true, orderId, kitchenStatus: "SENT" };
}
