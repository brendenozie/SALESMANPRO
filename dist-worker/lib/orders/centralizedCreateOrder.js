"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePaymentMethodType = resolvePaymentMethodType;
exports.createOrder = createOrder;
const pricing_1 = require("@/lib/pricing");
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const client_1 = require("@prisma/client");
const crypto_1 = __importDefault(require("crypto"));
const notificationService_1 = require("@/lib/notifications/notificationService");
/* -------------------------------------------------------------------------- */
/* HELPERS                                                                    */
/* -------------------------------------------------------------------------- */
function safeNumber(value, fallback = 0) {
    const num = Number(value);
    return Number.isFinite(num) ? num : fallback;
}
function generateTrackingNumber() {
    const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, "");
    const randomPart = crypto_1.default.randomBytes(4).toString("hex").toUpperCase();
    return `TRK-${datePart}-${randomPart}`;
}
function normalizePhone(phone) {
    return phone.trim().replace(/[^\d+]/g, "");
}
function normalizeEmail(email) {
    return email.trim().toLowerCase();
}
function normalizeString(value) {
    if (!value)
        return undefined;
    const normalized = value.trim();
    return normalized.length ? normalized : undefined;
}
function resolveOrderSource(source) {
    switch (source?.toUpperCase()) {
        case "POS":
        case "IN_PERSON":
            return client_1.OrderSource.IN_PERSON;
        case "MOBILE":
            return client_1.OrderSource.MOBILE;
        case "WHATSAPP":
        case "AI":
        case "WEBSITE":
        default:
            return client_1.OrderSource.WEBSITE;
    }
}
/* -------------------------------------------------------------------------- */
/* MAIN SERVICE                                                               */
/* -------------------------------------------------------------------------- */
function resolvePaymentMethodType(paymentOption) {
    const clean = (paymentOption || "").toLowerCase().trim();
    if (clean === "pickupatshop" || clean === "pickup")
        return client_1.PaymentMethodType.PICKUP;
    if (clean === "cod")
        return client_1.PaymentMethodType.COD;
    if (clean === "mpesa" || clean === "m-pesa")
        return client_1.PaymentMethodType.MPESA;
    if (clean === "card")
        return client_1.PaymentMethodType.CARD;
    if (clean === "paystack")
        return client_1.PaymentMethodType.PAYSTACK;
    if (clean === "ghuba")
        return client_1.PaymentMethodType.GHUBA;
    if (clean === "stripe")
        return client_1.PaymentMethodType.STRIPE;
    if (clean === "paypal")
        return client_1.PaymentMethodType.PAYPAL;
    if (clean === "cash")
        return client_1.PaymentMethodType.CASH;
    if (clean === "split")
        return client_1.PaymentMethodType.SPLIT;
    if (clean === "loyalty")
        return client_1.PaymentMethodType.LOYALTY;
    if (clean === "credit")
        return client_1.PaymentMethodType.CREDIT;
    return client_1.PaymentMethodType.PENDING;
}
async function createOrder(input) {
    // 1. Validation with Walk-in / Anonymous Customer Fallbacks
    const isWalkIn = Boolean(input.isWalkIn || !input.consumerId || input.customerType === "WALK_IN");
    const customerName = (input.name || "").trim() || (isWalkIn ? "Walk-in Customer" : "");
    if (!customerName)
        throw new Error("Customer name is required.");
    const companyId = normalizeString(input.companyId);
    const consumerId = normalizeString(input.consumerId);
    const email = normalizeEmail(input.email || (isWalkIn ? "walkin@pos.local" : ""));
    const phone = normalizePhone(input.phone || (isWalkIn ? "0000000000" : ""));
    const mpesaPhone = input.mpesaPhone
        ? normalizePhone(input.mpesaPhone)
        : undefined;
    const paymentOption = normalizeString(input.paymentOption) ?? "cod";
    // 2. Idempotency Check
    if (input.idempotencyKey) {
        const existingOrder = await prismadb_1.default.customerOrder.findFirst({
            where: { idempotencyKey: input.idempotencyKey },
            include: { items: true },
        });
        if (existingOrder) {
            return {
                order: existingOrder,
                pricing: {
                    subtotal: safeNumber(existingOrder.totalPrice),
                    discount: safeNumber(existingOrder.totalDiscount),
                    tax: safeNumber(existingOrder.totalTax),
                    shipping: safeNumber(existingOrder.totalShipping),
                    total: safeNumber(existingOrder.totalFinalPrice),
                    itemCount: existingOrder.items.length,
                },
                trackingNumber: existingOrder.trackingNumber ?? generateTrackingNumber(),
                payment: {
                    option: existingOrder.paymentOption ?? paymentOption,
                    status: existingOrder.paymentStatus,
                },
                orderType: input.orderType ?? "PRODUCT",
                alreadyExists: true,
                created: false,
            };
        }
    }
    // 3. Resolve Store Company ID (if missing)
    let resolvedCompanyId = companyId;
    if (!resolvedCompanyId && input.items?.length) {
        for (const item of input.items) {
            const candidateId = item.marketplaceListingId || item.productId;
            if (!candidateId)
                continue;
            const isValidOid = /^[0-9a-fA-F]{24}$/.test(candidateId);
            let sampleListing = isValidOid
                ? await prismadb_1.default.marketplaceListings.findUnique({
                    where: { id: candidateId },
                    select: { companyId: true },
                })
                : null;
            if (!sampleListing) {
                sampleListing = await prismadb_1.default.marketplaceListings.findFirst({
                    where: { productId: candidateId },
                    select: { companyId: true },
                });
            }
            if (sampleListing?.companyId) {
                resolvedCompanyId = sampleListing.companyId;
                break;
            }
            const sampleProduct = isValidOid
                ? await prismadb_1.default.product.findUnique({
                    where: { id: candidateId },
                    select: { companyId: true },
                })
                : null;
            if (sampleProduct?.companyId) {
                resolvedCompanyId = sampleProduct.companyId;
                break;
            }
        }
    }
    if (!resolvedCompanyId) {
        throw new Error("Unable to resolve store company ID for this order.");
    }
    const isMarketplaceOrder = Boolean(input.channel === "GHUBA" ||
        input.channel === "REELS_QUICK_BUY" ||
        input.metadata?.isMarketplace === true ||
        input.metadata?.channel === "GHUBA");
    // 4. Calculate Pricing Authoritatively via calculateOrderPricing Engine
    const pricing = await (0, pricing_1.calculateOrderPricing)({
        companyId: resolvedCompanyId,
        items: input.items.map((item) => ({
            marketplaceListingId: item.marketplaceListingId,
            quantity: item.quantity,
            selectedOptions: item.selectedOptions ?? [],
            date: item.date ?? undefined,
            timeSlot: item.timeSlot ?? undefined,
            itemType: item.itemType ?? undefined,
            storePackageId: item.storePackageId ?? undefined,
            tierId: item.tierId ?? undefined,
            selectedAddons: item.selectedAddons ?? undefined,
        })),
        promoCode: input.promoCode ?? undefined,
        awardId: input.awardId ?? undefined,
        awardCode: input.awardCode ?? undefined,
        userId: input.userId ?? undefined,
        beneficiaryEmail: email ?? undefined,
        shippingMethod: input.shippingMethod ?? undefined,
        isMarketplace: isMarketplaceOrder,
    });
    // 4b. Atomically reserve applied benefits (coupons, grants, scholarships, automatic offers)
    let activeBenefitReservationId = input.benefitReservationId || null;
    if (!activeBenefitReservationId &&
        pricing.benefitBreakdown &&
        pricing.benefitBreakdown.appliedBenefits.length > 0) {
        try {
            const { reserveCheckoutBenefits } = await Promise.resolve().then(() => __importStar(require("@/lib/benefits/reservationService")));
            const resKey = `order-ben:${input.idempotencyKey || `${resolvedCompanyId}:${email || "guest"}:${Date.now()}`}`;
            const reserved = await reserveCheckoutBenefits({
                idempotencyKey: resKey,
                companyId: resolvedCompanyId,
                lines: pricing.items.map((ri) => ({
                    resourceType: (ri.pricingMode === "SERVICE" || ri.pricingMode === "BOOKING"
                        ? "SERVICE"
                        : ri.pricingMode === "DIGITAL"
                            ? "DIGITAL_PRODUCT"
                            : ri.pricingMode === "RENTAL"
                                ? "RENTAL"
                                : "PRODUCT"),
                    resourceId: ri.marketplaceListingId,
                    amount: Math.max(0, ri.subtotal - ri.discount),
                })),
                taxAmount: pricing.tax,
                userId: input.userId ?? undefined,
                beneficiaryEmail: email ?? undefined,
                couponCode: input.promoCode ?? undefined,
                awardId: input.awardId ?? undefined,
                awardCode: input.awardCode ?? undefined,
            });
            activeBenefitReservationId = reserved.reservation?.id || null;
        }
        catch (benErr) {
            console.warn("[centralizedCreateOrder] Benefit reservation warning:", benErr);
        }
    }
    // 5. Compute Order Defaults & Statuses
    const trackingNumber = normalizeString(input.trackingNumber) ?? generateTrackingNumber();
    const resolvedSource = resolveOrderSource(input.orderSource);
    let computedPaymentStatus = input.paymentStatus ?? client_1.PaymentStatus.PENDING;
    if (paymentOption === "cash" || paymentOption === "split") {
        computedPaymentStatus = client_1.PaymentStatus.COMPLETED;
    }
    let computedOrderStatus = input.orderStatus ?? client_1.OrderStatus.PENDING;
    if (computedPaymentStatus === client_1.PaymentStatus.COMPLETED) {
        computedOrderStatus = client_1.OrderStatus.PAID;
    }
    // 6. DB Transaction (Order Creation + Inventory Decrement)
    const lowStockWarnings = [];
    const oversellDiscrepancies = [];
    const marketplaceSourcedItems = [];
    let requiresMarketplaceSourcing = false;
    let foundInsideTx = false;
    const isOfflineSync = Boolean(input.isOfflineSync ||
        (input.metadata &&
            (input.metadata.channel === "OFFLINE_POS_SYNC" ||
                input.metadata._offlineSync === true)));
    const offlinePolicy = input.offlinePolicy || "CONTROLLED";
    const syncDeviceId = input.deviceId ||
        (input.metadata && typeof input.metadata.deviceId === "string"
            ? input.metadata.deviceId
            : "POS_TERMINAL");
    const order = await prismadb_1.default.$transaction(async (tx) => {
        // Double-check idempotency inside transaction to prevent concurrent race duplicates
        if (input.idempotencyKey) {
            const concurrentExisting = await tx.customerOrder.findFirst({
                where: { idempotencyKey: input.idempotencyKey },
                include: { items: true },
            });
            if (concurrentExisting) {
                foundInsideTx = true;
                return concurrentExisting;
            }
        }
        // Pre-evaluate stock availability for On-Demand Marketplace Sourcing
        const productItemIds = pricing.items
            .filter((p) => p.pricingMode === "PRODUCT")
            .map((p) => p.marketplaceListingId)
            .filter((id) => /^[0-9a-fA-F]{24}$/.test(id));
        const existingListings = productItemIds.length > 0
            ? await tx.marketplaceListings.findMany({
                where: { id: { in: productItemIds } },
                select: { id: true, name: true, quantity: true, isAvailable: true, productId: true },
            })
            : [];
        const listingStockMap = new Map(existingListings.map((l) => [l.id, l]));
        if (isMarketplaceOrder) {
            for (const pItem of pricing.items) {
                const l = listingStockMap.get(pItem.marketplaceListingId);
                if (l && (l.quantity < pItem.quantity || !l.isAvailable)) {
                    marketplaceSourcedItems.push({
                        listingId: l.id,
                        name: l.name,
                        requested: pItem.quantity,
                        available: l.quantity,
                    });
                }
            }
            requiresMarketplaceSourcing = marketplaceSourcedItems.length > 0;
        }
        let shouldAutoSendToKitchen = Boolean(input.tableId || input.kitchenStatus === "SENT");
        if (!shouldAutoSendToKitchen && !input.isHeld && !input.kitchenStatus) {
            const companyMeta = await tx.company.findUnique({
                where: { id: resolvedCompanyId },
                select: { category: true, variant: true },
            });
            const isRestaurantTenant = (companyMeta?.category || "").toLowerCase().includes("restaurant") ||
                (companyMeta?.variant || "").toLowerCase().includes("restaurant");
            const isImmediateConfirmationPayment = computedPaymentStatus === client_1.PaymentStatus.COMPLETED ||
                ["cod", "pickupatshop", "cash"].includes(paymentOption);
            if (isRestaurantTenant && isImmediateConfirmationPayment) {
                shouldAutoSendToKitchen = true;
            }
        }
        const resolvedKitchenStatus = input.kitchenStatus ?? (shouldAutoSendToKitchen ? "SENT" : "NOT_SENT");
        const createdOrder = await tx.customerOrder.create({
            data: {
                consumerId: consumerId ?? undefined,
                companyId: resolvedCompanyId,
                name: customerName,
                email,
                phone,
                mpesaPhone,
                paymentOption,
                paymentMethod: resolvePaymentMethodType(paymentOption),
                paymentStatus: computedPaymentStatus,
                status: computedOrderStatus,
                orderSource: resolvedSource,
                channel: (input.channel === "GHUBA" || input.channel === "REELS_QUICK_BUY" ? "WEBSITE" : (input.channel || (input.posSessionId ? "POS" : "WEBSITE"))),
                fulfillmentResponsibility: (requiresMarketplaceSourcing
                    ? "GHUBA_MANAGED"
                    : (input.fulfillmentResponsibility || "STORE_MANAGED")),
                channelMetadata: {
                    ...(input.metadata || {}),
                    channel: input.channel || (input.posSessionId ? "POS" : "WEBSITE"),
                    isMarketplace: isMarketplaceOrder,
                    marketplace: isMarketplaceOrder ? "GHUBA" : undefined,
                    ...(activeBenefitReservationId
                        ? {
                            benefitReservationId: activeBenefitReservationId,
                            benefitBreakdown: pricing.benefitBreakdown,
                        }
                        : {}),
                    ...(requiresMarketplaceSourcing
                        ? {
                            onDemandSourcing: true,
                            sourcedItems: marketplaceSourcedItems,
                        }
                        : {}),
                },
                actorType: (input.actorType || (input.posSessionId ? "STAFF" : "CUSTOMER")),
                trackingNumber,
                shippingAddress: input.shippingAddress ?? undefined,
                billingAddress: input.billingAddress ?? undefined,
                shippingMethod: input.shippingMethod ?? undefined,
                delivery: pricing.requiresDelivery || (input.delivery ?? false),
                deliveryStatus: input.deliveryStatus ??
                    (computedPaymentStatus === client_1.PaymentStatus.COMPLETED
                        ? "Processing"
                        : "Pending"),
                deliveryFee: input.deliveryFee ?? pricing.shipping,
                notes: input.notes ?? (requiresMarketplaceSourcing ? "[Ghuba Central On-Demand Sourcing]" : undefined),
                specialInstructions: input.specialInstructions ?? undefined,
                giftMessage: input.giftMessage ?? undefined,
                isGift: input.isGift ?? false,
                giftWrap: input.giftWrap ?? false,
                deliveryDate: input.deliveryDate ?? undefined,
                deliveryTimeSlot: input.deliveryTimeSlot ?? undefined,
                deliveryInstructions: input.deliveryInstructions ?? undefined,
                promoCode: input.promoCode ?? undefined,
                totalPrice: pricing.subtotal,
                totalDiscount: pricing.totalDiscount,
                totalTax: pricing.tax,
                totalShipping: pricing.shipping,
                totalFinalPrice: pricing.total,
                idempotencyKey: input.idempotencyKey ?? undefined,
                posSessionId: input.posSessionId ?? undefined,
                operatorId: input.operatorId ?? undefined,
                cashierName: input.cashierName ?? undefined,
                tableId: input.tableId ?? undefined,
                tableSessionId: input.tableSessionId ?? undefined,
                tableNumber: input.tableNumber ?? undefined,
                guestCount: input.guestCount ?? undefined,
                serviceMode: input.serviceMode ?? (input.delivery ? "DELIVERY" : "DINE_IN"),
                kitchenStatus: resolvedKitchenStatus,
                kitchenSentAt: resolvedKitchenStatus === "SENT" ? new Date() : undefined,
                isHeld: input.isHeld ?? false,
                heldAt: input.isHeld ? new Date() : undefined,
                heldNote: input.heldNote ?? undefined,
                heldByStaff: input.heldByStaff ?? input.cashierName ?? undefined,
                isWalkIn,
                customerType: input.customerType || (isWalkIn ? "WALK_IN" : "REGISTERED"),
                items: {
                    create: pricing.items.map((pItem) => {
                        const origItem = input.items.find((i) => i.marketplaceListingId === pItem.marketplaceListingId);
                        const isSourced = isMarketplaceOrder && marketplaceSourcedItems.some((s) => s.listingId === pItem.marketplaceListingId);
                        return {
                            marketplaceListingId: /^[0-9a-fA-F]{24}$/.test(pItem.marketplaceListingId)
                                ? pItem.marketplaceListingId
                                : undefined,
                            quantity: pItem.quantity,
                            price: pItem.unitPriceWithOptions,
                            totalPrice: pItem.total,
                            discount: pItem.discount,
                            tax: pItem.tax,
                            itemType: pItem.itemType || origItem?.itemType || "PRODUCT",
                            storePackageId: pItem.storePackageId || origItem?.storePackageId || undefined,
                            packageSnapshot: pItem.packageSnapshot
                                ? pItem.packageSnapshot
                                : undefined,
                            serviceNotes: origItem?.serviceNotes ?? (isSourced ? "Marketplace On-Demand Sourcing Required" : undefined),
                            course: origItem?.course ?? undefined,
                            kitchenStatus: origItem?.kitchenStatus ?? (resolvedKitchenStatus === "SENT" ? "SENT" : "PENDING"),
                            storeConfirmationStatus: isSourced ? "AWAITING_SOURCING" : (input.tableId ? "ACCEPTED" : "PENDING"),
                            fulfillmentStatus: isSourced ? "SOURCING_REQUIRED" : "PENDING",
                            selectedOptions: pItem.selectedOptions ??
                                undefined,
                            date: origItem?.date ?? undefined,
                            timeSlot: origItem?.timeSlot ?? undefined,
                            riderId: origItem?.riderId ?? undefined,
                            ...(origItem?.productId
                                ? { productId: origItem.productId }
                                : {}),
                            ...(origItem?.appointmentId
                                ? { appointmentId: origItem.appointmentId }
                                : {}),
                        };
                    }),
                },
            },
            include: {
                items: true,
            },
        });
        // Increment POS session stats if order is linked to a session
        if (input.posSessionId) {
            await tx.posSession.update({
                where: { id: input.posSessionId },
                data: {
                    totalSales: { increment: pricing.total },
                    totalTransactions: { increment: 1 },
                },
            }).catch(() => null);
        }
        // Stock Decrement Loop with Atomic Concurrency Check (POS -> MARKETPLACELISTINGS -> PRODUCTS -> STOCK)
        for (const pItem of pricing.items) {
            if (pItem.pricingMode === "PRODUCT") {
                const isValidOid = /^[0-9a-fA-F]{24}$/.test(pItem.marketplaceListingId);
                const currentListing = isValidOid
                    ? await tx.marketplaceListings.findUnique({
                        where: { id: pItem.marketplaceListingId },
                        select: { id: true, name: true, quantity: true, isAvailable: true, productId: true },
                    })
                    : null;
                if (!currentListing) {
                    throw new Error(`Item "${pItem.name || pItem.marketplaceListingId}" is not a valid marketplace listing or is no longer available. Please remove it from your cart to proceed.`);
                }
                if (currentListing.quantity < pItem.quantity) {
                    if (isMarketplaceOrder) {
                        // Ghuba On-Demand Marketplace Sourcing:
                        // Insufficient local store stock does NOT block order placement on the marketplace.
                        // Sourcing and fulfillment are centrally managed by Ghuba.
                    }
                    else if (!isOfflineSync || offlinePolicy === "STRICT") {
                        throw new Error(`Insufficient stock for "${currentListing.name}". Available: ${currentListing.quantity}, Requested: ${pItem.quantity}`);
                    }
                }
                const rawRemainingQty = currentListing.quantity - pItem.quantity;
                const isOversold = rawRemainingQty < 0;
                const oversoldUnits = isOversold ? Math.abs(rawRemainingQty) : 0;
                const remainingQty = Math.max(0, rawRemainingQty);
                if (remainingQty <= 5) {
                    lowStockWarnings.push({
                        id: currentListing.id,
                        name: currentListing.name,
                        remaining: remainingQty,
                    });
                }
                // 1. Update MarketplaceListing (clamp display quantity >= 0 while preserving movement delta in ledger)
                await tx.marketplaceListings.update({
                    where: { id: pItem.marketplaceListingId },
                    data: {
                        quantity: isOversold
                            ? 0
                            : {
                                decrement: pItem.quantity,
                            },
                        ...(remainingQty <= 0 && !isMarketplaceOrder
                            ? { isAvailable: false }
                            : {}),
                    },
                });
                // 2. Decrement linked Product and InventoryItem if present
                if (currentListing.productId) {
                    await tx.product.update({
                        where: { id: currentListing.productId },
                        data: {
                            quantity: remainingQty,
                            isAvailable: remainingQty > 0,
                        },
                    }).catch(() => null);
                    const invItem = await tx.inventoryItem.findFirst({
                        where: {
                            productId: currentListing.productId,
                            companyId: resolvedCompanyId,
                        },
                    });
                    if (invItem) {
                        const prevInvQty = Math.max(0, Number(invItem.quantity || 0));
                        const newInvQty = Math.max(0, prevInvQty - pItem.quantity);
                        await tx.inventoryItem.update({
                            where: { id: invItem.id },
                            data: {
                                quantity: newInvQty,
                            },
                        });
                        const { formatLedgerDetails } = await Promise.resolve().then(() => __importStar(require("@/lib/inventory/inventory-service")));
                        const saleType = input.posSessionId ? "POS_SALE" : "SALE";
                        await tx.inventoryLog.create({
                            data: {
                                inventoryId: invItem.id,
                                action: saleType,
                                quantity: pItem.quantity,
                                details: formatLedgerDetails(`${input.posSessionId ? "POS Sale" : "Customer Order"} - Order #${createdOrder.id.slice(-6)} (${createdOrder.trackingNumber || ""})${isOversold ? ` [OFFLINE OVERSELL DISCREPANCY: -${oversoldUnits}]` : ""}`, {
                                    movementType: saleType,
                                    productId: currentListing.productId,
                                    companyId: resolvedCompanyId,
                                    previousQuantity: prevInvQty,
                                    newQuantity: newInvQty,
                                    delta: -pItem.quantity,
                                    relatedOrderId: createdOrder.id,
                                    referenceId: createdOrder.trackingNumber || createdOrder.id,
                                    actorId: input.operatorId || null,
                                    reason: isOversold
                                        ? `Offline sale #${createdOrder.id} oversold by ${oversoldUnits} unit(s) on device ${syncDeviceId}`
                                        : `Order #${createdOrder.id}`,
                                }),
                                ...(input.operatorId && /^[0-9a-fA-F]{24}$/.test(input.operatorId)
                                    ? { userId: input.operatorId }
                                    : {}),
                            },
                        }).catch(() => null);
                    }
                }
                if (isOversold) {
                    let conflictRecordId = null;
                    try {
                        const conflict = await tx.syncConflictRecord?.create({
                            data: {
                                companyId: resolvedCompanyId,
                                storeId: input.storeId || null,
                                deviceId: syncDeviceId,
                                operationId: input.operationId || input.idempotencyKey || createdOrder.id,
                                entityType: "INVENTORY",
                                entityId: currentListing.productId || currentListing.id,
                                conflictType: "OVERSELL_DISCREPANCY",
                                severity: "HIGH",
                                status: "OPEN",
                                clientPayload: {
                                    orderId: createdOrder.id,
                                    trackingNumber: createdOrder.trackingNumber,
                                    marketplaceListingId: currentListing.id,
                                    requestedQuantity: pItem.quantity,
                                },
                                serverState: {
                                    productName: currentListing.name,
                                    availableBeforeSale: currentListing.quantity,
                                    requestedDeduction: pItem.quantity,
                                    oversoldUnits,
                                },
                                details: `Offline sale ${createdOrder.trackingNumber} from device ${syncDeviceId} sold ${pItem.quantity} units of "${currentListing.name}" when only ${currentListing.quantity} were available in cloud stock (discrepancy: -${oversoldUnits}).`,
                            },
                        });
                        conflictRecordId = conflict?.id || null;
                    }
                    catch {
                        // Non-blocking if conflict table is still initializing
                    }
                    oversellDiscrepancies.push({
                        listingId: currentListing.id,
                        productId: currentListing.productId,
                        name: currentListing.name,
                        oversoldUnits,
                        conflictRecordId,
                    });
                }
            }
        }
        // Update Restaurant Table & Session if table was specified
        if (input.tableSessionId) {
            await tx.tableSession.update({
                where: { id: input.tableSessionId },
                data: {
                    orderId: createdOrder.id,
                    status: "ACTIVE",
                },
            }).catch(() => null);
            if (input.tableId) {
                await tx.restaurantTable.update({
                    where: { id: input.tableId },
                    data: {
                        status: "OCCUPIED",
                        currentOrderId: createdOrder.id,
                        currentSessionId: input.tableSessionId,
                    },
                }).catch(() => null);
            }
        }
        else if (input.tableId) {
            await tx.restaurantTable.update({
                where: { id: input.tableId },
                data: {
                    status: "OCCUPIED",
                    currentOrderId: createdOrder.id,
                },
            }).catch(() => null);
        }
        return createdOrder;
    }, { maxWait: 10_000, timeout: 20_000 });
    // Asynchronously dispatch notifications without blocking order response
    (async () => {
        try {
            // 1. Order Created Notification
            await notificationService_1.NotificationService.publishEvent({
                title: `New Order #${trackingNumber || order.id.slice(-6)}`,
                message: `Order of KES ${pricing.total} received from ${customerName || "Customer"} (${pricing.items.length} items).`,
                eventType: "ORDER_CREATED",
                severity: "INFO",
                companyId: resolvedCompanyId,
                actionUrl: `/admin/orders?orderId=${order.id}`,
                resourceType: "order",
                resourceId: order.id,
                recipientPolicy: {
                    type: "STORE_STAFF",
                },
                channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
                idempotencyKey: `order_${order.id}_created`,
            });
            // 2. Low Stock Warnings
            for (const item of lowStockWarnings) {
                const todayStr = new Date().toISOString().slice(0, 10);
                await notificationService_1.NotificationService.publishEvent({
                    title: item.remaining === 0 ? `🚨 Stockout Alert: ${item.name}` : `⚠️ Low Stock Alert: ${item.name}`,
                    message: item.remaining === 0
                        ? `Item "${item.name}" is completely out of stock.`
                        : `Item "${item.name}" has only ${item.remaining} units remaining. Restock recommended.`,
                    eventType: item.remaining === 0 ? "STOCKOUT_WARNING" : "LOW_STOCK_WARNING",
                    severity: item.remaining === 0 ? "CRITICAL" : "WARNING",
                    companyId: resolvedCompanyId,
                    actionUrl: `/admin/inventory`,
                    resourceType: "inventory",
                    resourceId: item.id,
                    recipientPolicy: {
                        type: "STORE_ADMINS",
                    },
                    channels: ["IN_APP", "EMAIL", "PUSH_ANDROID", "PUSH_DESKTOP"],
                    idempotencyKey: `low_stock_${item.id}_${todayStr}`,
                });
            }
            // 3. Ghuba On-Demand Marketplace Sourcing Audit & Super Admin Alert
            if (requiresMarketplaceSourcing && marketplaceSourcedItems.length > 0) {
                try {
                    const { appendOrderAudit } = await Promise.resolve().then(() => __importStar(require("@/lib/orders/ghubaCoordinationService")));
                    await appendOrderAudit(order.id, {
                        actor: { id: "SYSTEM", name: "Ghuba Marketplace Sourcing", role: "SYSTEM" },
                        action: "ON_DEMAND_SOURCING_TRIGGERED",
                        newState: "GHUBA_MANAGED",
                        description: `Order accepted under Ghuba On-Demand Marketplace Sourcing. ${marketplaceSourcedItems.length} item(s) low/out of stock: ${marketplaceSourcedItems.map((s) => `${s.name} (Requested: ${s.requested}, In-Store: ${s.available})`).join(", ")}. Fulfilment responsibility assigned to GHUBA_MANAGED for central procurement.`,
                        metadata: { sourcedItems: marketplaceSourcedItems },
                    });
                    await notificationService_1.NotificationService.publishEvent({
                        title: `📦 Marketplace Sourcing Needed: Order #${trackingNumber || order.id.slice(-6)}`,
                        message: `Customer ordered ${marketplaceSourcedItems.map((s) => s.name).join(", ")} with 0/low store inventory. Central procurement required.`,
                        eventType: "MARKETPLACE_SOURCING_REQUIRED",
                        severity: "WARNING",
                        actionUrl: `/admin/marketplace-gh/orders?orderId=${order.id}`,
                        resourceType: "order",
                        resourceId: order.id,
                        recipientPolicy: { type: "SUPER_ADMINS" },
                        channels: ["IN_APP", "PUSH_DESKTOP", "EMAIL"],
                        idempotencyKey: `sourcing_${order.id}_${Date.now()}`,
                    });
                }
                catch (sourcingErr) {
                    console.warn("[centralizedCreateOrder] Sourcing notification warning:", sourcingErr);
                }
            }
        }
        catch (notifErr) {
            console.warn("[centralizedCreateOrder] Notification dispatch warning:", notifErr?.message || notifErr);
        }
    })();
    if (activeBenefitReservationId && order?.id) {
        Promise.resolve().then(() => __importStar(require("@/lib/benefits/reservationService"))).then(({ attachReservationToOrder }) => attachReservationToOrder(activeBenefitReservationId, order.id))
            .catch((err) => {
            console.warn("[centralizedCreateOrder] attachReservationToOrder warning:", err);
        });
    }
    return {
        order,
        pricing: {
            subtotal: pricing.subtotal,
            discount: pricing.totalDiscount,
            tax: pricing.tax,
            shipping: pricing.shipping,
            total: pricing.total,
            itemCount: pricing.items.length,
        },
        trackingNumber: order.trackingNumber ?? trackingNumber,
        payment: {
            option: paymentOption,
            status: computedPaymentStatus,
        },
        orderType: input.orderType ?? "PRODUCT",
        alreadyExists: foundInsideTx,
        created: !foundInsideTx,
        oversellDiscrepancies,
    };
}
exports.default = createOrder;
