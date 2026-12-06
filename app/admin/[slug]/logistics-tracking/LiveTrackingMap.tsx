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
const Popup = dynamic(
  () => import('react-leaflet').then((mod) => mod.Popup),
  { ssr: false }
);

export default function LiveTrackingMap({
  selectedAsset,
  onRefresh,
}: {
  selectedAsset: TrackedAsset | null;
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

  const hasCoords =
    selectedAsset.hasTelemetry &&
    selectedAsset.lat !== null &&
    selectedAsset.lng !== null &&
    Number.isFinite(selectedAsset.lat) &&
    Number.isFinite(selectedAsset.lng) &&
    !(selectedAsset.lat === 0 && selectedAsset.lng === 0);

  const center: [number, number] = hasCoords
    ? [selectedAsset.lat as number, selectedAsset.lng as number]
    : [0, 0];

  return (
    <div className="flex h-full min-h-[460px] flex-col bg-slate-100 dark:bg-slate-950">
      {/* Top Telemetry Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl ${
              hasCoords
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
        {!hasCoords ? (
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
            zoom={14}
            style={{ height: '100%', width: '100%', minHeight: '380px' }}
          >
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <Marker position={center}>
              <Popup>
                <div className="text-xs">
                  <p className="font-bold">{selectedAsset.assetName}</p>
                  <p>Driver: {selectedAsset.driver}</p>
                  <p>Speed: {selectedAsset.speed} km/h</p>
                  <p>{selectedAsset.destination}</p>
                </div>
              </Popup>
            </Marker>
          </MapContainer>
        )}
      </div>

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
            {hasCoords
              ? `${(selectedAsset.lat as number).toFixed(5)}, ${(selectedAsset.lng as number).toFixed(5)}`
              : 'Unavailable'}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase text-slate-400">Telemetry</p>
          <p className="font-semibold text-slate-800 dark:text-slate-100">
            {hasCoords ? 'GPS Active' : 'Awaiting GPS'}
          </p>
        </div>
      </div>
    </div>
  );
}
