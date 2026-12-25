/**
 * Logistics Pricing & Quote Engine
 * Configurable, server-side calculated pricing for parcel, express, bulk, cold-chain,
 * freight deliveries, and residential/office moving & relocation.
 */

export type LogisticsServiceType =
  | 'STANDARD'
  | 'EXPRESS'
  | 'SAME_DAY'
  | 'SCHEDULED'
  | 'BULK'
  | 'FREIGHT'
  | 'COLD_CHAIN'
  | 'RESIDENTIAL_MOVING'
  | 'OFFICE_RELOCATION';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface MovingPricingParams {
  propertyType?: 'STUDIO' | 'APARTMENT' | 'HOUSE' | 'OFFICE' | 'WAREHOUSE';
  roomsCount?: number;
  originFloor?: number;
  destinationFloor?: number;
  originHasElevator?: boolean;
  destinationHasElevator?: boolean;
  crewSize?: number;
  packingService?: boolean;
  assemblyService?: boolean;
  storageDays?: number;
  heavyItemsCount?: number;
  inventoryItemsCount?: number;
}

/** Every amount the engine charges. A business edits its own copy in Services & Rates (lib/logistics/settings.ts). */
export interface LogisticsRates {
  baseFee: number;
  documentFee: number;
  vanBaseFee: number;
  truckBaseFee: number;
  heavyBaseFee: number;
  includedKm: number;
  perKmRate: number;
  vanPerKm: number;
  truckPerKm: number;
  heavyPerKm: number;
  includedKg: number;
  perKgRate: number;
  fragileFee: number;
  coldChainFee: number;
  insurancePercent: number;
  insuranceMinimum: number;
  movingBaseFee: number;
  movingHeavyBaseFee: number;
  movingPerRoom: number;
  movingCrewMember: number;
  packingPerRoom: number;
  assemblyFee: number;
  stairsPerFloor: number;
  heavyItemFee: number;
  storagePerDay: number;
  /** 0.16 is 16%. */
  taxRate: number;
}

export const DEFAULT_RATES: LogisticsRates = {
  baseFee: 200,
  documentFee: 150,
  vanBaseFee: 600,
  truckBaseFee: 2500,
  heavyBaseFee: 5000,
  includedKm: 2,
  perKmRate: 25,
  vanPerKm: 40,
  truckPerKm: 80,
  heavyPerKm: 140,
  includedKg: 5,
  perKgRate: 20,
  fragileFee: 150,
  coldChainFee: 450,
  insurancePercent: 1.5,
  insuranceMinimum: 50,
  movingBaseFee: 3500,
  movingHeavyBaseFee: 6500,
  movingPerRoom: 800,
  movingCrewMember: 1200,
  packingPerRoom: 900,
  assemblyFee: 1500,
  stairsPerFloor: 500,
  heavyItemFee: 800,
  storagePerDay: 600,
  taxRate: 0.16,
};

export const DEFAULT_SERVICE_MULTIPLIERS: Record<LogisticsServiceType, number> = {
  STANDARD: 1,
  EXPRESS: 1.4,
  SAME_DAY: 1.8,
  SCHEDULED: 1.1,
  BULK: 1.25,
  FREIGHT: 1.25,
  COLD_CHAIN: 1,
  RESIDENTIAL_MOVING: 1,
  OFFICE_RELOCATION: 1,
};

export interface PricingConfigOverride extends Partial<LogisticsRates> {
  contractDiscountPercent?: number;
  /** Replaces the service's usual urgency multiplier. */
  serviceMultiplier?: number;
  /** A fixed price for the zone. It replaces the base and distance charges. */
  zoneFee?: number;
}

export interface PricingParams {
  pickupAddress: string;
  deliveryAddress: string;
  pickupCoords?: Coordinates;
  dropoffCoords?: Coordinates;
  distanceKm?: number;
  weightKg?: number;
  packageType?: 'document' | 'small' | 'medium' | 'large' | 'freight' | 'bulk' | 'box' | 'parcel';
  serviceType?: LogisticsServiceType;
  vehicleType?: 'MOTORCYCLE' | 'VAN' | 'TRUCK' | 'HEAVY_DUTY';
  packageValue?: number;
  isInsured?: boolean;
  isFragile?: boolean;
  requiresColdChain?: boolean;
  currency?: string;
  movingDetails?: MovingPricingParams;
  configOverride?: PricingConfigOverride;
}

