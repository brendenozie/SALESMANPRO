import { createAuthoritativeServiceBooking, SlotConflictError } from "@/lib/services/serviceLifecycle";
import { businessNow, normalizeBookingPolicies } from "@/lib/services/bookingPolicies";
import prisma from "@/server/db/prismadb";
import { OrderStatus } from "@prisma/client";
import { actionForStatus, transitionRestaurantOrder } from "@/lib/restaurant/orderLifecycle";
import { isRestaurantCompany } from "@/lib/restaurant/orderPolicies";
import { createOrder } from "@/lib/orders/centralizedCreateOrder";
import { processOrderPayment } from "@/lib/orders/processOrderPayment";
import { createPOSCustomer } from "@/lib/pos/posCustomerService";
import { generateDocumentNumber } from "@/lib/documents/numbering";
import { applyAuthoritativeStockMovement } from "@/lib/inventory/stockMovementLedger";
import {
  appendSyncChange,
  findOperationReceipt,
  recordOperationReceipt,
} from "@/lib/sync/changeLogService";
import { runWithoutSyncHook } from "@/lib/sync/prismaSyncMiddleware";
import { resolveDelegatesForCollection } from "@/lib/sync/verticalSnapshotService";
import type { OfflineStockPolicy } from "@/lib/sync/offlineGrantService";
import { syncWriteProblem, uploadableFields } from "@/lib/sync/entityAccess";
import type { AuthorizationContext } from "@/lib/rbac/authorize";

export interface IncomingSyncOperation {
  operationId: string;
  idempotencyKey?: string;
  entityType: string;
  entityId?: string;
  entityLocalId?: string;
  operationType?: string;
  storeId?: string | null;
  deviceId: string;
  userId?: string | null;
  operatorId?: string | null;
  baseVersion?: number | null;
  clientTimestamp?: string | number | null;
  schemaVersion?: number;
  dependsOn?: string[];
  payload: any;
}

export interface ProcessedSyncOperationResult {
  operationId: string;
  idempotencyKey: string;
  status:
  | "SUCCESS"
  | "APPLIED"
  | "APPLIED_WITH_WARNING"
  | "DUPLICATE_IGNORED"
  | "CONFLICT"
  | "FAILED";
  serverEntityId?: string;
  trackingNumber?: string;
  alreadyExists?: boolean;
  serverSequence?: number;
  remapping?: {
    localId: string;
    serverId: string;
  };
  warnings?: any[];
  conflictRecordId?: string | null;
  error?: string;
}

/** Shown in the store's sync console, once per operation however often the device retries. */
async function reportRefusal(r: {
  companyId: string;
  storeId: string | null;
  deviceId: string;
  operationId: string;
  entityType: string;
  entityId: string | null;
  payload: any;
  reason: string;
}) {
  const { payload, reason, ...rest } = r;
  try {
    const known = await prisma.syncConflictRecord.findFirst({
      where: { companyId: r.companyId, operationId: r.operationId, conflictType: "NOT_PERMITTED" },
      select: { id: true },
    });
    if (known) return;
    await prisma.syncConflictRecord.create({
      data: { ...rest, conflictType: "NOT_PERMITTED", severity: "MEDIUM", status: "OPEN", clientPayload: payload || {}, details: reason },
    });
  } catch (err: any) {
    console.warn("[SYNC_REFUSAL_NOT_RECORDED]", err?.message);
  }
}

