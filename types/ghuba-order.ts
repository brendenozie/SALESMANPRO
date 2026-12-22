/**
 * types/ghuba-order.ts
 *
 * Core TypeScript definitions and contracts for Ghuba Marketplace
 * Order Notifications, Store Fulfilment, Admin Coordination, and Payment Settlement.
 */

import { OrderStatus, PaymentStatus, PaymentMethodType, OrderChannel } from "@prisma/client";

export type FulfillmentResponsibility = "STORE_MANAGED" | "GHUBA_MANAGED";

export type StoreConfirmationStatus = 
  | "PENDING"
  | "CONFIRMED_AVAILABLE"
  | "ACCEPTED"
  | "DECLINED"
  | "UNAVAILABLE"
  | "AWAITING_SOURCING";

export type GhubaFulfillmentStage =
  | "NEW_ORDER"
  | "AWAITING_STORE_CONFIRMATION"
  | "ACCEPTED"
  | "PREPARING"
  | "READY_FOR_DISPATCH"
  | "DISPATCHED"
  | "DELIVERED"
  | "COMPLETED"
  | "SETTLEMENT_REQUESTED"
  | "SETTLEMENT_PROCESSING"
  | "SETTLED"
  | "UNAVAILABLE"
  | "DECLINED"
  | "CANCELLED"
  | "DELIVERY_FAILED"
  | "DISPUTED"
  | "REFUND_PENDING"
  | "REFUNDED";

export type SettlementEligibilityStatus =
  | "PENDING_FULFILLMENT"
  | "ELIGIBLE"
  | "REQUESTED"
  | "PROCESSING"
  | "SETTLED"
  | "REJECTED"
  | "DISPUTED"
  | "REFUNDED"
  | "NOT_APPLICABLE";

export type HandoverType = "GHUBA_RIDER" | "STORE_COURIER" | "CUSTOMER_PICKUP";

export type GhubaMessageType =
  | "TEXT"
  | "AVAILABILITY_REQUEST"
  | "AVAILABILITY_CONFIRM"
  | "FULFILMENT_INSTRUCTION"
  | "DELIVERY_COORDINATION"
  | "SETTLEMENT_UPDATE"
  | "STATUS_CHANGE";

export interface GhubaOrderAuditEntry {
  id: string;
  timestamp: string;
  actor: {
    id: string;
    name: string;
    role: "GHUBA_ADMIN" | "STORE_OWNER" | "RIDER" | "CUSTOMER" | "SYSTEM";
  };
  action: string;
  previousState?: string | null;
  newState: string;
  description: string;
  reference?: string | null;
  metadata?: Record<string, any>;
}

export interface GhubaStoreItemSummary {
  orderItemId: string;
  marketplaceListingId?: string | null;
  productId?: string | null;
  productName: string;
  productImage?: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  commissionRate: number;
  ghubaCommission: number;
  expectedNetSettlement: number;
  storeConfirmationStatus: StoreConfirmationStatus;
  fulfillmentStatus: string;
  settlementStatus?: string;
  declineReason?: string | null;
}

/** Whether Ghuba holds the money needed to pay the store. Decided by lib/orders/payoutEligibility.ts */
export interface GhubaPayoutState {
  state: "READY" | "NEEDS_CASH_CONFIRMATION" | "BLOCKED";
  reason: string | null;
}

export interface GhubaStoreOrderPackage {
  orderId: string;
  orderNumber: string;
  companyId: string;
  storeName: string;
  storePhone?: string | null;
  storeEmail?: string | null;
  customerName: string;
  customerPhone?: string | null;
  deliveryLocation: string;
  orderAmount: number; // Gross store items total
  totalGhubaCommission: number;
  expectedSettlementAmount: number;
  paymentStatus: PaymentStatus;
  paymentOption: string;
  isPaid: boolean;
  fulfillmentResponsibility: FulfillmentResponsibility;
  storeConfirmationStatus: StoreConfirmationStatus;
  overallStage: GhubaFulfillmentStage;
  settlementEligibilityStatus: SettlementEligibilityStatus;
  payout: GhubaPayoutState;
  estimatedPrepTime?: string | null;
  readyForPickupAt?: string | null;
  items: GhubaStoreItemSummary[];
  createdAt: string;
  updatedAt: string;
}

