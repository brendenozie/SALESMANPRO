"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  XMarkIcon,
  MagnifyingGlassIcon,
  PhotoIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";

export interface PickedMediaAsset {
  id: string;
  url: string;
  cdnUrl?: string | null;
  filename: string;
  type: string;
  mimeType?: string;
}

interface MediaLibraryPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId?: string;
  type?: "image" | "video" | "document" | "book";
  onSelect: (asset: PickedMediaAsset) => void;
}

export default function MediaLibraryPickerModal({
  isOpen,
  onClose,
  companyId,
  type = "image",
  onSelect,
}: MediaLibraryPickerModalProps) {
  const [assets, setAssets] = useState<PickedMediaAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadAssets = useCallback(async () => {
    if (!isOpen) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set("companyId", companyId);
      if (type) qs.set("type", type);
      if (search.trim()) qs.set("search", search.trim());
      qs.set("limit", "30");

      const res = await fetch(`/api/media/assets?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to load media library");
      }
      setAssets(Array.isArray(data.assets) ? data.assets : Array.isArray(data.items) ? data.items : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load media library");
    } finally {
      setLoading(false);
    }
  }, [isOpen, companyId, type, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAssets();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadAssets]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-900 rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col border border-gray-200 dark:border-gray-700 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <PhotoIcon className="h-5 w-5 text-indigo-500" />
            <h3 className="text-base font-bold text-gray-900 dark:text-white">
              Select from Store Media Library
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800"
            aria-label="Close Media Library Picker"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search uploaded assets by filename..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="button"
            onClick={loadAssets}
            className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
            title="Refresh"
          >
            <ArrowPathIcon className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {error ? (
            <div className="text-sm text-rose-500 text-center py-8">{error}</div>
          ) : loading && assets.length === 0 ? (
            <div className="text-sm text-gray-500 text-center py-12">Loading media library...</div>
          ) : assets.length === 0 ? (
            <div className="text-sm text-gray-500 text-center py-12">
              No {type} assets found in your media library.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {assets.map((asset) => {
                const src = asset.cdnUrl || asset.url;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      onSelect(asset);
                      onClose();
                    }}
                    className="group text-left rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden bg-gray-50 dark:bg-gray-800 hover:border-indigo-500 hover:ring-2 hover:ring-indigo-500/30 transition-all"
                  >
                    <div className="aspect-square bg-gray-100 dark:bg-gray-900 overflow-hidden">
                      <img
                        src={src}
                        alt={asset.filename}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    </div>
                    <div className="p-2">
                      <p className="text-xs font-medium text-gray-800 dark:text-gray-200 truncate">
                        {asset.filename}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