export async function processSyncOperationsBatch(params: {
  companyId: string;
  storeId?: string | null;
  deviceId: string;
  actorUserId?: string | null;
  offlinePolicy?: OfflineStockPolicy;
  /** The signed-in person. The operator named inside an operation is not proof of anything. */
  auth: AuthorizationContext | null | undefined;
  operations: IncomingSyncOperation[];
}): Promise<{
  results: ProcessedSyncOperationResult[];
  remappings: Record<string, string>;
}> {
  const { companyId, storeId, deviceId, actorUserId, operations } = params;

  // Fetch company offline policy if not explicitly provided
  let offlinePolicy: OfflineStockPolicy = params.offlinePolicy || "CONTROLLED";
  if (!params.offlinePolicy) {
    const settings = await prisma.companySettings
      .findUnique({ where: { companyId } })
      .catch(() => null);
    const rawPolicy = ((settings as any)?.offlineInventoryPolicy || "CONTROLLED").toUpperCase();
    if (rawPolicy === "STRICT" || rawPolicy === "FLEXIBLE") {
      offlinePolicy = rawPolicy;
    }
  }

  const results: ProcessedSyncOperationResult[] = [];
  const remappings = new Map<string, string>();

  for (const op of operations) {
    const operationId = (op.operationId || "").trim();
    if (!operationId) {
      results.push({
        operationId: "MISSING_OP_ID",
        idempotencyKey: "INVALID",
        status: "FAILED",
        error: "operationId is required for every sync operation",
      });
      continue;
    }

    const opDeviceId = (op.deviceId || deviceId || "POS_TERMINAL").trim();
    const idempotencyKey = (op.idempotencyKey || `${opDeviceId}:${operationId}`).trim();
    const localEntityId = (op.entityLocalId || op.entityId || "").trim();
    const normalizedType = (op.entityType || "").toUpperCase();
    const opStoreId = op.storeId || storeId || null;
    const effectiveActorId = op.operatorId || op.userId || actorUserId || null;

    try {
      // 1. Check durable SyncOperationReceipt for idempotency
      const existingReceipt = await findOperationReceipt(companyId, idempotencyKey);
      if (existingReceipt && existingReceipt.status !== "REJECTED") {
        const cachedPayload = (existingReceipt.responsePayload as any) || {};
        if (localEntityId && existingReceipt.serverEntityId) {
          remappings.set(localEntityId, existingReceipt.serverEntityId);
        }
        results.push({
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          alreadyExists: true,
          serverEntityId: existingReceipt.serverEntityId || cachedPayload.serverEntityId,
          trackingNumber: cachedPayload.trackingNumber,
          serverSequence: existingReceipt.serverSequence ?? undefined,
          remapping:
            localEntityId && existingReceipt.serverEntityId
              ? { localId: localEntityId, serverId: existingReceipt.serverEntityId }
              : undefined,
        });
        continue;
      }

      const refusal = syncWriteProblem(params.auth, op.entityType || "");
      if (refusal) {
        await reportRefusal({ companyId, storeId: opStoreId, deviceId: opDeviceId, operationId, entityType: normalizedType, entityId: localEntityId || null, payload: op.payload, reason: refusal });
        // The device keeps a failed operation, so someone with the permission can send it.
        results.push({ operationId, idempotencyKey, status: "FAILED", error: refusal });
        continue;
      }

      // 2. Dispatch by normalized entityType
      if (normalizedType === "CUSTOMER" || normalizedType === "CUSTOMER_CREATE") {
        const p = op.payload || {};
        const custRes = await createPOSCustomer({
          companyId,
          name: p.name || "Walk-in Customer",
          phone: p.phone || "",
          email: p.email || "",
          address: p.address || "",
          notes: p.notes || "",
        });

        const serverId = custRes.customer.consumerId || custRes.customer.id;
        if (localEntityId && serverId) {
          remappings.set(localEntityId, serverId);
        }

        const changeEntry = await appendSyncChange({
          companyId,
          storeId: opStoreId,
          entityType: "CUSTOMER",
          entityId: serverId,
          changeType: custRes.duplicate ? "UPDATED" : "CREATED",
          payload: custRes.customer,
          sourceDeviceId: opDeviceId,
          sourceOperationId: operationId,
          actorId: effectiveActorId,
        });

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: serverId,
          serverSequence: changeEntry.sequence,
          remapping: localEntityId
            ? { localId: localEntityId, serverId }
            : undefined,
        };

        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "CUSTOMER",
          entityLocalId: localEntityId,
          serverEntityId: serverId,
          status: "APPLIED",
          serverSequence: changeEntry.sequence,
          responsePayload: resObj,
        });

        results.push(resObj);
      } else if (
        normalizedType === "ORDER" ||
        normalizedType === "SALE" ||
        normalizedType === "SALE_CREATE"
      ) {
        const orderPayload = op.payload || {};

        // Safety guard: Never allow an offline-queued operation to claim an online provider payment is already confirmed
        const rawPaymentOption = (
          orderPayload.paymentOption ||
          orderPayload.paymentMethod ||
          "cash"
        )
          .toString()
          .toLowerCase();

        const isOnlineDependentMethod =
          rawPaymentOption === "mpesa" ||
          rawPaymentOption === "paystack" ||
          rawPaymentOption === "stripe" ||
          rawPaymentOption === "card";

        const effectivePaymentOption = isOnlineDependentMethod
          ? "pending"
          : rawPaymentOption;

        let consumerId = orderPayload.consumerId;
        const candidateLocalCustId =
          orderPayload.customerLocalId || orderPayload.consumerId;
        if (candidateLocalCustId && remappings.has(candidateLocalCustId)) {
          consumerId = remappings.get(candidateLocalCustId);
        } else if (
          typeof consumerId === "string" &&
          !consumerId.match(/^[0-9a-fA-F]{24}$/)
        ) {
          // Look up if local customer was remapped in a previous batch receipt
          const prevCustReceipt = await prisma.syncOperationReceipt.findFirst({
            where: {
              companyId,
              entityType: "CUSTOMER",
              entityLocalId: consumerId,
            },
          });
          if (prevCustReceipt?.serverEntityId) {
            consumerId = prevCustReceipt.serverEntityId;
          } else {
            consumerId = undefined;
          }
        }

        const items = Array.isArray(orderPayload.items)
          ? orderPayload.items.map((item: any) => ({
            marketplaceListingId:
              item.marketplaceListingId || item.listingId || item.id,
            quantity: Math.max(1, Number(item.quantity || 1)),
            price: item.unitPrice ?? item.finalPrice ?? item.price,
            totalPrice:
              item.subtotal ??
              (item.unitPrice ?? item.price ?? 0) * Number(item.quantity || 1),
            selectedOptions: item.selectedOptions || [],
            serviceNotes: item.serviceNotes,
            date: item.serviceDate,
            timeSlot: item.serviceTimeSlot,
            productId: item.productId,
          }))
          : [];

        const orderRes = await createOrder({
          companyId,
          consumerId: consumerId || undefined,
          orderType: orderPayload.orderType || "PRODUCT",
          orderSource: "IN_PERSON",
          name: orderPayload.customerName || "Walk-in Customer",
          email: orderPayload.customerEmail || "pos-customer@store.local",
          phone: orderPayload.customerPhone || "0000000000",
          paymentOption: effectivePaymentOption,
          items,
          idempotencyKey,
          posSessionId:
            orderPayload.posSessionId &&
              /^[0-9a-fA-F]{24}$/.test(orderPayload.posSessionId)
              ? orderPayload.posSessionId
              : undefined,
          operatorId:
            effectiveActorId && /^[0-9a-fA-F]{24}$/.test(effectiveActorId)
              ? effectiveActorId
              : undefined,
          cashierName: orderPayload.cashierName || undefined,
          isOfflineSync: true,
          offlinePolicy,
          deviceId: opDeviceId,
          operationId,
          storeId: opStoreId,
          metadata: {
            channel: "OFFLINE_POS_SYNC",
            deviceId: opDeviceId,
            localReceiptNumber:
              orderPayload.localReceiptNumber || orderPayload.receiptNumber,
            clientCreatedAt:
              orderPayload.clientCreatedAt ||
              orderPayload.createdAt ||
              op.clientTimestamp,
            requestedPaymentMethod: rawPaymentOption,
          },
        });

        // Process cash or split-cash payment authoritatively
        if (
          orderRes.created &&
          (effectivePaymentOption === "cash" || effectivePaymentOption === "split")
        ) {
          await processOrderPayment({
            order: orderRes.order,
            companyId,
            paymentOption: effectivePaymentOption,
            email: orderRes.order.email,
            phone: orderRes.order.phone,
            paymentData: {
              cashierName: orderPayload.cashierName,
              notes: `Offline POS Sale synced from ${opDeviceId}`,
              payments: orderPayload.payments,
            },
          }).catch((pErr) => {
            console.warn(
              `[SYNC_PAYMENT_NON_BLOCKING] Payment record warning: ${pErr.message}`
            );
          });
        }

        if (localEntityId) {
          remappings.set(localEntityId, orderRes.order.id);
        }

        const changeEntry = await appendSyncChange({
          companyId,
          storeId: opStoreId,
          entityType: "SALE",
          entityId: orderRes.order.id,
          changeType: "CREATED",
          payload: {
            orderId: orderRes.order.id,
            trackingNumber: orderRes.trackingNumber,
            totalFinalPrice: orderRes.pricing.total,
            paymentStatus: orderRes.payment.status,
            localReceiptNumber:
              orderPayload.localReceiptNumber || orderPayload.receiptNumber || null,
            oversellDiscrepancies: orderRes.oversellDiscrepancies || [],
          },
          sourceDeviceId: opDeviceId,
          sourceOperationId: operationId,
          actorId: effectiveActorId,
        });

        const hasWarnings =
          Array.isArray(orderRes.oversellDiscrepancies) &&
          orderRes.oversellDiscrepancies.length > 0;

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: orderRes.order.id,
          trackingNumber: orderRes.trackingNumber,
          alreadyExists: orderRes.alreadyExists,
          serverSequence: changeEntry.sequence,
          remapping: localEntityId
            ? { localId: localEntityId, serverId: orderRes.order.id }
            : undefined,
          warnings: hasWarnings ? orderRes.oversellDiscrepancies : undefined,
        };

        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "SALE",
          entityLocalId: localEntityId,
          serverEntityId: orderRes.order.id,
          status: hasWarnings ? "APPLIED_WITH_WARNING" : "APPLIED",
          serverSequence: changeEntry.sequence,
          responsePayload: resObj,
        });

        results.push(resObj);
      } else if (
        normalizedType === "INVENTORY_MOVEMENT" ||
        normalizedType === "INVENTORY_DELTA"
      ) {
        const p = op.payload || {};
        const delta = Number(p.delta ?? p.quantityDelta ?? 0);
        const movementRes = await applyAuthoritativeStockMovement({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          marketplaceListingId: p.marketplaceListingId || p.listingId || null,
          productId: p.productId || null,
          delta,
          movementType: p.movementType || (delta < 0 ? "DAMAGE_WRITE_OFF" : "RESTOCK"),
          reason: p.reason || `Offline inventory movement from ${opDeviceId}`,
          referenceId: p.referenceId || idempotencyKey,
          actorId: effectiveActorId,
          offlinePolicy,
          isOfflineSync: true,
        });

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId:
            movementRes.inventoryLogId ||
            movementRes.inventoryItemId ||
            movementRes.productId ||
            operationId,
          conflictRecordId: movementRes.conflictRecordId,
          warnings: movementRes.oversold
            ? [
              {
                oversoldUnits: movementRes.oversoldAmount,
                conflictRecordId: movementRes.conflictRecordId,
              },
            ]
            : undefined,
        };

        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "INVENTORY_MOVEMENT",
          entityLocalId: localEntityId,
          serverEntityId: resObj.serverEntityId,
          status: movementRes.oversold ? "APPLIED_WITH_WARNING" : "APPLIED",
          responsePayload: resObj,
        });

        results.push(resObj);
      } else if (normalizedType === "EXPENSE" || normalizedType === "EXPENSE_CREATE") {
        const p = op.payload || {};
        const expenseId =
          p.expenseId ||
          `EXP-${opDeviceId.slice(-4).toUpperCase()}-${operationId.slice(-6).toUpperCase()}`;

        const expense = await prisma.expense.upsert({
          where: { expenseId },
          update: {},
          create: {
            expenseId,
            companyId,
            category: p.category || "Operations",
            description: p.description || "Offline POS Expense",
            vendor: p.vendor || "N/A",
            amount: Math.max(0, Number(p.amount || 0)),
            taxAmount: Number(p.taxAmount || 0),
            paymentMethod: p.paymentMethod || "CASH",
            reference: p.reference || idempotencyKey,
            costCenter: p.costCenter || "POS Branch",
            approvedBy: p.approvedBy || null,
            status: p.status || "Paid",
            date: p.date ? new Date(p.date) : new Date(),
            notes: p.notes || `Synced from offline device ${opDeviceId}`,
          },
        });

        const changeEntry = await appendSyncChange({
          companyId,
          storeId: opStoreId,
          entityType: "EXPENSE",
          entityId: expense.id,
          changeType: "CREATED",
          payload: expense,
          sourceDeviceId: opDeviceId,
          sourceOperationId: operationId,
          actorId: effectiveActorId,
        });

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: expense.id,
          serverSequence: changeEntry.sequence,
          remapping: localEntityId
            ? { localId: localEntityId, serverId: expense.id }
            : undefined,
        };

        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "EXPENSE",
          entityLocalId: localEntityId,
          serverEntityId: expense.id,
          status: "APPLIED",
          serverSequence: changeEntry.sequence,
          responsePayload: resObj,
        });

        results.push(resObj);
      } else if (
        normalizedType === "QUOTATION" ||
        normalizedType === "QUOTATION_CREATE"
      ) {
        const p = op.payload || {};
        const rawItems = Array.isArray(p.items) ? p.items : [];
        let subtotal = 0;
        let taxAmount = 0;
        let discountAmount = 0;

        const normalizedItems = rawItems.map((it: any) => {
          const qty = Math.max(1, parseInt(it.quantity || "1", 10));
          const unitPrice = parseFloat(it.unitPrice ?? it.price ?? "0");
          const taxRate = parseFloat(it.taxRate || "0");
          const discount = parseFloat(it.discount || "0");
          const lineGross = qty * unitPrice;
          const lineDiscount = lineGross * (discount / 100);
          const lineNet = lineGross - lineDiscount;
          const lineTax = lineNet * (taxRate / 100);
          const lineTotal = lineNet + lineTax;
          subtotal += lineNet;
          taxAmount += lineTax;
          discountAmount += lineDiscount;

          return {
            description: it.description || it.name || "Quotation item",
            quantity: qty,
            unitPrice,
            taxRate,
            discount,
            totalPrice: Math.round((lineTotal + Number.EPSILON) * 100) / 100,
            productId: it.productId || null,
            marketplaceListingId: it.marketplaceListingId || null,
          };
        });

        const totalAmount =
          Math.round((subtotal + taxAmount + Number.EPSILON) * 100) / 100;
        const quotationNumber = await generateDocumentNumber(
          companyId,
          "QUOTATION"
        );

        const quotation = await prisma.quotation.create({
          data: {
            quotationNumber,
            companyId,
            customerName: p.customerName || "Walk-in Customer",
            customerEmail: p.customerEmail || null,
            customerPhone: p.customerPhone || null,
            consumerId:
              p.consumerId && remappings.has(p.consumerId)
                ? remappings.get(p.consumerId)
                : p.consumerId && /^[0-9a-fA-F]{24}$/.test(p.consumerId)
                  ? p.consumerId
                  : null,
            subtotal: Math.round((subtotal + Number.EPSILON) * 100) / 100,
            taxAmount: Math.round((taxAmount + Number.EPSILON) * 100) / 100,
            discountAmount:
              Math.round((discountAmount + Number.EPSILON) * 100) / 100,
            totalAmount,
            currency: p.currency || "KES",
            issueDate: new Date(),
            expiryDate: p.expiryDate
              ? new Date(p.expiryDate)
              : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            status: "DRAFT",
            notes: p.notes || `Created offline on terminal ${opDeviceId}`,
            terms: p.terms || "Valid for 30 days.",
            items: {
              create: normalizedItems,
            },
          },
          include: { items: true },
        });

        const changeEntry = await appendSyncChange({
          companyId,
          storeId: opStoreId,
          entityType: "QUOTATION",
          entityId: quotation.id,
          changeType: "CREATED",
          payload: quotation,
          sourceDeviceId: opDeviceId,
          sourceOperationId: operationId,
          actorId: effectiveActorId,
        });

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: quotation.id,
          trackingNumber: quotation.quotationNumber,
          serverSequence: changeEntry.sequence,
          remapping: localEntityId
            ? { localId: localEntityId, serverId: quotation.id }
            : undefined,
        };

        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "QUOTATION",
          entityLocalId: localEntityId,
          serverEntityId: quotation.id,
          status: "APPLIED",
          serverSequence: changeEntry.sequence,
          responsePayload: resObj,
        });

        results.push(resObj);
      } else if (normalizedType === "RETURN" || normalizedType === "RETURN_CREATE") {
        const p = op.payload || {};
        const returnItems = Array.isArray(p.items) ? p.items : [p];
        let lastLogId = operationId;

        for (const rItem of returnItems) {
          const qty = Math.max(1, Number(rItem.quantity || 1));
          const moveRes = await applyAuthoritativeStockMovement({
            companyId,
            storeId: opStoreId,
            deviceId: opDeviceId,
            operationId: `${operationId}_${rItem.marketplaceListingId || rItem.productId || "item"}`,
            marketplaceListingId: rItem.marketplaceListingId || rItem.listingId || null,
            productId: rItem.productId || null,
            delta: qty, // Positive delta restores returned stock
            movementType: "ORDER_RETURN",
            reason: rItem.reason || p.reason || "Customer Return (Offline POS)",
            relatedOrderId: p.orderId || null,
            referenceId: idempotencyKey,
            actorId: effectiveActorId,
            offlinePolicy,
            isOfflineSync: true,
          });
          if (moveRes.inventoryLogId) {
            lastLogId = moveRes.inventoryLogId;
          }
        }

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: lastLogId,
        };

        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "RETURN",
          entityLocalId: localEntityId,
          serverEntityId: lastLogId,
          status: "APPLIED",
          responsePayload: resObj,
        });

        results.push(resObj);
      } else if (normalizedType === "SESSION_OPEN") {
        const sessPayload = op.payload || {};
        const createdSession = await prisma.posSession.create({
          data: {
            companyId,
            operatorId:
              effectiveActorId && /^[0-9a-fA-F]{24}$/.test(effectiveActorId)
                ? effectiveActorId
                : companyId,
            terminalId: sessPayload.terminalId || opDeviceId,
            status: "OPEN",
            shiftStatus: "OPEN",
            openingBalance: Number(sessPayload.openingBalance || 0),
            notes: `Opened offline on ${opDeviceId}`,
          },
        });

        if (localEntityId) {
          remappings.set(localEntityId, createdSession.id);
        }

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: createdSession.id,
          remapping: localEntityId
            ? { localId: localEntityId, serverId: createdSession.id }
            : undefined,
        };

        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "SESSION_OPEN",
          entityLocalId: localEntityId,
          serverEntityId: createdSession.id,
          status: "APPLIED",
          responsePayload: resObj,
        });

        results.push(resObj);
      } else if (normalizedType === "SESSION_CLOSE") {
        const sessPayload = op.payload || {};
        const rawSessId = sessPayload.serverId || sessPayload.posSessionId || localEntityId;
        const resolvedSessId =
          rawSessId && remappings.has(rawSessId)
            ? remappings.get(rawSessId)!
            : rawSessId;

        if (resolvedSessId && /^[0-9a-fA-F]{24}$/.test(resolvedSessId)) {
          await prisma.posSession
            .updateMany({
              where: { id: resolvedSessId, companyId },
              data: {
                status: "CLOSED",
                shiftStatus: "CLOSED",
                closedAt: new Date(sessPayload.closedAt || Date.now()),
                closingBalance: Number(sessPayload.closingCash ?? sessPayload.closingBalance ?? 0),
                countedCash: Number(sessPayload.closingCash ?? sessPayload.countedCash ?? 0),
                expectedCash: Number(sessPayload.expectedCash ?? 0),
                notes: `Closed offline from terminal ${opDeviceId}. Expected: ${sessPayload.expectedCash ?? 0
                  }, Counted: ${sessPayload.closingCash ?? 0}`,
              },
            })
            .catch(() => null);
        }

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: resolvedSessId || operationId,
        };

        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "SESSION_CLOSE",
          entityLocalId: localEntityId,
          serverEntityId: resolvedSessId || operationId,
          status: "APPLIED",
          responsePayload: resObj,
        });

        results.push(resObj);
      } else if (
        normalizedType === "ATTENDANCE" ||
        normalizedType === "ATTENDANCE_RECORD"
      ) {
        const p = op.payload || {};
        let studentId = p.studentId;
        if (studentId && remappings.has(studentId)) {
          studentId = remappings.get(studentId)!;
        }

        const recordedDate = p.date ? new Date(p.date) : new Date();
        recordedDate.setHours(12, 0, 0, 0);
        const startOfDay = new Date(recordedDate);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(recordedDate);
        endOfDay.setHours(23, 59, 59, 999);

        let educator = await prisma.educator.findFirst({
          where: { companyId },
          select: { id: true },
        });
        if (!educator) {
          educator = await prisma.educator.create({
            data: {
              companyId,
              loginCode: Math.floor(100000 + Math.random() * 900000).toString(),
            },
            select: { id: true },
          });
        }
        const recordedById = educator.id;

        const existingRecord = await prisma.attendanceRecord.findFirst({
          where: {
            studentId,
            date: { gte: startOfDay, lte: endOfDay },
          },
        });

        let attendanceRecordId = "";
        let isStatusConflict = false;

        if (existingRecord) {
          attendanceRecordId = existingRecord.id;
          if (existingRecord.status !== p.status && p.status) {
            isStatusConflict = true;
            await prisma.syncConflictRecord
              .create({
                data: {
                  companyId,
                  storeId: opStoreId,
                  deviceId: opDeviceId,
                  operationId,
                  entityType: "ATTENDANCE",
                  entityId: existingRecord.id,
                  conflictType: "CONCURRENT_STATUS_CONFLICT",
                  severity: "MEDIUM",
                  status: "OPEN",
                  clientPayload: p,
                  details: `Conflicting attendance: cloud had ${existingRecord.status}, offline terminal submitted ${p.status}`,
                },
              })
              .catch(() => null);
          }

          await prisma.attendanceRecord.update({
            where: { id: existingRecord.id },
            data: {
              status: p.status || existingRecord.status,
              reason: p.reason || existingRecord.reason,
              recordedById,
            },
          });
        } else if (studentId && /^[0-9a-fA-F]{24}$/.test(studentId)) {
          const created = await prisma.attendanceRecord.create({
            data: {
              studentId,
              recordedById,
              date: recordedDate,
              status: p.status || "PRESENT",
              reason: p.reason || null,
              classroomId: p.classroomId || null,
              academicLevelId: p.academicLevelId || null,
            },
          });
          attendanceRecordId = created.id;
        } else {
          attendanceRecordId = `att_${operationId}`;
        }

        if (localEntityId && attendanceRecordId) {
          remappings.set(localEntityId, attendanceRecordId);
        }

        const changeEntry = await appendSyncChange({
          companyId,
          storeId: opStoreId,
          entityType: "ATTENDANCE",
          entityId: attendanceRecordId,
          changeType: existingRecord ? "UPDATED" : "CREATED",
          payload: {
            attendanceRecordId,
            studentId,
            status: p.status,
            date: recordedDate.toISOString(),
          },
          sourceDeviceId: opDeviceId,
          sourceOperationId: operationId,
          actorId: effectiveActorId,
        });

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: isStatusConflict ? "APPLIED_WITH_WARNING" : "SUCCESS",
          serverEntityId: attendanceRecordId,
          serverSequence: changeEntry.sequence,
          remapping: localEntityId
            ? { localId: localEntityId, serverId: attendanceRecordId }
            : undefined,
        };

        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "ATTENDANCE",
          entityLocalId: localEntityId,
          serverEntityId: attendanceRecordId,
          status: isStatusConflict ? "APPLIED_WITH_WARNING" : "APPLIED",
          serverSequence: changeEntry.sequence,
          responsePayload: resObj,
        });

        results.push(resObj);
      } else if (
        normalizedType === "STUDENT" ||
        normalizedType === "STUDENT_CREATE"
      ) {
        const p = op.payload || {};
        const loginCode =
          p.loginCode ||
          p.admissionNumber ||
          `STU-${Math.floor(100000 + Math.random() * 900000)}`;

        const student = await prisma.student.upsert({
          where: { loginCode },
          update: {
            firstName: p.firstName,
            lastName: p.lastName,
            currentClass: p.currentClass || p.classroomId,
          },
          create: {
            companyId,
            loginCode,
            firstName: p.firstName || "Student",
            lastName: p.lastName || "",
            admissionNumber: p.admissionNumber || loginCode,
            currentClass: p.currentClass || p.classroomId || "Standard",
          },
        });

        if (localEntityId) {
          remappings.set(localEntityId, student.id);
        }

        const changeEntry = await appendSyncChange({
          companyId,
          storeId: opStoreId,
          entityType: "STUDENT",
          entityId: student.id,
          changeType: "CREATED",
          payload: student,
          sourceDeviceId: opDeviceId,
          sourceOperationId: operationId,
          actorId: effectiveActorId,
        });

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: student.id,
          serverSequence: changeEntry.sequence,
          remapping: localEntityId
            ? { localId: localEntityId, serverId: student.id }
            : undefined,
        };

        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "STUDENT",
          entityLocalId: localEntityId,
          serverEntityId: student.id,
          status: "APPLIED",
          serverSequence: changeEntry.sequence,
          responsePayload: resObj,
        });

        results.push(resObj);
      } else if (normalizedType === "ORDER_STATUS_UPDATE") {
        const p = op.payload || {};
        const targetOrderId = remappings.get(p.orderId || localEntityId) || p.orderId || localEntityId;
        const newStatus = String(p.orderStatus || p.status || "").trim();
        if (!targetOrderId || !newStatus) {
          throw new Error("orderId and orderStatus are required for ORDER_STATUS_UPDATE");
        }

        const existingOrder = await prisma.customerOrder.findFirst({
          where: { id: String(targetOrderId), companyId },
          select: { id: true, Company: { select: { category: true, variant: true } } },
        });
        if (!existingOrder) throw new Error("Order not found for this company");
        const restaurantAction = isRestaurantCompany(existingOrder.Company) ? actionForStatus(newStatus) : null;
        if (!restaurantAction && !(newStatus.toUpperCase() in OrderStatus)) throw new Error(`Unknown order status: ${newStatus}`);
        const updatedOrder: any = await runWithoutSyncHook(async () =>
          restaurantAction
            ? (await transitionRestaurantOrder({
                companyId,
                orderId: existingOrder.id,
                action: restaurantAction,
                actor: { id: effectiveActorId, name: "Desktop", role: "STAFF" },
                reason: p.reason || "Updated on the desktop app",
              })).order
            : prisma.customerOrder.update({
                where: { id: existingOrder.id },
                data: { status: newStatus.toUpperCase() as OrderStatus },
              })
        );

        const changeEntry = await appendSyncChange({
          companyId,
          storeId: opStoreId,
          entityType: "ORDER",
          entityId: updatedOrder.id,
          changeType: "UPDATED",
          payload: { id: updatedOrder.id, orderStatus: updatedOrder.status },
          sourceDeviceId: opDeviceId,
          sourceOperationId: operationId,
          actorId: effectiveActorId,
        });

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: updatedOrder.id,
          serverSequence: changeEntry.sequence,
        };

        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "ORDER_STATUS_UPDATE",
          entityLocalId: localEntityId,
          serverEntityId: updatedOrder.id,
          status: "APPLIED",
          serverSequence: changeEntry.sequence,
          responsePayload: resObj,
        });

        results.push(resObj);
      } else if (normalizedType === "BOOKING" || normalizedType === "SERVICE_BOOKING") {
        const p = op.payload || {};
        // Desktop sends one instant. The diary stores the business's own day and time.
        const store = await prisma.company.findUnique({ where: { id: companyId }, select: { serviceBookingPolicies: true } });
        const at = businessNow(
          normalizeBookingPolicies(store?.serviceBookingPolicies),
          p.scheduledAt ? new Date(p.scheduledAt).getTime() || Date.now() : Date.now()
        );
        const record = (held: boolean) =>
          runWithoutSyncHook(() =>
          createAuthoritativeServiceBooking({
            companyId,
            customerName: p.customerName || "Walk-in Client",
            customerPhone: p.customerPhone || "N/A",
            notes: [p.serviceName, p.notes].filter(Boolean).join(" - ") || "Service",
            marketplaceListingId: p.marketplaceListingId || null,
            assignedStaffId: p.assignedStaffId || null,
            bookingDate: at.date,
            startTime: at.time,
            durationMinutes: Number(p.durationMinutes) || undefined,
            totalAmount: Number(p.price || 0),
            isWalkIn: Boolean(p.isWalkIn),
            // SLOT_COLLISION_HOLD: a booking taken offline is never lost. If the time went to someone
            // else meanwhile, it waits for a person to settle it.
            ...(held ? { allowOverlap: true, initialStatus: "PENDING_APPROVAL" } : {}),
            channel: "POS",
            actorId: effectiveActorId || "DESKTOP",
            actorRole: "STAFF",
            idempotencyKey: `desktop-${idempotencyKey}`,
          })
          );
        const { booking } = await record(false).catch((err) => {
          if (err instanceof SlotConflictError) return record(true);
          throw err;
        });
        if (localEntityId) remappings.set(localEntityId, booking.id);
        const changeEntry = await appendSyncChange({
          companyId,
          storeId: opStoreId,
          entityType: "BOOKING",
          entityId: booking.id,
          changeType: "CREATED",
          payload: booking,
          sourceDeviceId: opDeviceId,
          sourceOperationId: operationId,
          actorId: effectiveActorId,
        });
        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: booking.id,
          serverSequence: changeEntry.sequence,
          remapping: localEntityId ? { localId: localEntityId, serverId: booking.id } : undefined,
        };
        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: "BOOKING",
          entityLocalId: localEntityId,
          serverEntityId: booking.id,
          status: "APPLIED",
          serverSequence: changeEntry.sequence,
          responsePayload: resObj,
        });
        results.push(resObj);
      } else if (
        normalizedType === "STAFF_ATTENDANCE" ||
        normalizedType === "FEE_RECORD" ||
        normalizedType === "SUPPLIER" ||
        normalizedType === "CLINIC_VISIT" ||
        normalizedType === "TABLE_SESSION" ||
        normalizedType === "CHECKIN_LOG" ||
        normalizedType === "RENT_RECEIPT" ||
        normalizedType === "OUTBOUND_COMM"
      ) {
        // Record durable change-log entry & idempotent receipt for R2/R3 operational records
        const serverId = localEntityId || `r23_${operationId}`;
        const changeEntry = await appendSyncChange({
          companyId,
          storeId: opStoreId,
          entityType: normalizedType,
          entityId: serverId,
          changeType: "CREATED",
          payload: op.payload || {},
          sourceDeviceId: opDeviceId,
          sourceOperationId: operationId,
          actorId: effectiveActorId,
        });
        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: serverId,
          serverSequence: changeEntry.sequence,
        };
        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: normalizedType,
          entityLocalId: localEntityId,
          serverEntityId: serverId,
          status: "APPLIED",
          serverSequence: changeEntry.sequence,
          responsePayload: resObj,
        });
        results.push(resObj);
      } else if (normalizedType.startsWith("ENTITY:")) {
        const collection = (op.entityType || "").slice(7).trim();
        const opType = (op.operationType || "CREATE").toUpperCase();
        let rawPayload = op.payload && typeof op.payload === "object" ? { ...op.payload } : {};
        delete rawPayload._offlinePending;
        delete rawPayload.createdAt;
        delete rawPayload.updatedAt;
        const incomingId = rawPayload.id;
        delete rawPayload.id;
        delete rawPayload.companyId;

        const delegates = resolveDelegatesForCollection(collection);
        const client = prisma as any;
        let model: any = null;
        for (const d of delegates) {
          if (client?.[d] && typeof client[d].create === "function") {
            const checked = await uploadableFields(params.auth, companyId, collection, d, rawPayload);
            if (!checked.data) throw new Error(checked.error);
            rawPayload = checked.data;
            model = client[d];
            break;
          }
        }

        let serverId = localEntityId || (typeof incomingId === "string" ? incomingId : "") || `ent_${operationId}`;
        let savedPayload: any = { ...rawPayload, id: serverId, companyId };
        let changeType: "CREATED" | "UPDATED" | "DELETED" = "CREATED";

        if (model) {
          const tryTenantCreate = async () => {
            const tenantCandidates: Array<Record<string, any>> = [
              { companyId },
              { schoolId: companyId },
              ...(opStoreId ? [{ storeId: opStoreId }] : [{ storeId: companyId }]),
            ];
            for (const tenantPatch of tenantCandidates) {
              const created = await runWithoutSyncHook(() =>
                model.create({ data: { ...rawPayload, ...tenantPatch } }).catch(() => null)
              );
              if (created?.id) return created;
            }
            return null;
          };

          const tryTenantWhere = () => [
            { id: localEntityId, companyId },
            { id: localEntityId, schoolId: companyId },
            { id: localEntityId, storeId: opStoreId || companyId },
          ];

          if (opType === "DELETE") {
            changeType = "DELETED";
            if (localEntityId && !localEntityId.startsWith("loc_")) {
              for (const where of tryTenantWhere()) {
                const del = await runWithoutSyncHook(() =>
                  model.deleteMany({ where }).catch(() => null)
                );
                if (del && del.count > 0) break;
              }
            }
          } else if (opType === "UPDATE") {
            changeType = "UPDATED";
            if (localEntityId && !localEntityId.startsWith("loc_")) {
              let updatedCount = 0;
              for (const where of tryTenantWhere()) {
                const updated = await runWithoutSyncHook(() =>
                  model.updateMany({ where, data: rawPayload }).catch(() => ({ count: 0 }))
                );
                if (updated && updated.count > 0) {
                  updatedCount = updated.count;
                  break;
                }
              }
              if (updatedCount === 0) {
                const created = await tryTenantCreate();
                if (created?.id) {
                  serverId = created.id;
                  savedPayload = created;
                }
              }
            }
          } else {
            changeType = "CREATED";
            const created = await tryTenantCreate();
            if (created?.id) {
              serverId = created.id;
              savedPayload = created;
            }
          }
        }

        if (localEntityId && serverId && localEntityId !== serverId) {
          remappings.set(localEntityId, serverId);
        }

        const changeEntry = await appendSyncChange({
          companyId,
          storeId: opStoreId,
          entityType: normalizedType,
          entityId: serverId,
          changeType,
          payload: savedPayload,
          sourceDeviceId: opDeviceId,
          sourceOperationId: operationId,
          actorId: effectiveActorId,
        });

        const resObj: ProcessedSyncOperationResult = {
          operationId,
          idempotencyKey,
          status: "SUCCESS",
          serverEntityId: serverId,
          serverSequence: changeEntry.sequence,
          remapping:
            localEntityId && serverId && localEntityId !== serverId
              ? { localId: localEntityId, serverId }
              : undefined,
        };
        await recordOperationReceipt({
          companyId,
          storeId: opStoreId,
          deviceId: opDeviceId,
          operationId,
          idempotencyKey,
          entityType: normalizedType,
          entityLocalId: localEntityId,
          serverEntityId: serverId,
          status: "APPLIED",
          serverSequence: changeEntry.sequence,
          responsePayload: resObj,
        });
        results.push(resObj);
      } else {
        results.push({
          operationId,
          idempotencyKey,
          status: "FAILED",
          error: `Unsupported sync entityType: ${op.entityType}`,
        });
      }
    } catch (opErr: any) {
      console.error(`[SYNC_OP_ERROR] Operation ${operationId} failed:`, opErr.message);

      const isConflict =
        opErr.message?.includes("Insufficient stock") ||
        opErr.message?.includes("no longer available") ||
        opErr.message?.includes("conflict");

      if (isConflict) {
        await prisma.syncConflictRecord
          .create({
            data: {
              companyId,
              storeId: opStoreId,
              deviceId: opDeviceId,
              operationId,
              entityType: normalizedType,
              entityId: localEntityId || null,
              conflictType: "OVERSELL_DISCREPANCY",
              severity: "HIGH",
              status: "OPEN",
              clientPayload: op.payload || {},
              details: opErr.message,
            },
          })
          .catch(() => null);
      }

      results.push({
        operationId,
        idempotencyKey,
        status: isConflict ? "CONFLICT" : "FAILED",
        error: opErr.message || "Failed to process operation",
      });
    }
  }

  return {
    results,
    remappings: Object.fromEntries(remappings.entries()),
  };
}

