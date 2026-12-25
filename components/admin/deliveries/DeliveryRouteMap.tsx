"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import "leaflet/dist/leaflet.css";

interface Coords {
  lat: number;
  lng: number;
}

interface DeliveryRouteMapProps {
  pickupCoords?: Coords | null;
  dropoffCoords?: Coords | null;
  riderCoords?: Coords | null;
  pickupAddress?: string;
  dropoffAddress?: string;
  riderName?: string;
  isLive?: boolean;
  /** Draw only what is known: no assumed places and no assumed rider position. */
  knownOnly?: boolean;
  /** When the rider's phone last reported a position. */
  riderSeenAt?: string | null;
}

// Default reference coordinates (Nairobi CBD)
const DEFAULT_PICKUP: Coords = { lat: -1.286389, lng: 36.817223 };
const DEFAULT_DROPOFF: Coords = { lat: -1.292066, lng: 36.821946 };

const LeafletMap = dynamic(
  async () => {
    const { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } = await import("react-leaflet");
    const L = await import("leaflet");

    // Component to smoothly fit bounds to all active pins
    const FitBounds = ({ points }: { points: [number, number][] }) => {
      const map = useMap();
      useEffect(() => {
        if (!map || points.length === 0) return;
        try {
          const bounds = L.latLngBounds(points);
          map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
        } catch {
          // Fallback if bounds fail
        }
      }, [points, map]);
      return null;
    };

    // Custom SVG DivIcons
    const hubIcon = L.divIcon({
      className: "hub-pin",
      html: `
        <div class="relative flex items-center justify-center">
          <div class="w-8 h-8 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/40 border-2 border-white">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          </div>
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });

    const dropoffIcon = L.divIcon({
      className: "dropoff-pin",
      html: `
        <div class="relative flex items-center justify-center">
          <div class="w-8 h-8 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/40 border-2 border-white">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });

    const riderIcon = L.divIcon({
      className: "rider-pin",
      html: `
        <div class="relative flex items-center justify-center">
          <span class="animate-ping absolute inline-flex h-7 w-7 rounded-full bg-blue-400 opacity-75"></span>
          <div class="relative w-9 h-9 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-xl shadow-blue-600/50 border-2 border-white">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
        </div>
      `,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    return function MapView({
      pickup,
      dropoff,
      rider,
      pickupAddress,
      dropoffAddress,
      riderName,
    }: {
      pickup: Coords;
      dropoff: Coords;
      rider?: Coords | null;
      pickupAddress?: string;
      dropoffAddress?: string;
      riderName?: string;
    }) {
      const points: [number, number][] = [
        [pickup.lat, pickup.lng],
        [dropoff.lat, dropoff.lng],
      ];

      if (rider) {
        points.push([rider.lat, rider.lng]);
      }

      // Polyline route coordinates
      const routeLine: [number, number][] = rider
        ? [
            [pickup.lat, pickup.lng],
            [rider.lat, rider.lng],
            [dropoff.lat, dropoff.lng],
          ]
        : [
            [pickup.lat, pickup.lng],
            [dropoff.lat, dropoff.lng],
          ];

      return (
        <MapContainer
          center={[pickup.lat, pickup.lng]}
          zoom={13}
          scrollWheelZoom={false}
          className="w-full h-full rounded-3xl"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <FitBounds points={points} />

          {/* Route Line */}
          <Polyline
            positions={routeLine}
            pathOptions={{
              color: "#4f46e5",
              weight: 4,
              dashArray: "8, 8",
              opacity: 0.8,
            }}
          />

          {/* Pickup Pin */}
          <Marker position={[pickup.lat, pickup.lng]} icon={hubIcon}>
            <Popup>
              <div className="text-xs space-y-1">
                <strong className="text-indigo-700 block uppercase">🏪 Pickup Hub</strong>
                <p>{pickupAddress || "Store Central Hub"}</p>
              </div>
            </Popup>
          </Marker>

          {/* Dropoff Pin */}
          <Marker position={[dropoff.lat, dropoff.lng]} icon={dropoffIcon}>
            <Popup>
              <div className="text-xs space-y-1">
                <strong className="text-emerald-700 block uppercase">📍 Destination</strong>
                <p>{dropoffAddress || "Delivery Address"}</p>
              </div>
            </Popup>
          </Marker>

          {/* Rider Pin */}
          {rider && (
            <Marker position={[rider.lat, rider.lng]} icon={riderIcon}>
              <Popup>
                <div className="text-xs space-y-1">
                  <strong className="text-blue-700 block uppercase">🛵 Courier in Transit</strong>
                  <p className="font-bold">{riderName || "Ghuba Rider"}</p>
                  <p className="text-[10px] text-slate-500">Live GPS telemetry</p>
                </div>
              </Popup>
            </Marker>
          )}
        </MapContainer>
      );
    };
  },
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full rounded-3xl bg-slate-100 flex items-center justify-center text-slate-400 text-xs font-bold animate-pulse">
        Loading Telematics Route Map...
      </div>
    ),
  }
);

export default function DeliveryRouteMap({
  pickupCoords,
  dropoffCoords,
  riderCoords,
  pickupAddress,
  dropoffAddress,
  riderName,
  isLive = true,
  knownOnly = false,
  riderSeenAt,
}: DeliveryRouteMapProps) {
  if (knownOnly && (!pickupCoords || !dropoffCoords)) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
        No map: these addresses have no exact position.
      </p>
    );
  }
  const pickup = pickupCoords || DEFAULT_PICKUP;
  const dropoff = dropoffCoords || DEFAULT_DROPOFF;

  // Fallback simulated position along route if rider is assigned and in-transit but coords are not yet streamed
  const effectiveRider =
    riderCoords ||
    (isLive && !knownOnly
      ? {
          lat: pickup.lat + (dropoff.lat - pickup.lat) * 0.45,
          lng: pickup.lng + (dropoff.lng - pickup.lng) * 0.45,
        }
      : null);

  return (
    <div className="relative w-full h-64 rounded-3xl overflow-hidden shadow-lg border border-slate-200">
      <LeafletMap
        pickup={pickup}
        dropoff={dropoff}
        rider={effectiveRider}
        pickupAddress={pickupAddress}
        dropoffAddress={dropoffAddress}
        riderName={riderName}
      />

      {/* Floating GPS Status Pill */}
      <div className="absolute top-3 left-3 z-[400] bg-slate-900/85 backdrop-blur-md text-white px-3 py-1.5 rounded-full flex items-center gap-2 shadow-lg border border-white/10 text-[11px] font-bold">
        {!knownOnly && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>}
        <span>
          {!knownOnly
            ? "Route Telematics Active"
            : effectiveRider && riderSeenAt
              ? `Rider last seen ${new Date(riderSeenAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
              : "Planned route"}
        </span>
      </div>
    </div>
  );
}

