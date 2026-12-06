'use client';

import React, { useState } from 'react';
import {
  SignalIcon,
  MagnifyingGlassIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/solid';
import LiveTrackingMap from './LiveTrackingMap';
import type { TrackedAsset } from './page';

export default function TrackingClient({
  params,
}: {
  params: { companyId: string; assets: TrackedAsset[] };
}) {
  const [assets, setAssets] = useState<TrackedAsset[]>(params.assets || []);
  const [selectedAsset, setSelectedAsset] = useState<TrackedAsset | null>(
    params.assets?.[0] || null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onlineUnits = assets.filter((a) => a.status !== 'Offline').length;
  const inMotionUnits = assets.filter((a) => a.status === 'Moving').length;
  const noTelemetryUnits = assets.filter((a) => !a.hasTelemetry).length;

  const refreshAssets = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/tracking?companyId=${encodeURIComponent(params.companyId)}`,
        { credentials: 'include', cache: 'no-store' }
      );
      if (!res.ok) {
        throw new Error(`Failed to refresh telemetry (${res.status})`);
      }
      const json = await res.json();
      if (Array.isArray(json.data)) {
        setAssets(json.data);
        if (selectedAsset) {
          const updated = json.data.find((a: TrackedAsset) => a.id === selectedAsset.id);
          if (updated) setSelectedAsset(updated);
        } else if (json.data.length > 0) {
          setSelectedAsset(json.data[0]);
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to refresh tracking telemetry');
    } finally {
      setRefreshing(false);
    }
  };

  const filteredAssets = assets.filter(
    (a) =>
      a.assetName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.driver.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* 1. Global Metrics Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
        <div className="flex flex-wrap gap-6">
          <Metric label="Online Units" value={String(onlineUnits)} color="text-emerald-600 dark:text-emerald-400" />
          <Metric label="In Motion" value={String(inMotionUnits)} color="text-sky-600 dark:text-sky-400" />
          <Metric label="Awaiting GPS" value={String(noTelemetryUnits)} color="text-amber-600 dark:text-amber-400" />
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Live Fleet Telemetry
          </span>
          <button
            type="button"
            onClick={refreshAssets}
            disabled={refreshing}
            className="rounded-full p-2 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Refresh telemetry"
          >
            <ArrowPathIcon className={`h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <span className="flex items-center gap-2">
            <ExclamationTriangleIcon className="h-4 w-4" /> {error}
          </span>
          <button type="button" onClick={refreshAssets} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
        {/* 2. Side Asset List */}
        <div className="flex w-full flex-col border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:w-96 lg:border-b-0 lg:border-r">
          <div className="border-b border-slate-100 p-4 dark:border-slate-800">
            <div className="relative">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search fleet or driver..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border-0 bg-slate-50 py-2 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-sky-500 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="max-h-72 flex-1 overflow-y-auto lg:max-h-none">
            {filteredAssets.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {assets.length === 0
                  ? 'No active deliveries or fleet vehicles found.'
                  : 'No units match your search.'}
              </div>
            ) : (
              filteredAssets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => setSelectedAsset(asset)}
                  className={`flex w-full items-center gap-3 border-b border-slate-100 p-4 text-left transition-colors dark:border-slate-800 ${
                    selectedAsset?.id === asset.id
                      ? 'border-r-4 border-r-sky-600 bg-sky-50/70 dark:bg-sky-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      asset.status === 'Moving'
                        ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                        : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    <SignalIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {asset.assetName}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {asset.driver}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                      {asset.speed} km/h
                    </p>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">
                      {asset.status}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* 3. Primary Map View */}
        <div className="relative flex-1">
          <LiveTrackingMap selectedAsset={selectedAsset} allAssets={assets} onRefresh={refreshAssets} />
        </div>
      </div>
    </div>
  );
}

const Metric = ({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) => (
  <div className="flex items-center gap-2">
    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
      {label}
    </span>
    <span className={`text-sm font-black tabular-nums ${color}`}>{value}</span>
  </div>
);
