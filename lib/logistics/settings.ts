/**
 * lib/logistics/settings.ts
 *
 * What a logistics business offers and charges: its services, rates, zones and payment terms.
 * Stored in StoreDeliveryConfig.logisticsSettings and always read through `normalizeSettings`, so a
 * business that has saved nothing yet gets the starting values below. Safe to import in the browser.
 */
import {
  calculateDeliveryQuote,
  DEFAULT_RATES,
  DEFAULT_SERVICE_MULTIPLIERS,
  type Coordinates,
  type LogisticsRates,
  type LogisticsServiceType,
  type MovingPricingParams,
  type PricingBreakdown,
  type PricingParams,
} from "../logistics-pricing";

export interface LogisticsService {
  id: LogisticsServiceType;
  enabled: boolean;
  name: string;
  description: string;
  /** Shown to customers, for example "Next day". Never invented: empty shows nothing. */
  timing: string;
  multiplier: number;
}

export interface DeliveryZone {
  id: string;
  name: string;
  /** Places in the zone, as people write them in an address. */
  areas: string[];
  /** Fixed price for a delivery into this zone. Null means the distance rates apply. */
  fee: number | null;
  timing: string;
}

export interface LogisticsSettings {
  services: LogisticsService[];
  rates: LogisticsRates;
  zones: DeliveryZone[];
  /** Longer trips are priced by a person. 0 means no limit. */
  maxDistanceKm: number;
  /** A priced booking is confirmed at once. When off, the team approves each one. */
  autoConfirm: boolean;
  acceptPayOnDelivery: boolean;
  acceptOnlinePayment: boolean;
}

const STARTING_SERVICES: LogisticsService[] = [
  { id: "STANDARD", enabled: true, name: "Standard delivery", description: "Door to door parcel delivery.", timing: "", multiplier: 1 },
  { id: "EXPRESS", enabled: true, name: "Express delivery", description: "Priority pickup and delivery.", timing: "", multiplier: 1.4 },
  { id: "SAME_DAY", enabled: true, name: "Same-day delivery", description: "Collected and delivered the same day.", timing: "Same day", multiplier: 1.8 },
  { id: "SCHEDULED", enabled: false, name: "Scheduled delivery", description: "Delivered on the date you choose.", timing: "", multiplier: 1.1 },
  { id: "BULK", enabled: false, name: "Bulk cargo", description: "Large or repeated consignments.", timing: "", multiplier: 1.25 },
  { id: "FREIGHT", enabled: false, name: "Freight", description: "Heavy goods by truck.", timing: "", multiplier: 1.25 },
  { id: "COLD_CHAIN", enabled: true, name: "Cold chain", description: "Temperature-controlled transport.", timing: "", multiplier: 1 },
  { id: "RESIDENTIAL_MOVING", enabled: true, name: "House moving", description: "Crew, vehicle and optional packing for a home move.", timing: "", multiplier: 1 },
  { id: "OFFICE_RELOCATION", enabled: true, name: "Office relocation", description: "Crew, vehicle and optional packing for an office move.", timing: "", multiplier: 1 },
];

export const SERVICE_IDS = STARTING_SERVICES.map((s) => s.id);
export const isMovingService = (id?: string | null) => id === "RESIDENTIAL_MOVING" || id === "OFFICE_RELOCATION";

const text = (v: unknown, max: number, fallback = "") => (typeof v === "string" ? v.trim().slice(0, max) : fallback);
const amount = (v: unknown, fallback: number, max = 100_000_000) => {
  const n = typeof v === "string" && v.trim() === "" ? NaN : Number(v);
  return v !== null && Number.isFinite(n) && n >= 0 && n <= max ? n : fallback;
};

export function normalizeSettings(saved: unknown): LogisticsSettings {
  const raw = (saved && typeof saved === "object" ? saved : {}) as any;
  const savedServices: any[] = Array.isArray(raw.services) ? raw.services : [];
  const services = STARTING_SERVICES.map((start) => {
    const own = savedServices.find((s) => s?.id === start.id);
    if (!own) return { ...start };
    return {
      id: start.id,
      enabled: typeof own.enabled === "boolean" ? own.enabled : start.enabled,
      name: text(own.name, 80) || start.name,
      description: text(own.description, 400, start.description),
      timing: text(own.timing, 80, start.timing),
      multiplier: Math.max(0.1, amount(own.multiplier, DEFAULT_SERVICE_MULTIPLIERS[start.id], 20)),
    };
  });
  const rates = { ...DEFAULT_RATES };
  for (const key of Object.keys(DEFAULT_RATES) as (keyof LogisticsRates)[]) rates[key] = amount(raw.rates?.[key], DEFAULT_RATES[key]);
  rates.taxRate = Math.min(1, rates.taxRate);
  const zones: DeliveryZone[] = (Array.isArray(raw.zones) ? raw.zones : [])
    .slice(0, 100)
    .map((z: any, i: number) => ({
      id: text(z?.id, 40) || `zone-${i + 1}`,
      name: text(z?.name, 80),
      areas: (Array.isArray(z?.areas) ? z.areas : []).map((a: unknown) => text(a, 80)).filter(Boolean).slice(0, 200),
      fee: z?.fee === null || z?.fee === undefined || z?.fee === "" ? null : amount(z.fee, 0),
      timing: text(z?.timing, 80),
    }))
    .filter((z: DeliveryZone) => z.name);
  return {
    services,
    rates,
    zones,
    maxDistanceKm: amount(raw.maxDistanceKm, 0, 20_000),
    autoConfirm: raw.autoConfirm !== false,
    acceptPayOnDelivery: raw.acceptPayOnDelivery !== false,
    acceptOnlinePayment: raw.acceptOnlinePayment !== false,
  };
}

