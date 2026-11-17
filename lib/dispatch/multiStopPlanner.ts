/**
 * Multi-Stop Route Grouping & Vehicle Capacity Planner
 * Groups compatible deliveries, enforces vehicle capacity constraints,
 * and sequences stops using nearest-neighbor haversine distance when coordinates exist.
 */

import { haversineDistanceKm, Coordinates } from "@/lib/logistics-pricing";

export interface RouteStopCandidate {
  id: string;
  trackingNumber?: string;
  customerName?: string | null;
  customerContact?: string | null;
  deliveryAddress: string;
  weightKg: number;
  coords?: Coordinates | null;
  scheduledFor?: Date | null;
}

export interface RoutePlanResult {
  orderedStops: (RouteStopCandidate & { sequence: number; legDistanceKm: number })[];
  totalWeightKg: number;
  totalDistanceKm: number;
  estimatedMinutes: number;
  capacityUsedPercent: number;
}

export function parseLatLng(latlng?: string | null): Coordinates | null {
  if (!latlng) return null;
  const parts = latlng.split(",").map((s) => Number(s.trim()));
  if (parts.length !== 2 || parts.some((n) => Number.isNaN(n))) return null;
  if (parts[0] === 0 && parts[1] === 0) return null;
  return { lat: parts[0], lng: parts[1] };
}

export function buildCapacityCheckedRoutePlan(opts: {
  stops: RouteStopCandidate[];
  vehicleCapacityKg: number;
  originCoords?: Coordinates | null;
}): RoutePlanResult {
  const { stops, vehicleCapacityKg, originCoords } = opts;

  if (!stops.length) {
    throw new Error("At least one stop is required to build a route plan.");
  }

  const totalWeightKg = stops.reduce((sum, s) => sum + Math.max(0.5, s.weightKg || 1), 0);
  const safeCapacity = Math.max(1, vehicleCapacityKg || 500);

  if (totalWeightKg > safeCapacity) {
    throw new Error(
      `Route weight (${totalWeightKg.toFixed(1)} kg) exceeds vehicle capacity (${safeCapacity} kg).`
    );
  }

  const remaining = [...stops];
  const orderedStops: RoutePlanResult["orderedStops"] = [];
  let currentCoords: Coordinates | null = originCoords || remaining[0]?.coords || null;
  let totalDistanceKm = 0;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = 0;

    if (currentCoords) {
      bestDist = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const candidateCoords = remaining[i].coords;
        if (candidateCoords) {
          const d = haversineDistanceKm(currentCoords, candidateCoords);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
      }
      if (bestDist === Infinity) bestDist = 5;
    } else {
      bestDist = 5;
    }

    const [chosen] = remaining.splice(bestIdx, 1);
    const legDistanceKm = Math.round(bestDist * 10) / 10;
    totalDistanceKm += legDistanceKm;
    if (chosen.coords) currentCoords = chosen.coords;

    orderedStops.push({
      ...chosen,
      sequence: orderedStops.length + 1,
      legDistanceKm,
    });
  }

  totalDistanceKm = Math.round(totalDistanceKm * 10) / 10;
  const estimatedMinutes = Math.round(totalDistanceKm * 3.5 + orderedStops.length * 10);
  const capacityUsedPercent = Math.min(100, Math.round((totalWeightKg / safeCapacity) * 100));

  return {
    orderedStops,
    totalWeightKg: Math.round(totalWeightKg * 10) / 10,
    totalDistanceKm,
    estimatedMinutes,
    capacityUsedPercent,
  };
}
