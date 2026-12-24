/**
 * lib/automotive/vehicleStatus.ts
 *
 * One answer to "what stage is this vehicle at" and "may a visitor act on it". A listing carries four fields
 * (status, listingMarketStatus, fulfillmentStatus, isAvailable); always write them together through
 * `vehicleStatusFields`. No imports from the server: the website uses it too.
 */
export const VEHICLE_STAGES = ["DRAFT", "UNDER_INSPECTION", "AVAILABLE", "RESERVED", "SOLD", "ARCHIVED"] as const;
export type VehicleStage = (typeof VEHICLE_STAGES)[number];

export const VEHICLE_STAGE_LABELS: Record<VehicleStage, string> = {
  DRAFT: "Draft", UNDER_INSPECTION: "Under inspection", AVAILABLE: "Available", RESERVED: "Reserved", SOLD: "Sold", ARCHIVED: "Archived",
};

/** Reads any spelling the older screens saved. */
export function toVehicleStage(raw?: string | null): VehicleStage | undefined {
  const value = String(raw || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (["AVAILABLE", "ACTIVE", "PUBLISHED", "BUY", "RENT"].includes(value)) return "AVAILABLE";
  if (["RESERVED", "UNDER_OFFER"].includes(value)) return "RESERVED";
  if (["DRAFT", "PENDING", "REJECTED"].includes(value)) return "DRAFT";
  if (["INACTIVE", "ARCHIVED"].includes(value)) return "ARCHIVED";
  if (value === "RENTED") return "SOLD";
  return (VEHICLE_STAGES as readonly string[]).includes(value) ? (value as VehicleStage) : undefined;
}

/** Only an available vehicle has `isAvailable`, so carts and Ghuba never offer one that is held or gone. */
export function vehicleStatusFields(stage: VehicleStage) {
  switch (stage) {
    case "AVAILABLE": return { status: "ACTIVE", listingMarketStatus: "AVAILABLE", fulfillmentStatus: null, isAvailable: true } as const;
    case "RESERVED": return { status: "ACTIVE", listingMarketStatus: "UNDER_OFFER", fulfillmentStatus: "RESERVED", isAvailable: false } as const;
    case "UNDER_INSPECTION": return { status: "ACTIVE", listingMarketStatus: "AVAILABLE", fulfillmentStatus: "UNDER_INSPECTION", isAvailable: false } as const;
    case "SOLD": return { status: "SOLD", listingMarketStatus: "SOLD", fulfillmentStatus: "SOLD", isAvailable: false } as const;
    case "DRAFT": return { status: "DRAFT", listingMarketStatus: "AVAILABLE", fulfillmentStatus: null, isAvailable: false } as const;
    case "ARCHIVED": return { status: "INACTIVE", fulfillmentStatus: null, isAvailable: false } as const;
  }
}

type StatusFields = { status?: string | null; listingMarketStatus?: string | null; fulfillmentStatus?: string | null; isAvailable?: boolean | null };

export function getVehicleStage(v: StatusFields): VehicleStage {
  const fromStatus = toVehicleStage(v.status) || "AVAILABLE";
  if (fromStatus !== "AVAILABLE") return fromStatus;
  const held = toVehicleStage(v.fulfillmentStatus);
  if (held && held !== "AVAILABLE") return held;
  const market = toVehicleStage(v.listingMarketStatus);
  if (market === "SOLD" || market === "RESERVED") return market;
  // Older screens marked a sold vehicle only as unavailable.
  return v.isAvailable === false ? "SOLD" : "AVAILABLE";
}

/** A database filter for one stage, for lists that are paged there. The same answer as `getVehicleStage`. */
export function vehicleStageWhere(stage: VehicleStage): Record<string, unknown> {
  const status = { DRAFT: ["DRAFT", "Draft", "PENDING", "REJECTED"], ARCHIVED: ["INACTIVE"] } as const;
  if (stage === "DRAFT" || stage === "ARCHIVED") return { status: { in: [...status[stage]] } };
  const gone = [{ status: { in: ["SOLD", "Sold", "RENTED"] } }, { status: "ACTIVE", fulfillmentStatus: "SOLD" }];
  if (stage === "SOLD") return { OR: [...gone, { status: "ACTIVE", isAvailable: false, NOT: { fulfillmentStatus: { in: ["RESERVED", "UNDER_INSPECTION"] } }, listingMarketStatus: { not: "UNDER_OFFER" } }] };
  if (stage === "RESERVED") return { status: "ACTIVE", OR: [{ fulfillmentStatus: "RESERVED" }, { listingMarketStatus: "UNDER_OFFER" }], NOT: { fulfillmentStatus: { in: ["SOLD", "UNDER_INSPECTION"] } } };
  if (stage === "UNDER_INSPECTION") return { status: "ACTIVE", fulfillmentStatus: "UNDER_INSPECTION" };
  return { status: "ACTIVE", isAvailable: true, NOT: [{ fulfillmentStatus: { in: ["SOLD", "RESERVED", "UNDER_INSPECTION"] } }, { listingMarketStatus: { in: ["SOLD", "UNDER_OFFER"] } }] };
}

/** Whether the website shows its page at all. Reserved and sold ones stay, marked as such. */
export const isVehicleVisible = (v: StatusFields) => ["AVAILABLE", "RESERVED", "SOLD"].includes(getVehicleStage(v));

/** Whether visitors may ask for a test drive or a reservation. */
export const isVehicleOpen = (v: StatusFields) => getVehicleStage(v) === "AVAILABLE";

/** Mileage is free text on listings ("85,000 km"). Null when it holds no number. */
export function readMileage(raw: unknown): number | null {
  const digits = String(raw ?? "").replace(/[,\s]/g, "").match(/\d+(\.\d+)?/);
  if (!digits) return null;
  return Math.round(parseFloat(digits[0]) * (/\dk/i.test(String(raw).replace(/\s*km/i, "")) ? 1000 : 1));
}

export const vehiclePrice = (v: { finalPrice?: number | null; sellingPrice?: number | null }) => Number(v.finalPrice || v.sellingPrice || 0);

export const vehicleTitle = (v: { name?: string | null; make?: string | null; model?: string | null; year?: number | null }) =>
  v.name?.trim() || [v.year, v.make, v.model].filter(Boolean).join(" ") || "Vehicle";

export const isVehicleRental = (v: { listingTransactionType?: string | null }) => v.listingTransactionType === "RENT";
