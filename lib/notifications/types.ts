/**
 * lib/notifications/types.ts
 *
 * Strongly-typed event contracts, recipient policies, channels, and payloads
 * for the SalesmanPro Unified Notification System.
 */

export type NotificationEventType =
  // Orders & POS
  | "ORDER_CREATED"
  | "ORDER_UPDATED"
  | "ORDER_CANCELLED"
  | "ORDER_FULFILLED"
  // Payments
  | "PAYMENT_INITIATED"
  | "PAYMENT_COMPLETED"
  | "PAYMENT_FAILED"
  | "PAYMENT_CANCELLED"
  | "PAYMENT_REFUNDED"
  // Withdrawals & Settlements
  | "WITHDRAWAL_REQUESTED"
  | "WITHDRAWAL_APPROVED"
  | "WITHDRAWAL_REJECTED"
  | "WITHDRAWAL_PROCESSING"
  | "WITHDRAWAL_PAID"
  | "WITHDRAWAL_FAILED"
  | "RECONCILIATION_EXCEPTION"
  // Inventory
  | "LOW_STOCK_WARNING"
  | "STOCKOUT_WARNING"
  | "INVENTORY_DISCREPANCY"
  // AI Mascot & Background Tasks
  | "MASCOT_TASK_QUEUED"
  | "MASCOT_APPROVAL_REQUESTED"
  | "MASCOT_TASK_PAUSED"
  | "MASCOT_TASK_COMPLETED"
  | "MASCOT_TASK_PARTIALLY_COMPLETED"
  | "MASCOT_TASK_FAILED"
  | "MASCOT_TASK_CANCELLED"
  | "MASCOT_INTERVENTION_NEEDED"
  // Staff & Access
  | "STAFF_INVITED"
  | "STAFF_ACCESS_REVOKED"
  | "STAFF_ROLE_CHANGED"
  | "TASK_ASSIGNED"
  | "TASK_UPDATED"
  // Observability & Platform Incidents
  | "OBSERVABILITY_ALERT"
  | "SECURITY_ALERT"
  | "SYSTEM_OUTAGE"
  // General / Announcements
  | "STORE_ANNOUNCEMENT"
  | "PLATFORM_ANNOUNCEMENT"
  // Delivery & Rider Marketplace
  | "NEARBY_DELIVERY_OFFER"
  | "RIDER_ASSIGNED"
  | "RIDER_BID_RECEIVED"
  | "BID_ACCEPTED"
  | "DELIVERY_COMPLETED"
  | "EARNING_CREDITED"
  // Customer Inquiries & Chat
  | "CUSTOMER_MESSAGE"
  // Ghuba Marketplace Fulfilment & Coordination
  | "STORE_AVAILABILITY_CONFIRMED"
  | "PRODUCT_UNAVAILABLE_ALERT"
  | "STORE_ORDER_DECLINED"
  | "STORE_SETTLEMENT_REQUESTED"
  | "STORE_SETTLEMENT_PAID"
  | "ORDER_ADMIN_MESSAGE"
  | "ORDER_STORE_REPLY"
  | "MARKETPLACE_SOURCING_REQUIRED"
  // Blog & Editorial Publishing
  | "BLOG_COMMENT_CREATED"
  | "BLOG_COMMENT_REPLY"
  | "BLOG_PUBLISHED"
  | "BLOG_REVIEW_REQUESTED"
  | "BLOG_STATUS_CHANGED"
  // Support & Ticketing
  | "TICKET_CREATED"
  | "TICKET_ASSIGNED"
  | "TICKET_AGENT_REPLIED"
  | "TICKET_CUSTOMER_REPLIED"
  | "TICKET_STATUS_CHANGED"
  | "TICKET_ESCALATED"
  | "TICKET_RESOLVED"
  | "TICKET_REOPENED"
  | "TICKET_SLA_WARNING"
  // Grants, Offers, Coupons, Scholarships & Sponsored Access
  | "BENEFIT_APPLICATION_RECEIVED"
  | "BENEFIT_APPLICATION_APPROVED"
  | "BENEFIT_APPLICATION_REJECTED"
  | "BENEFIT_COUPON_ISSUED"
  | "BENEFIT_REDEEMED"
  // Email Usage & Credit Monetization
  | "EMAIL_QUOTA_WARNING"
  | "EMAIL_CREDITS_LOW"
  | "EMAIL_QUOTA_EXCEEDED"
  | "BENEFIT_ENROLLMENT_ACTIVATED"
  | "BENEFIT_PROGRAMME_EXHAUSTING"
  | "BENEFIT_PROGRAMME_EXPIRED"
  // Events & Ticketing
  | "EVENT_TICKETS_SOLD"
  | "EVENT_PAYMENT_ATTENTION"
  | "EVENT_REFUND_REQUESTED"
  | "EVENT_CAPACITY_WARNING"
  | "EVENT_UPDATED"
  | "EVENT_STAFF_ASSIGNED"
  | "EVENT_TASK_UPDATED"
  | "EVENT_ISSUE_REPORTED";

export type NotificationSeverity = "INFO" | "WARNING" | "CRITICAL";

export type NotificationChannel = "IN_APP" | "EMAIL" | "PUSH" | "PUSH_ANDROID" | "PUSH_DESKTOP" | "SMS" | "WHATSAPP";

export type RecipientPolicyType =
  | "SPECIFIC_USERS"
  | "STORE_ADMINS"
  | "COMPANY_ADMINS"
  | "SUPER_ADMINS"
  | "STORE_ROLE"
  | "DEPARTMENT"
  | "STORE_STAFF";

export interface RecipientPolicy {
  type: RecipientPolicyType;
  /** When type is SPECIFIC_USERS, list of user ObjectIDs */
  userIds?: string[];
  /** When type is STORE_ROLE, e.g., 'CASHIER', 'MANAGER' */
  role?: string;
  /** When type is DEPARTMENT, e.g., 'Finance', 'Administration' */
  department?: string;
  /** Explicit user IDs to exclude from receiving this notification */
  excludeUserIds?: string[];
}

export interface NotificationEventContract {
  eventType: NotificationEventType;
  severity: NotificationSeverity;
  scope?: "STORE" | "GHUBA" | "PLATFORM";
  companyId?: string | null;
  storeId?: string | null;
  title: string;
  message: string;
  actionUrl?: string;
  resourceType?: "order" | "mascot_task" | "inventory" | "alert" | "user" | "payment" | "staff" | "delivery" | "chat" | "message" | "customer" | "blog" | "comment" | "ticket" | "event";
  resourceId?: string;
  actorId?: string;
  actorRole?: string;
  recipientPolicy?: RecipientPolicy;
  channels?: NotificationChannel[];
  idempotencyKey?: string;
  metadata?: Record<string, any>;
  occurredAt?: string | Date;
}

export interface NotificationRecordDto {
  id: string;
  title: string;
  message: string;
  severity: NotificationSeverity;
  eventType: string | null;
  actionUrl: string | null;
  resourceType: string | null;
  resourceId: string | null;
  companyId: string | null;
  storeId: string | null;
  createdAt: string;
  read: boolean;
  readAt: string | null;
  acknowledgedAt: string | null;
  dismissedAt: string | null;
}

export interface NotificationFilterOptions {
  userId: string;
  companyId?: string;
  storeId?: string;
  unreadOnly?: boolean;
  severity?: NotificationSeverity;
  eventType?: string;
  limit?: number;
  offset?: number;
}
