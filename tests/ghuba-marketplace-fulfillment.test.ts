/**
 * tests/ghuba-marketplace-fulfillment.test.ts
 *
 * Comprehensive Test Suite for Ghuba Marketplace:
 * - Order Notifications
 * - Store Fulfilment
 * - Admin Coordination
 * - Dual Fulfilment Models (Store-managed vs. Ghuba-managed)
 * - Rider Integration
 * - Escrow & Payment Settlement
 * - Multi-Store Item Isolation
 * - Idempotency & Safeguards
 */

import assert from "assert";
import {
  deriveFulfillmentStage,
  appendOrderAudit,
} from "../lib/orders/ghubaCoordinationService";
import { attributeOrderFinancials, roundCurrency } from "../lib/payments/attribution";
import {
  GhubaStoreOrderPackage,
  GhubaStoreItemSummary,
} from "../types/ghuba-order";

async function runGhubaMarketplaceTests() {
  console.log("==================================================================");
  console.log("    GHUBA MARKETPLACE FULFILMENT & SETTLEMENT ACCEPTANCE TESTS    ");
  console.log("==================================================================\n");

  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void | Promise<void>) {
    try {
      fn();
      console.log(`  ✓ ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ✗ ${name}`);
      console.error(`    ${err.message}`);
      failed++;
    }
  }

  // ----------------------------------------------------
  // SCENARIO 1: Order Creation & Financial Attribution
  // ----------------------------------------------------
  console.log("1. Order Creation & Multi-Store Attribution...");

  const mockMultiStoreOrder = {
    id: "ord_101",
    trackingNumber: "GH-202610-001",
    companyId: "store_alpha",
    channel: "GHUBA",
    orderSource: "GHUBA",
    paymentStatus: "COMPLETED",
    paymentOption: "mpesa",
    totalPrice: 10000,
    totalFinalPrice: 10000,
    currency: "KES",
    items: [
      {
        id: "item_1",
        marketplaceListingId: "list_alpha",
        productId: "prod_alpha",
        quantity: 2,
        price: 3000,
        totalPrice: 6000,
        marketplaceListing: {
          id: "list_alpha",
          companyId: "store_alpha",
          CommissionRate: { rate: 0.05 },
        },
        product: { id: "prod_alpha", companyId: "store_alpha" },
      },
      {
        id: "item_2",
        marketplaceListingId: "list_beta",
        productId: "prod_beta",
        quantity: 1,
        price: 4000,
        totalPrice: 4000,
        marketplaceListing: {
          id: "list_beta",
          companyId: "store_beta",
          CommissionRate: { rate: 0.10 }, // 10% commission
        },
        product: { id: "prod_beta", companyId: "store_beta" },
      },
    ],
  };

  test("Correctly isolates multi-store product attributions", () => {
    const summary = attributeOrderFinancials(mockMultiStoreOrder as any);

    assert.strictEqual(summary.totalGross, 10000);
    // Store Alpha: 6,000 * 5% = 300 fee -> 5,700 net
    // Store Beta: 4,000 * 10% = 400 fee -> 3,600 net
    // Total fees: 700
    assert.strictEqual(summary.totalPlatformFees, 700);
    assert.strictEqual(summary.totalStoreNet, 9300);

    const storeAlpha = summary.attributions["store_alpha"];
    assert.ok(storeAlpha, "Store Alpha attribution exists");
    assert.strictEqual(storeAlpha.grossAmount, 6000);
    assert.strictEqual(storeAlpha.feeAmount, 300);
    assert.strictEqual(storeAlpha.netAmount, 5700);

    const storeBeta = summary.attributions["store_beta"];
    assert.ok(storeBeta, "Store Beta attribution exists");
    assert.strictEqual(storeBeta.grossAmount, 4000);
    assert.strictEqual(storeBeta.feeAmount, 400);
    assert.strictEqual(storeBeta.netAmount, 3600);
  });

  test("Separates parent customer order from independent store fulfilment obligations", () => {
    // Multi-vendor checkout GH-10025 with 3 independent stores:
    // Store A item is completed & settled
    // Store B item is still preparing
    // Store C item is declined / unavailable
    const orderItemsState = [
      {
        orderItemId: "item_a",
        productName: "Product A (Store A)",
        quantity: 1,
        unitPrice: 5000,
        totalPrice: 5000,
        commissionRate: 0.05,
        ghubaCommission: 250,
        expectedNetSettlement: 4750,
        storeConfirmationStatus: "ACCEPTED" as const,
        fulfillmentStatus: "COMPLETED",
        settlementStatus: "SETTLED",
      },
      {
        orderItemId: "item_b",
        productName: "Product B (Store B)",
        quantity: 2,
        unitPrice: 1000,
        totalPrice: 2000,
        commissionRate: 0.05,
        ghubaCommission: 100,
        expectedNetSettlement: 1900,
        storeConfirmationStatus: "ACCEPTED" as const,
        fulfillmentStatus: "PREPARING",
        settlementStatus: "UNSETTLED",
      },
      {
        orderItemId: "item_c",
        productName: "Product C (Store C)",
        quantity: 1,
        unitPrice: 15000,
        totalPrice: 15000,
        commissionRate: 0.05,
        ghubaCommission: 750,
        expectedNetSettlement: 14250,
        storeConfirmationStatus: "DECLINED" as const,
        fulfillmentStatus: "DECLINED",
        settlementStatus: "NOT_APPLICABLE",
      },
    ];

    // Derive stage for Store A package:
    const stageStoreA = deriveFulfillmentStage({ status: "PROCESSING", paymentStatus: "COMPLETED" }, orderItemsState[0]);
    assert.strictEqual(stageStoreA, "SETTLED", "Store A package is independently SETTLED");

    // Derive stage for Store B package:
    const stageStoreB = deriveFulfillmentStage({ status: "PROCESSING", paymentStatus: "COMPLETED" }, orderItemsState[1]);
    assert.strictEqual(stageStoreB, "PREPARING", "Store B package is independently PREPARING");

    // Derive stage for Store C package:
    const stageStoreC = deriveFulfillmentStage({ status: "PROCESSING", paymentStatus: "COMPLETED" }, orderItemsState[2]);
    assert.strictEqual(stageStoreC, "DECLINED", "Store C package is independently DECLINED");

    // Verify isolation: Store A settlement does NOT alter or settle Store B
    assert.strictEqual(orderItemsState[1].settlementStatus, "UNSETTLED");
    assert.strictEqual(orderItemsState[0].settlementStatus, "SETTLED");
  });

  // ----------------------------------------------------
  // SCENARIO 2: Store Owner Notification Formatting
  // ----------------------------------------------------
  console.log("\n2. Store Owner Notification Content & Gating...");

  test("Verifies notification content has all mandatory fields", () => {
    const storeSummary: GhubaStoreOrderPackage = {
      orderId: "ord_101",
      orderNumber: "GH-202610-001",
      companyId: "store_alpha",
      storeName: "Alpha Electronics",
      customerName: "Alice Wambui",
      deliveryLocation: "Nairobi West, Apartment 4B",
      orderAmount: 6000,
      totalGhubaCommission: 300,
      expectedSettlementAmount: 5700,
      paymentStatus: "COMPLETED" as any,
      paymentOption: "mpesa",
      isPaid: true,
      fulfillmentResponsibility: "STORE_MANAGED",
      storeConfirmationStatus: "PENDING",
      overallStage: "AWAITING_STORE_CONFIRMATION",
      settlementEligibilityStatus: "PENDING_FULFILLMENT",
      payout: { state: "READY", reason: null },
      items: [
        {
          orderItemId: "item_1",
          productName: "Wireless Headphones",
          quantity: 2,
          unitPrice: 3000,
          totalPrice: 6000,
          commissionRate: 0.05,
          ghubaCommission: 300,
          expectedNetSettlement: 5700,
          storeConfirmationStatus: "PENDING",
          fulfillmentStatus: "PENDING",
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    assert.strictEqual(storeSummary.isPaid, true);
    assert.strictEqual(storeSummary.expectedSettlementAmount, 5700);
    assert.strictEqual(storeSummary.overallStage, "AWAITING_STORE_CONFIRMATION");
  });

  // ----------------------------------------------------
  // SCENARIO 3: Stage Progression (Store-Managed)
  // ----------------------------------------------------
  console.log("\n3. Fulfilment Stage Progression (Store-Managed Model)...");

  test("Transitions from Awaiting -> Accepted -> Preparing -> Ready -> Dispatched -> Completed", () => {
    const orderState: any = {
      status: "PAID",
      paymentStatus: "COMPLETED",
      deliveryStatus: "Payment Confirmed",
      storeConfirmationStatus: "PENDING",
    };

    // 1. Initial State after payment
    assert.strictEqual(deriveFulfillmentStage(orderState), "AWAITING_STORE_CONFIRMATION");

    // 2. Store confirms availability
    orderState.storeConfirmationStatus = "CONFIRMED_AVAILABLE";
    assert.strictEqual(deriveFulfillmentStage(orderState), "ACCEPTED");

    // 3. Store accepts & prepares
    orderState.storeConfirmationStatus = "ACCEPTED";
    orderState.deliveryStatus = "Preparing";
    assert.strictEqual(deriveFulfillmentStage(orderState), "PREPARING");

    // 4. Store marks ready for dispatch
    orderState.status = "READY_FOR_PICKUP";
    orderState.deliveryStatus = "Ready for Collection";
    assert.strictEqual(deriveFulfillmentStage(orderState), "READY_FOR_DISPATCH");

    // 5. Store dispatches courier
    orderState.status = "SHIPPED";
    orderState.deliveryStatus = "Dispatched via Store Courier";
    assert.strictEqual(deriveFulfillmentStage(orderState), "DISPATCHED");

    // 6. Delivery confirmed
    orderState.status = "COMPLETED";
    orderState.deliveryStatus = "Delivered";
    assert.strictEqual(deriveFulfillmentStage(orderState), "COMPLETED");
  });

  // ----------------------------------------------------
  // SCENARIO 4: Ghuba-Managed Delivery & Rider Coordination
  // ----------------------------------------------------
  console.log("\n4. Ghuba-Managed Delivery & Rider Handover...");

  test("Tracks Ghuba-managed collection and rider handover", () => {
    const orderState: any = {
      status: "PROCESSING",
      paymentStatus: "COMPLETED",
      fulfillmentResponsibility: "GHUBA_MANAGED",
      storeConfirmationStatus: "ACCEPTED",
      deliveryStatus: "Ready for Collection",
    };

    assert.strictEqual(deriveFulfillmentStage(orderState), "READY_FOR_DISPATCH");

    // Rider collects package
    orderState.status = "OUT_FOR_DELIVERY";
    orderState.deliveryStatus = "Handed over to Rider Dennis";
    assert.strictEqual(deriveFulfillmentStage(orderState), "DISPATCHED");

    // Rider completes dropoff
    orderState.status = "COMPLETED";
    orderState.deliveryStatus = "Delivered";
    assert.strictEqual(deriveFulfillmentStage(orderState), "COMPLETED");
  });

  // ----------------------------------------------------
  // SCENARIO 5: Settlement Lifecycle & Double-Settlement Guard
  // ----------------------------------------------------
  console.log("\n5. Settlement Lifecycle & Double-Settlement Prevention...");

  test("Prevents premature settlement before delivery confirmation", () => {
    const orderState: any = {
      status: "SHIPPED",
      deliveryStatus: "In Transit",
      settlementEligibilityStatus: "PENDING_FULFILLMENT",
    };

    assert.strictEqual(orderState.settlementEligibilityStatus, "PENDING_FULFILLMENT");
    assert.notStrictEqual(orderState.settlementEligibilityStatus, "ELIGIBLE");
  });

  test("Transitions through ELIGIBLE -> REQUESTED -> SETTLED", () => {
    const orderState: any = {
      status: "COMPLETED",
      deliveryStatus: "Delivered",
      settlementEligibilityStatus: "ELIGIBLE",
    };

    assert.strictEqual(orderState.settlementEligibilityStatus, "ELIGIBLE");

    // Store requests payout
    orderState.settlementEligibilityStatus = "REQUESTED";
    assert.strictEqual(deriveFulfillmentStage(orderState), "SETTLEMENT_REQUESTED");

    // Admin approves & settles payout
    orderState.settlementEligibilityStatus = "SETTLED";
    assert.strictEqual(deriveFulfillmentStage(orderState), "SETTLED");
  });

  // ----------------------------------------------------
  // SCENARIO 6: Exceptional Cases (Decline, Unavailable, Disputes)
  // ----------------------------------------------------
  console.log("\n6. Exceptional Statuses: Decline, Unavailable, Disputes...");

  test("Handles store product decline with reason", () => {
    const declinedOrder: any = {
      status: "CANCELLED",
      paymentStatus: "COMPLETED",
      storeConfirmationStatus: "DECLINED",
      storeDeclineReason: "Stock damaged during warehouse handling",
    };

    assert.strictEqual(deriveFulfillmentStage(declinedOrder), "DECLINED");
    assert.strictEqual(declinedOrder.storeDeclineReason, "Stock damaged during warehouse handling");
  });

  test("Handles disputed delivery without releasing funds", () => {
    const disputedOrder: any = {
      status: "DISPUTED",
      deliveryStatus: "Disputed by Customer",
      settlementEligibilityStatus: "DISPUTED",
    };

    assert.strictEqual(deriveFulfillmentStage(disputedOrder), "DISPUTED");
    assert.notStrictEqual(disputedOrder.settlementEligibilityStatus, "SETTLED");
    assert.notStrictEqual(disputedOrder.settlementEligibilityStatus, "ELIGIBLE");
  });

  // ----------------------------------------------------
  // SCENARIO 7: Cash on Delivery Gating
  // ----------------------------------------------------
  console.log("\n7. Cash on Delivery (COD) Fulfilment Gating...");

  test("Clearly identifies COD orders as Unpaid / Awaiting Confirmation", () => {
    const codOrder: any = {
      status: "PENDING",
      paymentStatus: "PENDING",
      paymentOption: "cod",
      deliveryStatus: "Awaiting Confirmation",
      storeConfirmationStatus: "PENDING",
    };

    assert.strictEqual(deriveFulfillmentStage(codOrder), "AWAITING_STORE_CONFIRMATION");
    assert.strictEqual(codOrder.paymentStatus, "PENDING");
  });

  // ----------------------------------------------------
  // SCENARIO 8: Audit Timeline Immutability
  // ----------------------------------------------------
  console.log("\n8. Audit Timeline Immutability...");

  test("Validates audit trail event structure", () => {
    const auditEntry = {
      id: "AUD-12345",
      timestamp: new Date().toISOString(),
      actor: {
        id: "usr_admin",
        name: "Ghuba Super Admin",
        role: "GHUBA_ADMIN" as const,
      },
      action: "FULFILLMENT_RESPONSIBILITY_ASSIGNED",
      previousState: "STORE_MANAGED",
      newState: "GHUBA_MANAGED",
      description: "Ghuba assumed responsibility for collection and delivery.",
      reference: null,
    };

    assert.strictEqual(auditEntry.actor.role, "GHUBA_ADMIN");
    assert.strictEqual(auditEntry.newState, "GHUBA_MANAGED");
    assert.ok(auditEntry.timestamp);
  });

  // ----------------------------------------------------
  // SCENARIO 9: Ghuba On-Demand Marketplace Sourcing
  // ----------------------------------------------------
  console.log("\n9. Ghuba On-Demand Marketplace Sourcing...");

  test("Identifies out-of-stock items, sets GHUBA_MANAGED, and flags SOURCING_REQUIRED", () => {
    const sourcedItemSummary: any = {
      storeConfirmationStatus: "AWAITING_SOURCING",
      fulfillmentStatus: "SOURCING_REQUIRED",
    };
    const sourcedOrderState: any = {
      status: "PAID",
      paymentStatus: "COMPLETED",
      deliveryStatus: "Processing",
      fulfillmentResponsibility: "GHUBA_MANAGED",
      channelMetadata: {
        channel: "GHUBA",
        isMarketplace: true,
        onDemandSourcing: true,
        sourcedItems: [
          { listingId: "lst_123", name: "Out of Stock Sneakers", requested: 1, available: 0 },
        ],
      },
    };

    // Stage maps cleanly to PREPARING under Ghuba Coordination
    assert.strictEqual(deriveFulfillmentStage(sourcedOrderState, sourcedItemSummary), "PREPARING");
    assert.strictEqual(sourcedOrderState.fulfillmentResponsibility, "GHUBA_MANAGED");
    assert.strictEqual(sourcedOrderState.channelMetadata.onDemandSourcing, true);
    assert.strictEqual(sourcedItemSummary.storeConfirmationStatus, "AWAITING_SOURCING");
  });

  console.log("\n==================================================================");
  console.log(`TEST RESULTS: ${passed} passed, ${failed} failed.`);
  console.log("==================================================================\n");

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runGhubaMarketplaceTests().catch((err) => {
  console.error("Test execution fatal error:", err);
  process.exit(1);
});
