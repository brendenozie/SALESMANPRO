/**
 * Canonical Delivery status groupings used by every Delivery & Logistics metric.
 * Keeping one definition prevents dashboards and reports from counting the same
 * delivery in different buckets (e.g. counting ON_HOLD as "failed" in one place
 * and "active" in another).
 */
import type { DeliveryStatus } from "@prisma/client";

/** Booked but no driver / rider attached yet. */
export const AWAITING_ASSIGNMENT: DeliveryStatus[] = [
  "DRAFT",
  "PENDING",
  "REQUESTED",
  "QUOTED",
  "PENDING_PAYMENT",
  "CONFIRMED",
  "SCHEDULED",
  "RESCHEDULED",
  "SEARCHING_FOR_RIDER",
  "OFFERED",
  "BIDDING",
  "EXPIRED",
];

/** Driver assigned, parcel not yet collected. */
export const AWAITING_PICKUP: DeliveryStatus[] = [
  "DRIVER_ASSIGNED",
  "ASSIGNED",
  "RIDER_ASSIGNED",
  "DRIVER_EN_ROUTE_TO_PICKUP",
  "RIDER_EN_ROUTE_TO_PICKUP",
  "ARRIVED_AT_PICKUP",
];

/** Parcel collected and moving to the customer. */
export const IN_TRANSIT: DeliveryStatus[] = [
  "PICKED_UP",
  "ORDER_COLLECTED",
  "IN_TRANSIT",
  "INPROGRESS",
  "ARRIVED_AT_DESTINATION",
  "OUT_FOR_DELIVERY",
  "ARRIVED_AT_DROPOFF",
];

/** Successful terminal states. */
export const DELIVERED: DeliveryStatus[] = ["DELIVERED", "COMPLETED"];

/** Failed attempts that need an operator decision (reschedule / return / cancel). */
export const FAILED: DeliveryStatus[] = ["FAILED", "FAILED_PICKUP", "FAILED_DELIVERY"];

/** Paused deliveries that need attention. */
export const NEEDS_ATTENTION: DeliveryStatus[] = ["ON_HOLD", "DISPUTED"];

export const CANCELLED: DeliveryStatus[] = ["CANCELLED"];
export const RETURNED: DeliveryStatus[] = ["RETURNED"];

/** Everything still operationally open (driver workload / backlog). */
export const OPEN: DeliveryStatus[] = [...AWAITING_ASSIGNMENT, ...AWAITING_PICKUP, ...IN_TRANSIT];

/** Driver currently holds the job. */
export const DRIVER_BUSY: DeliveryStatus[] = [...AWAITING_PICKUP, ...IN_TRANSIT];

export type DeliveryBucket =
  | "awaiting_assignment"
  | "awaiting_pickup"
  | "in_transit"
  | "delivered"
  | "failed"
  | "attention"
  | "cancelled"
  | "returned";

export function bucketOf(status: DeliveryStatus | string): DeliveryBucket {
  const s = status as DeliveryStatus;
  if (DELIVERED.includes(s)) return "delivered";
  if (FAILED.includes(s)) return "failed";
  if (NEEDS_ATTENTION.includes(s)) return "attention";
  if (CANCELLED.includes(s)) return "cancelled";
  if (RETURNED.includes(s)) return "returned";
  if (IN_TRANSIT.includes(s)) return "in_transit";
  if (AWAITING_PICKUP.includes(s)) return "awaiting_pickup";
  return "awaiting_assignment";
}

/** Success rate = delivered / (delivered + failed). Cancelled is excluded from the denominator. */
export function successRate(delivered: number, failed: number): number | null {
  const decided = delivered + failed;
  return decided > 0 ? Math.round((delivered / decided) * 1000) / 10 : null;
}