export interface PricingBreakdown {
  baseFee: number;
  distanceFee: number;
  weightFee: number;
  serviceFee: number;
  handlingFee: number;
  movingCrewFee: number;
  packingAndAssemblyFee: number;
  stairCarryFee: number;
  storageFee: number;
  insuranceFee: number;
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  estimatedDistanceKm: number;
  /** UNKNOWN: only addresses were given, so nothing is charged for distance and none may be shown. */
  distanceSource: 'COORDINATES' | 'CUSTOM' | 'ZONE' | 'UNKNOWN';
  estimatedTimeMins: number;
  recommendedVehicle: 'MOTORCYCLE' | 'VAN' | 'TRUCK' | 'HEAVY_DUTY';
}

export function haversineDistanceKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.max(1, Math.round(R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * 10) / 10);
}

export function calculateDeliveryQuote(params: PricingParams): PricingBreakdown {
  const currency = params.currency || 'KES';
  let distanceKm: number;
  let distanceSource: PricingBreakdown['distanceSource'] = 'UNKNOWN';
  const rates: LogisticsRates = { ...DEFAULT_RATES };
  for (const key of Object.keys(DEFAULT_RATES) as (keyof LogisticsRates)[]) {
    const own = params.configOverride?.[key];
    if (typeof own === 'number' && Number.isFinite(own) && own >= 0) rates[key] = own;
  }
  const zoneFee = params.configOverride?.zoneFee;
  const isZonePriced = typeof zoneFee === 'number' && zoneFee >= 0;

  if (params.pickupCoords && params.dropoffCoords) {
    distanceKm = haversineDistanceKm(params.pickupCoords, params.dropoffCoords);
    distanceSource = 'COORDINATES';
  } else if (params.distanceKm && params.distanceKm > 0) {
    distanceKm = params.distanceKm;
    distanceSource = 'CUSTOM';
  } else {
    distanceKm = rates.includedKm;
  }
  if (isZonePriced && distanceSource === 'UNKNOWN') distanceSource = 'ZONE';

  const weight = Math.max(0.5, params.weightKg || 1);
  const service = params.serviceType || 'STANDARD';
  const pkgType = params.packageType || 'medium';
  const isMoving = service === 'RESIDENTIAL_MOVING' || service === 'OFFICE_RELOCATION';
  const isInsured = Boolean(params.isInsured) || (Boolean(params.packageValue) && (params.packageValue || 0) > 0);
  const pkgValue = Math.max(0, params.packageValue || 0);

  // Recommend vehicle based on service, weight, or move size
  let recommendedVehicle: PricingBreakdown['recommendedVehicle'] = params.vehicleType || 'MOTORCYCLE';
  if (!params.vehicleType) {
    if (isMoving) {
      const rooms = params.movingDetails?.roomsCount || 2;
      recommendedVehicle = rooms >= 4 || service === 'OFFICE_RELOCATION' ? 'HEAVY_DUTY' : 'TRUCK';
    } else if (service === 'FREIGHT' || service === 'BULK' || weight > 150) {
      recommendedVehicle = weight > 1000 ? 'HEAVY_DUTY' : 'TRUCK';
    } else if (weight > 25 || pkgType === 'large') {
      recommendedVehicle = 'VAN';
    }
  }

  // 1. Base fee by vehicle / package / service
  let baseFee = rates.baseFee;
  if (recommendedVehicle === 'VAN' || pkgType === 'large') baseFee = Math.max(baseFee, rates.vanBaseFee);
  else if (recommendedVehicle === 'TRUCK' || pkgType === 'freight' || pkgType === 'bulk') baseFee = Math.max(baseFee, rates.truckBaseFee);
  else if (recommendedVehicle === 'HEAVY_DUTY') baseFee = Math.max(baseFee, rates.heavyBaseFee);
  else if (pkgType === 'document') baseFee = Math.min(baseFee, rates.documentFee);

  if (isMoving) {
    const rooms = Math.max(1, params.movingDetails?.roomsCount || 2);
    const propertyMultiplier =
      params.movingDetails?.propertyType === 'OFFICE' || params.movingDetails?.propertyType === 'WAREHOUSE'
        ? 1.4
        : params.movingDetails?.propertyType === 'HOUSE'
          ? 1.25
          : 1.0;
    baseFee = Math.round((recommendedVehicle === 'HEAVY_DUTY' ? rates.movingHeavyBaseFee : rates.movingBaseFee) * propertyMultiplier + rooms * rates.movingPerRoom);
  } else if (isZonePriced) {
    baseFee = Math.round(zoneFee as number);
  }

  // 2. Distance fee
  const chargeableKm = isZonePriced && !isMoving ? 0 : Math.max(0, distanceKm - rates.includedKm);
  let perKmRate = rates.perKmRate;
  if (recommendedVehicle === 'VAN') perKmRate = Math.max(perKmRate, rates.vanPerKm);
  if (recommendedVehicle === 'TRUCK') perKmRate = Math.max(perKmRate, rates.truckPerKm);
  if (recommendedVehicle === 'HEAVY_DUTY') perKmRate = Math.max(perKmRate, rates.heavyPerKm);
  const distanceFee = Math.round(chargeableKm * perKmRate);

  // 3. Weight surcharge (for parcel/freight)
  const chargeableWeight = isMoving ? 0 : Math.max(0, weight - rates.includedKg);
  const weightFee = Math.round(chargeableWeight * rates.perKgRate);

  // 4. Special handling (fragile / cold chain)
  let handlingFee = 0;
  if (params.isFragile) handlingFee += rates.fragileFee;
  if (params.requiresColdChain || service === 'COLD_CHAIN') handlingFee += rates.coldChainFee;

  // 5. Moving-specific operational fees
  let movingCrewFee = 0;
  let packingAndAssemblyFee = 0;
  let stairCarryFee = 0;
  let storageFee = 0;

  if (isMoving && params.movingDetails) {
    const m = params.movingDetails;
    const crew = Math.max(2, m.crewSize || (m.roomsCount && m.roomsCount >= 4 ? 4 : 2));
    movingCrewFee = crew * rates.movingCrewMember;

    if (m.packingService) {
      const rooms = Math.max(1, m.roomsCount || 2);
      packingAndAssemblyFee += rooms * rates.packingPerRoom;
    }
    if (m.assemblyService) {
      packingAndAssemblyFee += rates.assemblyFee;
    }
    if (m.heavyItemsCount && m.heavyItemsCount > 0) {
      handlingFee += m.heavyItemsCount * rates.heavyItemFee;
    }

    const originStairs = !m.originHasElevator && (m.originFloor || 0) > 0 ? m.originFloor || 0 : 0;
    const destStairs = !m.destinationHasElevator && (m.destinationFloor || 0) > 0 ? m.destinationFloor || 0 : 0;
    stairCarryFee = (originStairs + destStairs) * rates.stairsPerFloor;

    if (m.storageDays && m.storageDays > 0) {
      storageFee = m.storageDays * rates.storagePerDay;
    }
  }

  // 6. Service Type urgency multiplier
  const serviceMultiplier = params.configOverride?.serviceMultiplier ?? DEFAULT_SERVICE_MULTIPLIERS[service] ?? 1;

  const rawSubtotal = baseFee + distanceFee + weightFee + handlingFee + movingCrewFee + packingAndAssemblyFee + stairCarryFee + storageFee;
  const serviceFee = Math.round(rawSubtotal * (serviceMultiplier - 1.0));

  // 7. Insurance fee (a share of the declared value, with a minimum)
  const insuranceFee = isInsured && pkgValue > 0 ? Math.max(rates.insuranceMinimum, Math.round(pkgValue * (rates.insurancePercent / 100))) : 0;

  // 8. Corporate / B2B contract discount, Subtotal & Tax (default 16% VAT)
  const discountRate = Math.min(0.5, Math.max(0, (params.configOverride?.contractDiscountPercent ?? 0) / 100));
  const preDiscountSubtotal = rawSubtotal + serviceFee + insuranceFee;
  const subtotal = Math.round(preDiscountSubtotal * (1 - discountRate));
  const tax = Math.round(subtotal * rates.taxRate);
  const total = subtotal + tax;

  const estimatedTimeMins = isMoving
    ? Math.round(distanceKm * 4 + (params.movingDetails?.roomsCount || 2) * 45)
    : Math.round(distanceKm * 3.5 + 15);

  return {
    baseFee,
    distanceFee,
    weightFee,
    serviceFee,
    handlingFee,
    movingCrewFee,
    packingAndAssemblyFee,
    stairCarryFee,
    storageFee,
    insuranceFee,
    subtotal,
    tax,
    total,
    currency,
    estimatedDistanceKm: Math.round(distanceKm * 10) / 10,
    distanceSource,
    estimatedTimeMins,
    recommendedVehicle,
  };
}
