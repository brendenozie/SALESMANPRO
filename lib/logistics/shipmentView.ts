/**
 * lib/logistics/shipmentView.ts
 *
 * One set of words for shipment statuses, shared by the website, the admin and the driver screens, and what may be
 * done at each step. Safe to import in the browser.
 */
import { bucketOf, type DeliveryBucket } from "./deliveryStatusGroups";

const LABELS: Record<string, string> = {
  DRAFT: "Draft",
  PENDING: "Pending",
  REQUESTED: "Request received",
  QUOTED: "Price sent",
  PENDING_PAYMENT: "Waiting for payment",
  CONFIRMED: "Confirmed",
  SCHEDULED: "Scheduled",
  DRIVER_ASSIGNED: "Driver assigned",
  ASSIGNED: "Driver assigned",
  RIDER_ASSIGNED: "Rider assigned",
  DRIVER_EN_ROUTE_TO_PICKUP: "Driver on the way to pickup",
  RIDER_EN_ROUTE_TO_PICKUP: "Rider on the way to pickup",
  ARRIVED_AT_PICKUP: "Driver at pickup",
  PICKED_UP: "Collected",
  ORDER_COLLECTED: "Collected",
  IN_TRANSIT: "In transit",
  INPROGRESS: "In transit",
  ARRIVED_AT_DESTINATION: "Arrived at destination",
  ARRIVED_AT_DROPOFF: "Arrived at destination",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  COMPLETED: "Completed",
  FAILED: "Failed",
  FAILED_PICKUP: "Pickup failed",
  FAILED_DELIVERY: "Delivery attempt failed",
  RESCHEDULED: "Being rescheduled",
  RETURNED: "Returned to sender",
  ON_HOLD: "On hold",
  CANCELLED: "Cancelled",
  SEARCHING_FOR_RIDER: "Finding a rider",
  OFFERED: "Offered to a rider",
  BIDDING: "Open for bids",
  EXPIRED: "Request expired",
  DISPUTED: "Disputed",
};

export const statusLabel = (status?: string | null) =>
  LABELS[String(status || "")] || String(status || "Unknown").replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

/** Badge colours that read in light and dark. */
export const STATUS_TONE: Record<DeliveryBucket, string> = {
  awaiting_assignment: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
  awaiting_pickup: "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300",
  in_transit: "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300",
  delivered: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300",
  failed: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300",
  attention: "border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300",
  cancelled: "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-700/40 dark:text-slate-300",
  returned: "border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300",
};
export const statusTone = (status: string) => STATUS_TONE[bucketOf(status)];

/** What a driver may report next, in the order of a normal trip. */
export const DRIVER_STEPS: Record<string, Array<{ status: string; label: string }>> = {
  DRIVER_ASSIGNED: [{ status: "DRIVER_EN_ROUTE_TO_PICKUP", label: "Accept and go to pickup" }],
  ASSIGNED: [{ status: "DRIVER_EN_ROUTE_TO_PICKUP", label: "Accept and go to pickup" }],
  RIDER_ASSIGNED: [{ status: "RIDER_EN_ROUTE_TO_PICKUP", label: "Accept and go to pickup" }],
  DRIVER_EN_ROUTE_TO_PICKUP: [{ status: "ARRIVED_AT_PICKUP", label: "I am at the pickup" }],
  RIDER_EN_ROUTE_TO_PICKUP: [{ status: "ARRIVED_AT_PICKUP", label: "I am at the pickup" }],
  ARRIVED_AT_PICKUP: [{ status: "PICKED_UP", label: "I have the parcel" }],
  PICKED_UP: [
    { status: "OUT_FOR_DELIVERY", label: "Out for delivery" },
    { status: "IN_TRANSIT", label: "In transit (long distance)" },
  ],
  ORDER_COLLECTED: [{ status: "OUT_FOR_DELIVERY", label: "Out for delivery" }],
  IN_TRANSIT: [{ status: "OUT_FOR_DELIVERY", label: "Out for delivery" }],
  INPROGRESS: [{ status: "OUT_FOR_DELIVERY", label: "Out for delivery" }],
  ARRIVED_AT_DESTINATION: [{ status: "OUT_FOR_DELIVERY", label: "Out for delivery" }],
};
export const DRIVER_STATUSES = new Set([...Object.values(DRIVER_STEPS).flat().map((s) => s.status), "ARRIVED_AT_DESTINATION"]);
export const canHandOver = (status: string) =>
  ["IN_TRANSIT", "INPROGRESS", "OUT_FOR_DELIVERY", "ORDER_COLLECTED", "ARRIVED_AT_DESTINATION", "ARRIVED_AT_DROPOFF"].includes(status);

export const FAILURE_REASONS = {
  RECIPIENT_UNAVAILABLE: "Recipient unavailable",
  WRONG_ADDRESS: "Wrong address",
  ACCESS_DENIED: "Could not get access",
  REFUSED: "Recipient refused the parcel",
  NOT_READY: "Parcel not ready for collection",
  PACKAGE_DAMAGED: "Parcel damaged",
  VEHICLE_BREAKDOWN: "Vehicle breakdown",
  OTHER: "Other",
} as const;
export const failureReason = (code?: string | null) => (FAILURE_REASONS as Record<string, string>)[String(code || "")] || String(code || "").trim() || "No reason given";

/** Before the parcel is collected, customers may still change their booking. */
export const CUSTOMER_CHANGEABLE = ["PENDING", "REQUESTED", "QUOTED", "PENDING_PAYMENT", "CONFIRMED", "SCHEDULED", "DRIVER_ASSIGNED", "ASSIGNED", "RESCHEDULED", "ON_HOLD", "FAILED_DELIVERY", "FAILED_PICKUP"];
export const CUSTOMER_CANCELLABLE = ["PENDING", "REQUESTED", "QUOTED", "PENDING_PAYMENT", "CONFIRMED", "SCHEDULED", "DRIVER_ASSIGNED", "ASSIGNED"];

export const money = (value: unknown, currency?: string | null) => `${currency || "KES"} ${Number(value || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;

/** A proof counts once something was captured at the door. A PIN that was only issued is not proof. */
export const isRealProof = (p?: { signatureUrl?: string | null; imageUrl?: string | null; notes?: string | null; otpCode?: string | null } | null) =>
  Boolean(p && (p.signatureUrl || p.imageUrl || p.notes === "VERIFIED_HANDOVER" || p.notes?.startsWith(NO_PIN) || (!p.otpCode && p.notes !== PIN_PENDING)));
export const PIN_PENDING = "PENDING_HANDOVER_VERIFICATION";
/** Starts the note of a handover a manager confirmed in another way. */
export const NO_PIN = "Handed over without the PIN: ";

export interface ShipmentMessage {
  id: string;
  from: "CUSTOMER" | "TEAM" | "DRIVER";
  /** Who it is for. Customers see only what they wrote or what is addressed to them. */
  to: "TEAM" | "CUSTOMER" | "DRIVER";
  kind?: "MESSAGE" | "INSTRUCTION" | "COMPLAINT";
  name: string;
  text: string;
  at: string;
  seen?: { name: string; at: string };
}
export const customerMessages = (messages: unknown): ShipmentMessage[] =>
  (Array.isArray(messages) ? (messages as ShipmentMessage[]) : []).filter((m) => m.from === "CUSTOMER" || m.to === "CUSTOMER");