const words = (s: string) => ` ${s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** The zone an address is in, by whole words: "Ruaka" does not match "Ruakaka". The longest area wins. */
export function findZone(zones: DeliveryZone[], address?: string | null): DeliveryZone | null {
  const where = words(address || "");
  let best: { zone: DeliveryZone; length: number } | null = null;
  for (const zone of zones) {
    for (const area of [...zone.areas, zone.name]) {
      const wanted = words(area);
      if (wanted.trim() && where.includes(wanted) && wanted.length > (best?.length ?? 0)) best = { zone, length: wanted.length };
    }
  }
  return best?.zone ?? null;
}

export interface ShipmentToPrice {
  serviceType: LogisticsServiceType;
  pickupAddress: string;
  deliveryAddress: string;
  /** Only positions the server has checked (lib/logistics/places.ts). */
  pickupCoords?: Coordinates;
  dropoffCoords?: Coordinates;
  weightKg?: number;
  packageType?: PricingParams["packageType"];
  isFragile?: boolean;
  requiresColdChain?: boolean;
  declaredValue?: number;
  isInsured?: boolean;
  movingDetails?: MovingPricingParams | null;
}

export type ShipmentPrice =
  | { priced: true; quote: PricingBreakdown; zone: DeliveryZone | null }
  | { priced: false; reason: "DISTANCE_UNKNOWN" | "TOO_FAR"; zone: DeliveryZone | null };

/** Prices a shipment, or says a person has to. A distance is never guessed. */
export function priceShipment(settings: LogisticsSettings, currency: string, s: ShipmentToPrice): ShipmentPrice {
  const zone = findZone(settings.zones, s.deliveryAddress);
  const moving = isMovingService(s.serviceType);
  const zoneFee = !moving && zone && zone.fee !== null ? zone.fee : undefined;
  const located = Boolean(s.pickupCoords && s.dropoffCoords);
  if (zoneFee === undefined && !located) return { priced: false, reason: "DISTANCE_UNKNOWN", zone };
  const quote = calculateDeliveryQuote({
    pickupAddress: s.pickupAddress,
    deliveryAddress: s.deliveryAddress,
    pickupCoords: s.pickupCoords,
    dropoffCoords: s.dropoffCoords,
    weightKg: s.weightKg,
    packageType: s.packageType,
    serviceType: s.serviceType,
    isFragile: s.isFragile,
    requiresColdChain: s.requiresColdChain,
    packageValue: s.isInsured ? s.declaredValue : 0,
    isInsured: s.isInsured,
    movingDetails: moving ? s.movingDetails || undefined : undefined,
    currency,
    configOverride: {
      ...settings.rates,
      serviceMultiplier: settings.services.find((x) => x.id === s.serviceType)?.multiplier,
      zoneFee,
    },
  });
  if (zoneFee === undefined && settings.maxDistanceKm > 0 && quote.estimatedDistanceKm > settings.maxDistanceKm) {
    return { priced: false, reason: "TOO_FAR", zone };
  }
  return { priced: true, quote, zone };
}

/** The lines of a price a customer should see, without the ones that are zero. */
export function priceLines(q: Partial<PricingBreakdown> | null | undefined): Array<{ label: string; amount: number }> {
  if (!q) return [];
  const zone = q.distanceSource === "ZONE";
  return [
    { label: zone ? "Zone price" : "Base charge", amount: q.baseFee || 0 },
    { label: `Distance (${q.estimatedDistanceKm} km)`, amount: q.distanceFee || 0 },
    { label: "Weight", amount: q.weightFee || 0 },
    { label: "Special handling", amount: q.handlingFee || 0 },
    { label: "Moving crew", amount: q.movingCrewFee || 0 },
    { label: "Packing and assembly", amount: q.packingAndAssemblyFee || 0 },
    { label: "Stairs", amount: q.stairCarryFee || 0 },
    { label: "Storage", amount: q.storageFee || 0 },
    { label: "Service level", amount: q.serviceFee || 0 },
    { label: "Goods insurance", amount: q.insuranceFee || 0 },
    { label: "Tax", amount: q.tax || 0 },
  ].filter((l) => l.amount !== 0);
}
