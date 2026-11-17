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

export interface PricingConfigOverride {
  baseFee?: number;
  perKmRate?: number;
  perKgRate?: number;
  taxRate?: number;
  contractDiscountPercent?: number;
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
  distanceSource: 'COORDINATES' | 'CUSTOM' | 'ESTIMATED';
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

// Estimates distance between two address strings heuristically when coordinates are unavailable
export function estimateDistanceKm(origin: string, destination: string): number {
  if (!origin || !destination) return 5;
  const o = origin.toLowerCase().trim();
  const d = destination.toLowerCase().trim();
  if (o === d) return 3;

  let hash = 0;
  const combined = o + '->' + d;
  for (let i = 0; i < combined.length; i++) {
    hash = (hash << 5) - hash + combined.charCodeAt(i);
    hash |= 0;
  }
  const variance = Math.abs(hash % 25);
  return 5 + variance;
}

export function calculateDeliveryQuote(params: PricingParams): PricingBreakdown {
  const currency = params.currency || 'KES';
  let distanceKm: number;
  let distanceSource: PricingBreakdown['distanceSource'] = 'ESTIMATED';

  if (params.pickupCoords && params.dropoffCoords) {
    distanceKm = haversineDistanceKm(params.pickupCoords, params.dropoffCoords);
    distanceSource = 'COORDINATES';
  } else if (params.distanceKm && params.distanceKm > 0) {
    distanceKm = params.distanceKm;
    distanceSource = 'CUSTOM';
  } else {
    distanceKm = estimateDistanceKm(params.pickupAddress, params.deliveryAddress);
  }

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
  let baseFee = params.configOverride?.baseFee ?? 200;
  if (recommendedVehicle === 'VAN' || pkgType === 'large') baseFee = Math.max(baseFee, 600);
  else if (recommendedVehicle === 'TRUCK' || pkgType === 'freight' || pkgType === 'bulk') baseFee = Math.max(baseFee, 2500);
  else if (recommendedVehicle === 'HEAVY_DUTY') baseFee = Math.max(baseFee, 5000);
  else if (pkgType === 'document') baseFee = Math.min(baseFee, 150);

  if (isMoving) {
    const rooms = Math.max(1, params.movingDetails?.roomsCount || 2);
    const propertyMultiplier =
      params.movingDetails?.propertyType === 'OFFICE' || params.movingDetails?.propertyType === 'WAREHOUSE'
        ? 1.4
        : params.movingDetails?.propertyType === 'HOUSE'
          ? 1.25
          : 1.0;
    baseFee = Math.round((recommendedVehicle === 'HEAVY_DUTY' ? 6500 : 3500) * propertyMultiplier + rooms * 800);
  }

  // 2. Distance fee
  const chargeableKm = Math.max(0, distanceKm - 2);
  let perKmRate = params.configOverride?.perKmRate ?? 25;
  if (recommendedVehicle === 'VAN') perKmRate = Math.max(perKmRate, 40);
  if (recommendedVehicle === 'TRUCK') perKmRate = Math.max(perKmRate, 80);
  if (recommendedVehicle === 'HEAVY_DUTY') perKmRate = Math.max(perKmRate, 140);
  const distanceFee = Math.round(chargeableKm * perKmRate);

  // 3. Weight surcharge (for parcel/freight)
  const perKgRate = params.configOverride?.perKgRate ?? 20;
  const chargeableWeight = isMoving ? 0 : Math.max(0, weight - 5);
  const weightFee = Math.round(chargeableWeight * perKgRate);

  // 4. Special handling (fragile / cold chain)
  let handlingFee = 0;
  if (params.isFragile) handlingFee += 150;
  if (params.requiresColdChain || service === 'COLD_CHAIN') handlingFee += 450;

  // 5. Moving-specific operational fees
  let movingCrewFee = 0;
  let packingAndAssemblyFee = 0;
  let stairCarryFee = 0;
  let storageFee = 0;

  if (isMoving && params.movingDetails) {
    const m = params.movingDetails;
    const crew = Math.max(2, m.crewSize || (m.roomsCount && m.roomsCount >= 4 ? 4 : 2));
    movingCrewFee = crew * 1200;

    if (m.packingService) {
      const rooms = Math.max(1, m.roomsCount || 2);
      packingAndAssemblyFee += rooms * 900;
    }
    if (m.assemblyService) {
      packingAndAssemblyFee += 1500;
    }
    if (m.heavyItemsCount && m.heavyItemsCount > 0) {
      handlingFee += m.heavyItemsCount * 800;
    }

    const originStairs = !m.originHasElevator && (m.originFloor || 0) > 0 ? m.originFloor || 0 : 0;
    const destStairs = !m.destinationHasElevator && (m.destinationFloor || 0) > 0 ? m.destinationFloor || 0 : 0;
    stairCarryFee = (originStairs + destStairs) * 500;

    if (m.storageDays && m.storageDays > 0) {
      storageFee = m.storageDays * 600;
    }
  }

  // 6. Service Type urgency multiplier
  let serviceMultiplier = 1.0;
  if (service === 'EXPRESS') serviceMultiplier = 1.4;
  else if (service === 'SAME_DAY') serviceMultiplier = 1.8;
  else if (service === 'SCHEDULED') serviceMultiplier = 1.1;
  else if (service === 'FREIGHT' || service === 'BULK') serviceMultiplier = 1.25;

  const rawSubtotal = baseFee + distanceFee + weightFee + handlingFee + movingCrewFee + packingAndAssemblyFee + stairCarryFee + storageFee;
  const serviceFee = Math.round(rawSubtotal * (serviceMultiplier - 1.0));

  // 7. Insurance fee (1.5% of declared value if requested, minimum 50)
  const insuranceFee = isInsured && pkgValue > 0 ? Math.max(50, Math.round(pkgValue * 0.015)) : 0;

  // 8. Corporate / B2B contract discount, Subtotal & Tax (default 16% VAT)
  const discountRate = Math.min(0.5, Math.max(0, (params.configOverride?.contractDiscountPercent ?? 0) / 100));
  const preDiscountSubtotal = rawSubtotal + serviceFee + insuranceFee;
  const subtotal = Math.round(preDiscountSubtotal * (1 - discountRate));
  const taxRate = params.configOverride?.taxRate ?? 0.16;
  const tax = Math.round(subtotal * taxRate);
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
