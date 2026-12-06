'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  MapPinIcon,
  TruckIcon,
  SignalIcon,
  ExclamationCircleIcon,
} from '@heroicons/react/24/outline';
import 'leaflet/dist/leaflet.css';
import type { TrackedAsset } from './page';

const MapContainer = dynamic(
  () => import('react-leaflet').then((mod) => mod.MapContainer),
  { ssr: false }
);
const TileLayer = dynamic(
  () => import('react-leaflet').then((mod) => mod.TileLayer),
  { ssr: false }
);
const Marker = dynamic(
  () => import('react-leaflet').then((mod) => mod.Marker),
  { ssr: false }
);
const Polyline = dynamic(
  () => import('react-leaflet').then((mod) => mod.Polyline),
  { ssr: false }
);
const CircleMarker = dynamic(
  () => import('react-leaflet').then((mod) => mod.CircleMarker),
  { ssr: false }
);
const Popup = dynamic(
  () => import('react-leaflet').then((mod) => mod.Popup),
  { ssr: false }
);

function isValidCoord(lat?: number | null, lng?: number | null): boolean {
  return (
    lat !== null &&
    lat !== undefined &&
    lng !== null &&
    lng !== undefined &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(lat === 0 && lng === 0)
  );
}

export default function LiveTrackingMap({
  selectedAsset,
  allAssets = [],
  onRefresh,
}: {
  selectedAsset: TrackedAsset | null;
  allAssets?: TrackedAsset[];
  onRefresh?: () => void;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!selectedAsset) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center bg-slate-100 p-8 text-center dark:bg-slate-900">
        <TruckIcon className="mb-3 h-10 w-10 text-slate-400" />
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          No unit selected
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Select a delivery or fleet unit from the list to inspect its telemetry.
        </p>
      </div>
    );
  }

  const hasUnitCoords =
    selectedAsset.hasTelemetry && isValidCoord(selectedAsset.lat, selectedAsset.lng);

  const stopsWithCoords = (selectedAsset.stops || []).filter((s) =>
    isValidCoord(s.lat, s.lng)
  );

  const otherUnitsWithCoords = allAssets.filter(
    (a) => a.id !== selectedAsset.id && a.hasTelemetry && isValidCoord(a.lat, a.lng)
  );

  const hasAnyMapPoint = hasUnitCoords || stopsWithCoords.length > 0;

  const center: [number, number] = hasUnitCoords
    ? [selectedAsset.lat as number, selectedAsset.lng as number]
    : stopsWithCoords.length > 0
      ? [stopsWithCoords[0].lat as number, stopsWithCoords[0].lng as number]
      : [0, 0];

  const routeLine: [number, number][] = [
    ...(hasUnitCoords ? ([[selectedAsset.lat as number, selectedAsset.lng as number]] as [number, number][]) : []),
    ...stopsWithCoords.map((s) => [s.lat as number, s.lng as number] as [number, number]),
  ];

  return (
    <div className="flex h-full min-h-[460px] flex-col bg-slate-100 dark:bg-slate-950">
      {/* Top Telemetry Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl ${
              hasUnitCoords
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                : 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
            }`}
          >
            <SignalIcon className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {selectedAsset.assetName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Driver: {selectedAsset.driver} • Status: {selectedAsset.status}
              {selectedAsset.stops && selectedAsset.stops.length > 0
                ? ` • ${selectedAsset.stops.length} stop(s)`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <span>Heading: {selectedAsset.heading}°</span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Refresh
            </button>
          )}
        </div>
      </div>

      {/* Map or Honest No-GPS State */}
      <div className="relative min-h-[380px] flex-1">
        {!hasAnyMapPoint ? (
          <div className="flex h-full min-h-[380px] flex-col items-center justify-center p-8 text-center">
            <ExclamationCircleIcon className="mb-3 h-10 w-10 text-amber-500" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              No live GPS coordinates available for {selectedAsset.assetName}
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              Destination: {selectedAsset.destination || 'Not reported'}. Coordinates will appear automatically once the driver or rider app transmits a GPS fix.
            </p>
          </div>
        ) : !mounted ? (
          <div className="flex h-full min-h-[380px] items-center justify-center text-xs text-slate-500 dark:text-slate-400">
            Loading map…
          </div>
        ) : (
          <MapContainer
            key={`${selectedAsset.id}-${center[0]}-${center[1]}`}
            center={center}
            zoom={13}
            style={{ height: '100%', width: '100%', minHeight: '380px' }}
          >
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {hasUnitCoords && (
              <Marker position={[selectedAsset.lat as number, selectedAsset.lng as number]}>
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold">{selectedAsset.assetName}</p>
                    <p>Driver: {selectedAsset.driver}</p>
                    <p>Speed: {selectedAsset.speed} km/h</p>
                    <p>{selectedAsset.destination}</p>
                  </div>
                </Popup>
              </Marker>
            )}
            {otherUnitsWithCoords.map((unit) => (
              <CircleMarker
                key={unit.id}
                center={[unit.lat as number, unit.lng as number]}
                radius={6}
                pathOptions={{ color: '#64748b', fillColor: '#94a3b8', fillOpacity: 0.7 }}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold">{unit.assetName}</p>
                    <p>Driver: {unit.driver}</p>
                    <p>{unit.status}</p>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
            {stopsWithCoords.map((stop) => (
              <CircleMarker
                key={stop.id}
                center={[stop.lat as number, stop.lng as number]}
                radius={8}
                pathOptions={{
                  color: stop.status === 'DELIVERED' ? '#10b981' : '#0284c7',
                  fillColor: stop.status === 'DELIVERED' ? '#10b981' : '#0284c7',
                  fillOpacity: 0.85,
                }}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold">Stop #{stop.sequence}: {stop.customerName || 'Recipient'}</p>
                    <p>{stop.address}</p>
                    <p>Status: {stop.status}</p>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
            {routeLine.length >= 2 && (
              <Polyline
                positions={routeLine}
                pathOptions={{ color: '#0284c7', weight: 3, dashArray: '6 6' }}
              />
            )}
          </MapContainer>
        )}
      </div>

      {/* Multi-Stop Sequence Strip */}
      {selectedAsset.stops && selectedAsset.stops.length > 0 && (
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Route Stops ({selectedAsset.stops.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {selectedAsset.stops.map((s) => (
              <span
                key={s.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <span className="font-bold text-sky-600 dark:text-sky-400">#{s.sequence}</span>
                <span className="truncate max-w-[160px] text-slate-700 dark:text-slate-200">
                  {s.customerName || s.address}
                </span>
                <span className="text-[10px] uppercase text-slate-400">{s.status}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Telemetry Strip */}
      <div className="grid grid-cols-2 gap-3 border-t border-slate-200 bg-white px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-4">
        <div>
          <p className="text-[10px] font-semibold uppercase text-slate-400">Destination</p>
          <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
            <MapPinIcon className="mr-1 inline h-3.5 w-3.5 text-sky-500" />
            {selectedAsset.destination || '—'}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase text-slate-400">Speed</p>
          <p className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">
            {selectedAsset.speed} km/h
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase text-slate-400">Coordinates</p>
          <p className="font-mono font-semibold text-slate-800 dark:text-slate-100">
            {hasUnitCoords
              ? `${(selectedAsset.lat as number).toFixed(5)}, ${(selectedAsset.lng as number).toFixed(5)}`
              : 'Unavailable'}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase text-slate-400">Telemetry</p>
          <p className="font-semibold text-slate-800 dark:text-slate-100">
            {hasUnitCoords ? 'GPS Active' : 'Awaiting GPS'}
          </p>
        </div>
      </div>
    </div>
  );
}
